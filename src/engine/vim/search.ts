/** / ? n N * # and gn: finding a pattern from a place in the text. */
import { charAt, charClass, chars, isWordChar, len } from "./text";
import { beep, curLine, fixCursor, isVisual, lastLine, lineAt, markJump, wanted, type Ed, type Offset } from "./state";
import { compile, matchLine, PatternError, type Pattern } from "./pattern";
import { decl, incl } from "./words";
import type { Pos } from "./types";

export const NO_PATTERN = "E35: No previous regular expression";

/** The pattern that an empty one stands for, and remembers a new one. */
export function pickPattern(ed: Ed, source: string, as: "search" | "sub", keep = false, anyCase = false): string | null {
  const { patterns } = ed;
  const text = source === "" ? patterns[patterns.last] : source;
  if (text === null) return null;
  const literalCase = source === "" ? patterns.anyCase : anyCase;
  if (!keep) {
    ed.patterns = { ...patterns, [as]: text, last: as, anyCase: literalCase };
    ed.registers = { ...ed.registers, "/": { text, kind: "char" } };
    ed.searchShown = text;
  }
  return text;
}

export function compileFor(ed: Ed, source: string, force?: "i" | "I"): Pattern | string {
  try {
    const smartcase = ed.options.smartcase && !ed.patterns.anyCase;
    return compile(source, { ignorecase: ed.options.ignorecase, smartcase }, ed.swap?.to ?? "", force);
  } catch (e) {
    if (e instanceof PatternError) return e.message;
    throw e;
  }
}

export interface Hit {
  /** Where the search lands: the start of the match, or its last character with `toEnd`. */
  pos: Pos;
  /** The other end: just behind the match, or its start with `toEnd`. */
  other: Pos;
  wrapped: boolean;
}

export interface SearchHow {
  forward: boolean;
  count: number;
  toEnd?: boolean;
  /** A match at the place itself counts. */
  here?: boolean;
  wrap?: boolean;
  /** Go on one character further instead, as Vim does for tags. */
  overlap?: boolean;
}

/** Vim's search, with its habit of going on behind a match and not one character further. */
export function find(ed: Ed, from: Pos, pattern: Pattern, how: SearchHow): Hit | null {
  const { forward, toEnd = false, here = false, wrap = true, overlap = false } = how;
  const last = lastLine(ed);
  let pos = from;
  let hit: Hit | null = null;
  let wrapped = false;
  let firstMatch = true;
  for (let n = 0; n < Math.max(1, how.count); n++) {
    const start = pos;
    const size = start.line >= 0 && start.line <= last && start.col !== Infinity ? 1 : 0;
    const extra = forward ? (here ? 0 : size) : here ? size : 0;
    let inFirst = true;
    let line = pos.line;
    if (line < 0) {
      line = 0;
      inFirst = false;
    }
    if (!forward && start.col === 0 && !here) {
      line = pos.line - 1;
      inFirst = false;
    }
    hit = null;
    for (let round = 0; round < 2 && !hit; round++) {
      for (; line >= 0 && line <= last; line += forward ? 1 : -1, inFirst = false) {
        const m = forward ? forwardIn(ed, line, pattern, inFirst ? start : null, extra, toEnd && firstMatch, here, overlap) : backIn(ed, line, pattern, start, extra, toEnd, round > 0, overlap);
        if (!m) continue;
        const begin = { line: m.line, col: m.col };
        const end = { line: m.endLine, col: m.endCol };
        if (toEnd && !(begin.line === end.line && begin.col === end.col)) {
          let at = { line: end.line, col: end.col - 1 };
          if (end.col === 0) at = end.line > 0 ? { line: end.line - 1, col: len(lineAt(ed, end.line - 1)) } : end;
          hit = { pos: at, other: begin, wrapped };
        } else hit = { pos: begin, other: end, wrapped };
        firstMatch = false;
        break;
      }
      inFirst = false;
      if (hit || !wrap || round > 0) break;
      line = forward ? 0 : last;
      wrapped = true;
    }
    if (!hit) return null;
    hit = { ...hit, wrapped };
    pos = hit.pos;
  }
  if (hit && hit.pos.line > last) hit = { ...hit, pos: { line: last, col: Math.max(0, len(lineAt(ed, last)) - 1) } };
  return hit;
}

function forwardIn(ed: Ed, line: number, pattern: Pattern, start: Pos | null, extra: number, endCounts: boolean, here: boolean, overlap: boolean) {
  let m = matchLine(ed.lines, line, 0, pattern);
  if (!start) return m;
  const size = len(lineAt(ed, line));
  while (m && m.line === line) {
    const over = m.endLine > line;
    const tooEarly = endCounts ? !over && m.endCol - 1 < start.col + extra : m.col - (m.col >= size ? 1 : 0) < start.col + extra;
    if (!tooEarly) break;
    if (over) return null;
    let next = overlap ? m.col + 1 : m.endCol;
    if (next === m.col && next < size) next += 1;
    if (next === 0 && here) break;
    if (next >= size) return null;
    m = matchLine(ed.lines, line, next, pattern);
  }
  return m;
}

function backIn(ed: Ed, line: number, pattern: Pattern, start: Pos, extra: number, toEnd: boolean, anywhere: boolean, overlap: boolean) {
  let best = null;
  let m = matchLine(ed.lines, line, 0, pattern);
  while (m) {
    const ok = anywhere || (toEnd
      ? m.endLine < start.line || (m.endLine === start.line && m.endCol - 1 < start.col + extra)
      : m.line < start.line || (m.line === start.line && m.col < start.col + extra));
    if (!ok) break;
    best = m;
    if ((m.endLine > m.line && !overlap) || m.line > line) break;
    const size = len(lineAt(ed, m.line));
    let next = overlap ? m.col + 1 : m.endCol;
    if (next === m.col && next < size) next += 1;
    if (next >= size) break;
    m = matchLine(ed.lines, m.line, next, pattern);
  }
  return best;
}

/** Splits "pattern/offset;next" at the first `mark` that has no backslash and stands outside [ ]. */
export function splitPattern(text: string, mark: string): { pattern: string; rest: string | null } {
  const c = chars(text);
  let pattern = "";
  let magic = true;
  for (let i = 0; i < c.length; i++) {
    if (c[i] === mark) return { pattern, rest: Array.from(c).slice(i + 1).join("") };
    if (c[i] === "\\" && i + 1 < c.length) {
      // Vim gives "\?" to the pattern as "?", but keeps "\/".
      if (mark === "?" && c[i + 1] === "?") pattern += "?";
      else pattern += c[i] + c[i + 1];
      i += 1;
      if (c[i] === "v" || c[i] === "m") magic = true;
      if (c[i] === "V" || c[i] === "M") magic = false;
      continue;
    }
    if (c[i] === "[" && magic) {
      const end = closing(c, i);
      if (end > 0) {
        pattern += Array.from(c).slice(i, end + 1).join("");
        i = end;
        continue;
      }
    }
    pattern += c[i];
  }
  return { pattern, rest: null };
}

/** The ] that ends a [ ], or -1. */
function closing(c: ArrayLike<string>, open: number): number {
  let p = open + 1;
  if (c[p] === "^") p += 1;
  if (c[p] === "]" || c[p] === "-") p += 1;
  for (; p < c.length; p++) {
    if (c[p] === "]") return p;
    if (c[p] === "\\" && p + 1 < c.length) p += 1;
    else if (c[p] === "[" && c[p + 1] === ":") {
      const q = Array.from(c).indexOf("]", p + 2);
      if (q > 0 && c[q - 1] === ":") p = q;
    }
  }
  return -1;
}

export interface Landing {
  linewise: boolean;
  inclusive: boolean;
  /** It went past an end of the text. */
  wrapped: boolean;
}

/**
 * The whole of a / or ? command: `text` is what was typed, or null for n and N. The cursor moves when all of it is found.
 */
export function search(ed: Ed, text: string | null, forward: boolean, count: number, how: { reverse?: boolean; mark: boolean; anyCase?: boolean }): Landing | null {
  let rest: string | null = text;
  let ahead = forward;
  let pos = ed.cursor;
  let linewise = false;
  let inclusive = false;
  let wrapped = false;
  if (text !== null) ed.way = { ...ed.way, forward };
  if (how.reverse) ahead = !ahead;
  for (;;) {
    let source = "";
    if (rest !== null && rest !== "") {
      const mark: string = ahead ? "/" : "?";
      const split = how.anyCase ? { pattern: rest, rest: null } : splitPattern(rest, mark);
      source = split.pattern;
      const read = readOffset(split.rest ?? "");
      ed.way = { ...ed.way, offset: read.offset };
      rest = read.rest;
    }
    const { offset } = ed.way;
    const known = pickPattern(ed, source, "search", false, how.anyCase);
    if (known === null) return fail(ed, NO_PATTERN);
    const pattern = compileFor(ed, known);
    if (typeof pattern === "string") return fail(ed, pattern);
    let from = pos;
    if ((offset.kind === "start" || offset.kind === "end") && offset.by !== 0) from = backOff(ed, from, offset.by);
    const hit = find(ed, from, pattern, { forward: ahead, count, toEnd: offset.kind === "end" });
    if (!hit) return fail(ed, `E486: Pattern not found: ${known}`);
    wrapped = wrapped || hit.wrapped;
    pos = hit.pos;
    inclusive = inclusive || offset.kind === "end";
    linewise = false;
    if (offset.kind === "line") {
      pos = { line: Math.max(0, Math.min(lastLine(ed), pos.line + offset.by)), col: 0 };
      linewise = true;
    } else {
      for (let n = Math.abs(offset.by); n > 0; n--) {
        const step = offset.by > 0 ? incl(ed, pos) : decl(ed, pos);
        pos = step.pos;
        if (step.how === -1) break;
      }
    }
    if (rest === null || rest[0] !== ";") break;
    const mark = rest[1];
    if (mark !== "/" && mark !== "?") return fail(ed, "E386: Expected '?' or '/' after ';'");
    ahead = mark === "/";
    rest = rest.slice(2);
  }
  if (wrapped) ed.message = ahead ? "search hit BOTTOM, continuing at TOP" : "search hit TOP, continuing at BOTTOM";
  if (how.mark) markJump(ed);
  ed.cursor = pos;
  ed.wantOld = true;
  return { linewise, inclusive, wrapped };
}

function fail(ed: Ed, message: string): null {
  ed.wantOld = true;
  beep(ed, message);
  return null;
}

/** Starts a little earlier or later, so that n is not stuck at a match with an offset. */
function backOff(ed: Ed, from: Pos, by: number): Pos {
  let pos = from;
  for (let n = Math.abs(by); n > 0; n--) {
    const step = by > 0 ? decl(ed, pos) : incl(ed, pos);
    pos = step.pos;
    if (step.how === -1) return by > 0 ? { line: -1, col: Infinity } : { line: ed.lines.length, col: 0 };
  }
  return pos;
}

function readOffset(text: string): { offset: Offset; rest: string } {
  let rest = text;
  let kind: Offset["kind"] = "";
  let by = 0;
  if (/^[+\-\d]/.test(rest)) kind = "line";
  else if (/^[esb]/.test(rest)) {
    kind = rest[0] === "e" ? "end" : "start";
    rest = rest.slice(1);
  }
  const m = /^[+-]?\d*/.exec(rest) as RegExpExecArray;
  if (m[0] !== "") {
    by = m[0] === "-" ? -1 : m[0] === "+" ? 1 : Number(m[0]);
    rest = rest.slice(m[0].length);
  }
  return { offset: { kind, by }, rest };
}

/** The word that * and # look for: the one under the cursor or the next on the line. */
export function wordHere(ed: Ed): { text: string; col: number; word: boolean } | string {
  const c = chars(curLine(ed));
  for (let round = 0; round < 2; round++) {
    let col = ed.cursor.col;
    while (col < c.length) {
      const k = charClass(c[col]);
      if (k !== 0 && (round === 1 || k !== 1)) break;
      col += 1;
    }
    const kind = charClass(c[col] ?? "");
    while (col > 0 && kind !== 0 && charClass(c[col - 1]) === kind) col -= 1;
    if (round === 0 && kind < 2) continue;
    if (col >= c.length) break;
    let end = col;
    const same = charClass(c[col]);
    while (end < c.length && (round === 0 ? charClass(c[end]) === same : charClass(c[end]) !== 0)) end += 1;
    return { text: Array.from(c).slice(col, end).join(""), col, word: isWordChar(c[col]) };
  }
  return "E348: No string under cursor";
}

/** * # g* g# */
export function searchWord(ed: Ed, forward: boolean, whole: boolean, count: number): Landing | null {
  const here = wordHere(ed);
  if (typeof here === "string") {
    beep(ed, here);
    return null;
  }
  markJump(ed);
  ed.cursor = { line: ed.cursor.line, col: here.col };
  let text = here.text.replace(/[/.*~[^$\\]/g, "\\$&");
  if (whole && here.word) text = `\\<${text}`;
  if (whole && isWordChar(charAt(here.text, len(here.text) - 1))) text += "\\>";
  const landed = search(ed, text, forward, count, { mark: false, anyCase: true });
  fixCursor(ed);
  return landed;
}

/** gn and gN: selects the match at or after the cursor. */
export function selectMatch(ed: Ed, count: number, forward: boolean): boolean {
  const known = pickPattern(ed, "", "search", true);
  if (known === null) return beep(ed, NO_PATTERN);
  const pattern = compileFor(ed, known);
  if (typeof pattern === "string") return beep(ed, pattern);
  const selecting = isVisual(ed.mode) && ed.anchor !== null;
  const anchor = ed.anchor;
  const old = ed.cursor;
  // The wanted column stays that of the place before.
  wanted(ed);
  const isBefore = (a: Pos, b: Pos) => a.line < b.line || (a.line === b.line && a.col < b.col);
  const growBack = forward && selecting && anchor !== null && isBefore(old, anchor);
  let pos = old;
  if (selecting) pos = (forward ? incl(ed, pos) : decl(ed, pos)).pos;
  const probe = find(ed, { line: -1, col: 0 }, pattern, { forward: true, count: 1 });
  if (!probe) return beep(ed, `E486: Pattern not found: ${known}`);
  const zero = probe.pos.line === probe.other.line && probe.pos.col === probe.other.col;
  let end = pos;
  for (let i = 0; i < 2; i++) {
    if (forward && i === 0 && growBack) continue;
    const ahead = forward ? i === 1 : i === 0;
    const hit = find(ed, pos, pattern, { forward: ahead, count: i === 1 ? count : 1, toEnd: !ahead && !zero, wrap: i === 1 });
    if (hit) {
      pos = hit.pos;
      end = hit.other;
    } else if (i === 1) {
      ed.cursor = old;
      return beep(ed);
    } else if (forward) pos = { line: -1, col: 0 };
    else pos = { line: lastLine(ed), col: len(lineAt(ed, lastLine(ed))) };
  }
  const from = selecting && anchor ? anchor : pos;
  ed.anchor = from;
  ed.cursor = end;
  if (isBefore(from, end) && forward) {
    if (growBack) ed.cursor = pos;
    else ed.cursor = end.col > 0 ? { line: end.line, col: end.col - 1 } : end.line > 0 ? { line: end.line - 1, col: len(lineAt(ed, end.line - 1)) } : end;
  } else if (selecting && isBefore(end, from) && forward) ed.cursor = pos;
  ed.mode = "visual";
  return true;
}
