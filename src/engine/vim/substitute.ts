/** :s and its relatives: finding, replacing, and the signs a replacement may hold. */
import { len, slice } from "./text";
import { join } from "./edits";
import { matchLine, type Found, type Pattern } from "./pattern";
import { compileFor, splitPattern, pickPattern, NO_PATTERN } from "./search";
import { END, addLines, beep, dropLines, markJump, mayGrow, noteChange, putLine, refuse, setMark, shiftMarks, toCell, toFirstText, type Ed } from "./state";
import { saveOnly } from "./undo";

/** How many a run of :g has replaced, and on how many lines. */
export interface Tally {
  times: number;
  lines: number;
  /** The cursor goes to the first text of its line when :g is done. */
  toText: boolean;
}

/** ~ in a replacement stands for the replacement before. */
function fillTilde(typed: string, old: string): string {
  let out = "";
  for (let i = 0; i < typed.length; i++) {
    if (typed[i] === "\\" && typed[i + 1] === "~") {
      out += "~";
      i += 1;
    } else if (typed[i] === "\\" && i + 1 < typed.length) {
      out += typed[i] + typed[i + 1];
      i += 1;
    } else out += typed[i] === "~" ? old : typed[i];
  }
  return out;
}

/** The text that takes the place of a match. A line break is "\n". */
export function fillReplacement(to: string, groups: readonly string[]): string {
  let out = "";
  let once: "u" | "l" | "" = "";
  let all: "U" | "L" | "" = "";
  const add = (text: string) => {
    for (const ch of text) {
      let one = all === "U" ? ch.toUpperCase() : all === "L" ? ch.toLowerCase() : ch;
      if (once !== "") one = once === "u" ? ch.toUpperCase() : ch.toLowerCase();
      once = "";
      out += one;
    }
  };
  const c = [...to];
  for (let i = 0; i < c.length; i++) {
    if (c[i] === "&") add(groups[0]);
    else if (c[i] === "\r") out += "\n";
    else if (c[i] === "\\" && i + 1 < c.length) {
      i += 1;
      const ch = c[i];
      if (/\d/.test(ch)) add(groups[Number(ch)] ?? "");
      else if (ch === "u" || ch === "l") once = ch;
      else if (ch === "U" || ch === "L") all = ch;
      else if (ch === "e" || ch === "E") {
        once = "";
        all = "";
      } else if (ch === "r") out += "\n";
      else if (ch === "n") out += "\u0000";
      else if (ch === "t") add("\t");
      else if (ch === "b") add("\b");
      else add(ch);
    } else add(c[i]);
  }
  return out;
}

interface Flags {
  all: boolean;
  count: boolean;
  quiet: boolean;
  anyCase: "i" | "I" | undefined;
}

/** Runs ":s" or ":&" with what follows its name, and gives back a command after "|". `first` and `last` are counted from 0. */
export function substitute(ed: Ed, name: string, text: string, first: number, last: number, tally: Tally | null): string | null {
  const next: { line: string | null } = { line: null };
  readAndSwap(ed, name, text, first, last, tally, next);
  return next.line;
}

function readAndSwap(ed: Ed, name: string, text: string, first: number, last: number, tally: Tally | null, next: { line: string | null }): boolean {
  let rest = text;
  let source: string | null = null;
  let toEnd = false;
  let which: "sub" | "any" = "sub";
  const delimiter = rest[0] ?? "";
  if (name === "s" && delimiter !== "" && !/[\s\d"|cegriIp]/.test(delimiter)) {
    if (/[a-zA-Z]/.test(delimiter)) return beep(ed, "E146: Regular expressions can't be delimited by letters");
    if (delimiter === "\\") return refuse(ed);
    const split = splitPattern(rest.slice(1), delimiter);
    source = split.pattern;
    which = "any";
    const to = readReplacement(split.rest ?? "", delimiter);
    rest = to.rest;
    if (to.text.startsWith("\\=")) return refuse(ed);
    ed.swap = { typed: to.text, to: fillTilde(to.text, ed.swap?.to ?? ""), flags: ed.swap?.flags ?? "" };
  } else {
    if (!ed.swap) return beep(ed, "E35: No previous regular expression");
    toEnd = !ed.wantOld && ed.want === END;
    ed.swap = { ...ed.swap, to: fillTilde(ed.swap.typed, ed.swap.to) };
  }

  // "&" as the first flag keeps the flags of the last time.
  let flags = "";
  if (rest[0] === "&") {
    flags = ed.swap.flags;
    rest = rest.slice(1);
  }
  const typed = /^[cegiInpr#l]*/.exec(rest)?.[0] ?? "";
  rest = rest.slice(typed.length).trimStart();
  const read: Flags = { all: false, count: false, quiet: false, anyCase: undefined };
  for (const flag of flags + typed) {
    if (flag === "g") read.all = !read.all;
    else if (flag === "e") read.quiet = !read.quiet;
    else if (flag === "n") read.count = true;
    else if (flag === "i" || flag === "I") read.anyCase = flag;
    else if (flag === "r") which = "any";
    else return refuse(ed);
  }
  ed.swap = { ...ed.swap, flags: (read.all ? "g" : "") + (read.quiet ? "e" : "") + (read.count ? "n" : "") + (read.anyCase ?? "") };
  let from = first;
  let to = last;
  const amount = /^\d+/.exec(rest)?.[0];
  if (amount) {
    if (Number(amount) === 0) return beep(ed, "E939: Positive count required");
    from = to;
    to = Math.min(ed.lines.length - 1, to + Number(amount) - 1);
    rest = rest.slice(amount.length).trimStart();
  }
  if (rest[0] === "|") next.line = rest.slice(1);
  else if (rest !== "" && rest[0] !== '"') return beep(ed, `E488: Trailing characters: ${rest}`);

  if (source === "\\n" && ed.swap.typed === "" && typed.replace(/g/, "") === "") return joinAll(ed, from, to, tally);
  // & and a bare :s use the pattern of the last :s, and n still goes to what was searched for last.
  const known = source ? pickPattern(ed, source, "sub") : which === "any" ? pickPattern(ed, "", "sub") : ed.patterns.sub;
  if (known === null) return beep(ed, NO_PATTERN);
  const pattern = compileFor(ed, known, read.anyCase);
  if (typeof pattern === "string") return beep(ed, pattern);
  return swapAll(ed, pattern, known, read, from, to, toEnd, tally);
}

function readReplacement(text: string, delimiter: string): { text: string; rest: string } {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\") i += 1;
    else if (text[i] === delimiter) return { text: unescape(text.slice(0, i), delimiter), rest: text.slice(i + 1) };
  }
  return { text: unescape(text, delimiter), rest: "" };
}

/** An escaped delimiter is itself, unless it means something in a replacement. */
function unescape(text: string, delimiter: string): string {
  return delimiter === "&" || delimiter === "~" || delimiter === "\\" ? text : text.split(`\\${delimiter}`).join(delimiter);
}

/** :%s/\n// joins lines, and Vim does it as a join. */
function joinAll(ed: Ed, from: number, to: number, tally: Tally | null): boolean {
  const n = to - from + (to < ed.lines.length - 1 ? 2 : 1);
  ed.cursor = { line: from, col: ed.cursor.col };
  if (n > 1) {
    join(ed, n, false);
    ed.message = "";
    say(ed, n - 1, 1, tally);
  }
  pickPattern(ed, "\\n", "sub");
  return true;
}

function say(ed: Ed, times: number, lines: number, tally: Tally | null): void {
  if (tally) {
    tally.times += times;
    tally.lines += lines;
  } else if (times > 2) ed.message = `${times} substitutions on ${lines} line${lines === 1 ? "" : "s"}`;
}

/**
 * Vim's own loop over lines and matches. A line is put together piece by piece and written back when nothing more is found
 * in it. After a match over a line break the joined line is looked at again, from behind the match.
 */
function swapAll(ed: Ed, pattern: Pattern, known: string, flags: Flags, from: number, to: number, toEnd: boolean, tally: Tally | null): boolean {
  const replacement = (ed.swap as NonNullable<Ed["swap"]>).to;
  const old = ed.cursor;
  let last = to;
  let times = 0;
  let onLines = 0;
  let firstChange = -1;
  let { all } = flags;

  for (let line = from; line <= last && line < ed.lines.length; line++) {
    let found = matchLine(ed.lines, line, 0, pattern);
    if (!found) continue;
    if (times === 0) markJump(ed);
    /** The line being read, and what is made of it so far. */
    let source = line;
    let text = ed.lines[line];
    let made: string | null = null;
    /** The next character to copy, where to search on, and where the last match ended. */
    let copied = 0;
    let at = 0;
    let ended = -1;
    let swallowed = 0;
    let counted = false;
    for (;;) {
      const searched = source;
      if (found.line > source) {
        line += found.line - source;
        source = found.line;
        text = ed.lines[source] ?? "";
      }
      if (line >= ed.lines.length) break;
      ed.cursor = { line, col: 0 };
      let again = false;
      let stop = false;
      let over = found.endLine - source;
      if (at === ended && found.endLine === searched && at === found.endCol) {
        // An empty match right behind the last one does not count.
        if (at >= len(text)) stop = true;
        else at += 1;
      } else {
        at = ended = found.endCol;
        times += 1;
        counted = true;
        if (flags.count) {
          if (over > 0) {
            at = len(text);
            over = 0;
            stop = true;
          }
        } else {
          if (source + over >= ed.lines.length) {
            over = ed.lines.length - 1 - source;
            stop = true;
          }
          const piece: string = fillReplacement(replacement, found.groups);
          mayGrow(ed, piece.length);
          made = (made ?? "") + slice(text, copied, found.col) + piece;
          swallowed += over;
          if (over > 0) {
            source += over;
            text = ed.lines[source];
            if (source <= last) again = true;
            else all = false;
          }
          copied = found.endCol;
          if (stop) {
            text = "";
            copied = 0;
          }
          if (firstChange < 0) firstChange = line;
          const parts: string[] = made.split("\n");
          for (const part of parts.slice(0, -1)) {
            saveOnly(ed, line, 0);
            addLines(ed, line, [part]);
            shiftMarks(ed, line + 1, Infinity, 1, 0);
            source += 1;
            line += 1;
            last += 1;
            ed.cursor = { line, col: 0 };
          }
          made = parts[parts.length - 1];
        }
      }

      const done: boolean = stop || line > last || !(all || again) || (at >= len(text) && over === 0 && !pattern.overLines);
      let next: Found | null | undefined;
      if (!done && swallowed === 0) next = matchLine(ed.lines, source, at, pattern);
      if (!next || next.line > source) {
        if (made !== null) {
          made += slice(text, copied);
          // Counted from the end, the places stay the same in the new line.
          const atBack: number = len(text) - at;
          const endedBack: number = len(text) - ended;
          saveOnly(ed, line, 1);
          putLine(ed, line, made);
          if (swallowed > 0) {
            saveOnly(ed, line + 1, swallowed);
            dropLines(ed, line + 1, swallowed);
            shiftMarks(ed, line + 1, line + swallowed, null, -swallowed);
            last -= swallowed;
            swallowed = 0;
          }
          source = line;
          text = made;
          made = null;
          at = len(text) - atBack;
          ended = len(text) - endedBack;
          copied = 0;
        }
        if (next === undefined && !done) next = matchLine(ed.lines, source, at, pattern);
        if (!next) {
          if (next === undefined) line -= Math.max(0, found.line - searched);
          break;
        }
      }
      found = next;
    }
    if (counted) onLines += 1;
  }

  if (times === 0) {
    if (!tally && !flags.quiet) return beep(ed, `E486: Pattern not found: ${known}`);
    return true;
  }
  if (flags.count) {
    ed.cursor = old;
    ed.message = `${times} match${times === 1 ? "" : "es"} on ${onLines} line${onLines === 1 ? "" : "s"}`;
  } else {
    noteChange(ed, firstChange, 0);
    say(ed, times, onLines, tally);
  }
  setMark(ed, "[", { line: from, col: 0 });
  setMark(ed, "]", { line: Math.min(last, ed.lines.length - 1), col: 0 });
  if (tally) tally.toText = true;
  else if (toEnd) toCell(ed, ed.cursor.line, END);
  else toFirstText(ed);
  return true;
}
