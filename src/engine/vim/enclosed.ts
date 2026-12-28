/** Text objects with two ends that belong together: brackets, quotes and tags. */
import { before, chars, indentLen, isBlank, samePos } from "./text";
import { curLine, isVisual, lineAt, markJump, type Ed } from "./state";
import { grown, type Thing } from "./objects";
import { compile, type Pattern } from "./pattern";
import { find } from "./search";
import { at, decCursor, decl, inc, incCursor, incl } from "./words";
import { findPair } from "./pairs";
import type { Pos } from "./types";

/** Only blanks stand in front of the cursor and under it. */
const inIndent = (ed: Ed): boolean => indentLen(curLine(ed)) >= ed.cursor.col + 1;

/** i( a( i{ a{ i[ a[ i< a< */
export function bracketObject(ed: Ed, thing: Thing, count: number, around: boolean, open: string, close: string): boolean {
  const old = ed.cursor;
  const selecting = isVisual(ed.mode);
  let first = old;
  let last = old;
  const anchor = grown(ed);
  if (!anchor) {
    markJump(ed);
    if (open === "{") while (inIndent(ed)) if (incCursor(ed) !== 0) break;
    if (at(ed, ed.cursor) === open) ed.cursor = { line: ed.cursor.line, col: ed.cursor.col + 1 };
  } else if (before(anchor, ed.cursor)) {
    first = anchor;
    ed.cursor = anchor;
  } else last = anchor;

  const giveUp = (): boolean => {
    ed.cursor = old;
    return false;
  };
  // The pair around the cursor, or else the next one after it.
  const outwards = findPair(ed, ed.cursor, open, undefined, true) !== null;
  for (let n = 0; n < count; n++) {
    const pos = outwards ? findPair(ed, ed.cursor, open, undefined, true) : findPair(ed, ed.cursor, open, true, true);
    if (!pos) return giveUp();
    ed.cursor = pos;
  }
  let start = ed.cursor;
  let end = findPair(ed, start, close);
  if (!end) return giveUp();
  ed.cursor = end;

  let atLineStart = false;
  while (!around) {
    start = incl(ed, start).pos;
    atLineStart = ed.cursor.col === 0;
    ed.cursor = decl(ed, ed.cursor).pos;
    // Only blanks in front of the closing one: they stay.
    while (inIndent(ed)) {
      atLineStart = true;
      const step = decl(ed, ed.cursor);
      ed.cursor = step.pos;
      if (step.how !== 0) break;
    }
    if (!selecting || before(start, first) || before(last, ed.cursor) || samePos(start, ed.cursor)) break;
    // The selection has all of this already: one pair further out.
    ed.cursor = decl(ed, first).pos;
    const outer = findPair(ed, ed.cursor, open);
    if (!outer) return giveUp();
    start = outer;
    end = findPair(ed, outer, close);
    if (!end) return giveUp();
    ed.cursor = end;
  }

  if (selecting) {
    // Nothing between the two: the selection stays as it was.
    if (!around && samePos(start, end)) return giveUp();
    if (atLineStart && at(ed, ed.cursor) !== "") ed.cursor = inc(ed, ed.cursor).pos;
    ed.anchor = start;
    ed.mode = "visual";
    return true;
  }
  thing.start = start;
  thing.linewise = false;
  thing.inclusive = false;
  if (atLineStart) ed.cursor = incl(ed, ed.cursor).pos;
  else if (!before(ed.cursor, start)) thing.inclusive = true;
  else ed.cursor = start;
  return true;
}

// ---------------------------------------------------------------- quotes

function nextQuote(c: ArrayLike<string>, from: number, quote: string, escapes: boolean): number {
  for (let col = from; col < c.length; col++) {
    if (escapes && c[col] === "\\") col += 1;
    else if (c[col] === quote) return col;
  }
  return -1;
}

function lastQuote(c: ArrayLike<string>, from: number, quote: string, escapes: boolean): number {
  let col = from;
  while (col > 0) {
    col -= 1;
    let n = 0;
    if (escapes) while (col - n > 0 && c[col - n - 1] === "\\") n += 1;
    if (n & 1) col -= n;
    else if (c[col] === quote) break;
  }
  return col;
}

/** i" a" and the same with ' and ` */
export function quoteObject(ed: Ed, thing: Thing, count: number, around: boolean, quote: string): boolean {
  const c = chars(curLine(ed));
  const { line } = ed.cursor;
  const selecting = isVisual(ed.mode) && ed.anchor !== null;
  const here = ed.cursor.col;
  const other = ed.anchor ?? ed.cursor;
  if (selecting && other.line !== line) return false;
  const single = !selecting || other.col === here;
  // A selection grows on the side of the cursor.
  const onwards = other.col < here;
  const low = Math.min(other.col, here);
  const high = Math.max(other.col, here);
  const inside = !single && low > 0 && c[low - 1] === quote && c[high] !== undefined && c[high + 1] === quote;
  const nearest = single ? -1 : nextQuote(c, low, quote, false);
  const holdsQuote = nearest >= 0 && nearest <= high;

  let from = here;
  let to = -1;
  if (!single && c[here] === quote && onwards) {
    from = nextQuote(c, here + 1, quote, false);
    if (from < 0) return false;
    to = nextQuote(c, from + 1, quote, true);
    if (to < 0) {
      to = from;
      from = here;
    }
  } else if (!single && c[here] === quote) {
    to = lastQuote(c, here, quote, false);
    if (c[to] !== quote) return false;
    from = lastQuote(c, to, quote, true);
    if (c[from] !== quote) {
      from = to;
      to = here;
    }
  } else if (c[here] === quote || !single) {
    const first = single ? here : onwards ? nextQuote(c, here, quote, false) : lastQuote(c, here, quote, false);
    from = 0;
    for (;;) {
      from = nextQuote(c, from, quote, false);
      if (from < 0 || from > first) return false;
      to = nextQuote(c, from + 1, quote, true);
      if (to < 0) return false;
      if (from <= first && first <= to) break;
      from = to + 1;
    }
  } else {
    from = lastQuote(c, here, quote, true);
    if (c[from] !== quote) {
      from = nextQuote(c, from, quote, false);
      if (from < 0) return false;
    }
    to = nextQuote(c, from + 1, quote, true);
    if (to < 0) return false;
  }

  if (around) {
    if (isBlank(c[to + 1] ?? "")) while (isBlank(c[to + 1] ?? "")) to += 1;
    else while (from > 0 && isBlank(c[from - 1])) from -= 1;
  }
  if (!around && count < 2 && (single || !inside)) from += 1;
  const start = { line, col: from };
  ed.cursor = { line, col: to };
  const past = (around || count > 1 || inside) && incCursor(ed) === 2;
  if (!selecting) {
    thing.start = start;
    thing.linewise = false;
    thing.inclusive = past;
    return true;
  }
  if (single || onwards) {
    decCursor(ed);
    if (single || (!holdsQuote && (inside || (c[low] !== quote && c[low - 1] !== quote)))) ed.anchor = start;
  } else {
    if (inside || (!holdsQuote && c[high] !== quote && c[high + 1] !== quote)) {
      decCursor(ed);
      ed.anchor = ed.cursor;
    }
    ed.cursor = start;
  }
  if (ed.mode === "visual-line") ed.mode = "visual";
  return true;
}

// ---------------------------------------------------------------- tags

const AS_WRITTEN = { ignorecase: false, smartcase: false };
const ANY_OPEN = "<[^ \\t>/!]\\+\\%(\\_s\\_[^>]\\{-}[^/]>\\|$\\|\\_s\\=>\\)";
const ANY_CLOSE = "</[^>]*>";

/** The tag that belongs to the place, with pairs in between passed over. */
function tagPair(ed: Ed, from: Pos, open: string, close: string, forward: boolean): Pos | null {
  const either: Pattern = compile(`\\m\\(${open}\\m\\)\\|\\(${close}\\m\\)`, AS_WRITTEN);
  const closing: Pattern = compile(`\\m${close}`, AS_WRITTEN);
  let depth = 1;
  let pos = from;
  for (;;) {
    const hit = find(ed, pos, either, { forward, count: 1, wrap: false, overlap: true });
    if (!hit) return null;
    pos = hit.pos;
    const here = find(ed, pos, closing, { forward: true, count: 1, here: true, wrap: false });
    const isClose = here !== null && samePos(here.pos, pos);
    if (isClose !== forward) depth += 1;
    else {
      depth -= 1;
      if (depth === 0) return pos;
    }
  }
}

/** Whether the cursor is in <name …> or, asked for the end, in </name>. */
function inTag(ed: Ed, end: boolean): boolean {
  const c = chars(curLine(ed));
  let col = ed.cursor.col;
  while (col > 0) {
    if (c[col] === "<") break;
    col -= 1;
    if (c[col] === ">") break;
  }
  if (c[col] !== "<") return false;
  if (end) return c[col + 1] === "/";
  if (c[col + 1] === "/") return false;
  let pos: Pos = { line: ed.cursor.line, col };
  let last = "";
  for (;;) {
    const step = inc(ed, pos);
    if (step.how === -1) return false;
    pos = step.pos;
    const ch = at(ed, pos);
    if (ch === ">") return last !== "/";
    last = ch;
  }
}

/** it at */
export function tagObject(ed: Ed, thing: Thing, count: number, around: boolean): boolean {
  const old = ed.cursor;
  const selecting = isVisual(ed.mode);
  let first = old;
  let last = selecting ? old : decl(ed, old).pos;
  const anchor = grown(ed);
  if (!anchor) {
    markJump(ed);
    while (inIndent(ed)) if (incCursor(ed) !== 0) break;
    if (inTag(ed, false)) {
      while (at(ed, ed.cursor) !== ">") if (incCursor(ed) < 0) break;
    } else if (inTag(ed, true)) {
      while (at(ed, ed.cursor) !== "<") if (decCursor(ed) < 0) break;
      decCursor(ed);
      last = ed.cursor;
    }
  } else if (before(anchor, ed.cursor)) {
    first = anchor;
    ed.cursor = anchor;
  } else last = anchor;

  let whole = around;
  let times = count;
  for (;;) {
    for (let n = 0; n < times; n++) {
      const pos = tagPair(ed, ed.cursor, ANY_OPEN, ANY_CLOSE, false);
      if (!pos) {
        ed.cursor = old;
        return false;
      }
      ed.cursor = pos;
    }
    let start = ed.cursor;
    const name = /^[^>\s]*/.exec([...lineAt(ed, start.line)].slice(start.col + 1).join(""))?.[0] ?? "";
    if (name === "") {
      ed.cursor = old;
      return false;
    }
    incCursor(ed);
    const close = tagPair(ed, ed.cursor, `<${name}\\>\\%(\\_s\\_[^>]\\{-}\\_[^/]>\\|\\_s\\?>\\)\\c`, `</${name}>\\c`, true);
    if (!close || before(close, last)) {
      // A tag that is never closed, like <br>: try the one around it.
      times = 1;
      ed.cursor = start;
      continue;
    }
    ed.cursor = close;
    let inclusive = true;
    if (whole) {
      while (at(ed, ed.cursor) !== ">") if (incCursor(ed) < 0) break;
    } else if (at(ed, close) === "<") {
      if (!selecting && close.col === 0) {
        inclusive = false;
        thing.keepEnd = true;
      } else decCursor(ed);
    }
    const end = ed.cursor;
    if (!whole) {
      ed.cursor = start;
      // A ">" between quotes does not end the tag. Any quote ends any other, as in Vim.
      let quoted = false;
      while (incCursor(ed) >= 0) {
        const ch = at(ed, ed.cursor);
        if (ch === ">" && !quoted) {
          incCursor(ed);
          start = ed.cursor;
          break;
        }
        if (ch === '"' || ch === "'") quoted = !quoted;
      }
      ed.cursor = end;
      if (selecting && samePos(start, first) && samePos(end, last)) {
        // This text is selected already: now with its tags.
        whole = true;
        ed.cursor = first;
        times = count;
        continue;
      }
    }
    const empty = before(end, start);
    if (empty) ed.cursor = start;
    if (selecting) {
      ed.anchor = start;
      ed.mode = "visual";
    } else {
      thing.start = start;
      thing.linewise = false;
      thing.inclusive = empty ? false : inclusive;
    }
    return true;
  }
}
