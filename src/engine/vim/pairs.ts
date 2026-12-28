/** Brackets and what belongs to them: % and the search for the bracket around the cursor. */
import { chars } from "./text";
import { lastLine, lineAt, type Ed } from "./state";
import type { Pos } from "./types";

/** What % knows. Objects also ask for < and >. */
const OPEN: Readonly<Record<string, string>> = { "(": ")", "{": "}", "[": "]" };
const CLOSE: Readonly<Record<string, string>> = { ")": "(", "}": "{", "]": "[" };

function backslashes(c: ArrayLike<string>, col: number): number {
  let n = 0;
  while (col - 1 - n >= 0 && c[col - 1 - n] === "\\") n += 1;
  return n;
}

/** /* and its end, for % on a comment. */
function comment(ed: Ed, from: Pos): { forward: boolean; pos: Pos } | null {
  const c = chars(lineAt(ed, from.line));
  const { line, col } = from;
  if (c[col] === "/") {
    if (c[col + 1] === "*") return { forward: true, pos: { line, col: col + 1 } };
    if (col > 0 && c[col - 1] === "*") return { forward: false, pos: { line, col: col - 1 } };
  } else if (c[col] === "*") {
    if (c[col + 1] === "/") return { forward: false, pos: from };
    if (col > 0 && c[col - 1] === "/") return { forward: true, pos: from };
  }
  return null;
}

function commentEnd(ed: Ed, from: Pos, forward: boolean): Pos | null {
  let { line, col } = from;
  let c = chars(lineAt(ed, line));
  let start: Pos | null = null;
  for (;;) {
    if (forward) {
      if (col < c.length) col += 1;
      else if (line < lastLine(ed)) {
        line += 1;
        c = chars(lineAt(ed, line));
        col = 0;
      } else return null;
      if (c[col] === "*" && c[col + 1] === "/") return { line, col: col + 1 };
    } else {
      if (col > 0) col -= 1;
      else if (line > 0) {
        line -= 1;
        c = chars(lineAt(ed, line));
        col = c.length;
      } else return start;
      if (col === 0) continue;
      if (c[col - 1] === "/" && c[col] === "*" && (col === 1 || c[col - 2] !== "*")) start = { line, col: col - 1 };
      else if (c[col - 1] === "*" && c[col] === "/") {
        if (start) return start;
        return col > 1 && c[col - 2] === "/" ? { line, col: col - 2 } : null;
      }
    }
  }
}

/**
 * The bracket that belongs to `want` (the one to be met first is given), searched from a place. Without `want`: the
 * partner of the first bracket on the line from the cursor on. Brackets in quotes are passed over, as Vim does it,
 * unless `plain` is set.
 */
export function findPair(ed: Ed, from: Pos, want: string | null, forward?: boolean, plain = false): Pos | null {
  let { line, col } = from;
  let c = chars(lineAt(ed, line));
  let init = want ?? "";
  let find: string;
  let back: boolean;
  let escaped = 0;
  if (want !== null) {
    // Looking for the "{" around the cursor means passing pairs that begin with "}".
    init = want === "<" ? ">" : want === ">" ? "<" : (OPEN[want] ?? CLOSE[want] ?? "");
    if (init === "") return null;
    find = want;
    back = forward === undefined ? want in OPEN || want === "<" : !forward;
  } else {
    const on = comment(ed, from);
    if (on) return commentEnd(ed, on.pos, on.forward);
    if (col >= c.length && col > 0) col = c.length - 1;
    while (col < c.length && !(c[col] in OPEN) && !(c[col] in CLOSE)) col += 1;
    if (col >= c.length) return null;
    init = c[col];
    back = init in CLOSE;
    find = back ? CLOSE[init] : OPEN[init];
    escaped = backslashes(c, col) & 1;
  }

  let depth = 0;
  let quotes = plain ? 0 : -1;
  let inQuote = false;
  let startInQuotes: boolean | null = null;
  for (;;) {
    if (back) {
      if (col === 0) {
        if (line === 0) return null;
        line -= 1;
        c = chars(lineAt(ed, line));
        col = c.length;
        if (!plain) quotes = -1;
      } else col -= 1;
    } else if (col >= c.length) {
      if (line === lastLine(ed)) return null;
      line += 1;
      c = chars(lineAt(ed, line));
      col = 0;
      if (!plain) quotes = -1;
    } else col += 1;

    if (quotes === -1) {
      // An odd number of quotes on a line means that quotes say nothing there.
      let atStart = false;
      let n = 0;
      let i = 0;
      for (; i < c.length; i++) {
        if (i === col + (back ? 1 : 0)) atStart = (n & 1) === 0 ? false : true;
        if (c[i] === '"' && (i === 0 || c[i - 1] !== "'" || c[i + 1] !== "'")) n += 1;
        if (c[i] === "\\" && i + 1 < c.length) i += 1;
      }
      quotes = (n & 1) === 0 ? 1 : 0;
      if (quotes === 0) {
        inQuote = false;
        if (c[c.length - 1] === "\\") {
          quotes = 1;
          if (startInQuotes === null) {
            inQuote = true;
            startInQuotes = true;
          } else if (back) inQuote = true;
        }
        if (line > 0 && lineAt(ed, line - 1).endsWith("\\")) {
          quotes = 1;
          if (startInQuotes === null) {
            inQuote = atStart;
            if (inQuote) startInQuotes = true;
          } else if (!back) inQuote = true;
        }
      }
    }
    startInQuotes ??= false;

    const ch = c[col] ?? "";
    if (ch === "") {
      if (col === 0 || c[col - 1] !== "\\") {
        inQuote = false;
        startInQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      if (quotes === 1 && (backslashes(c, col) & 1) === 0) {
        inQuote = !inQuote;
        startInQuotes = false;
      }
      continue;
    }
    if (ch === "'" && !plain) {
      // A single character in quotes, like '(', is passed over whole.
      if (back) {
        if (col > 1 && c[col - 2] === "'") {
          col -= 2;
          continue;
        }
        if (col > 2 && c[col - 2] === "\\" && c[col - 3] === "'") {
          col -= 3;
          continue;
        }
      } else if (col + 1 < c.length) {
        if (c[col + 1] === "\\" && col + 2 < c.length && c[col + 3] === "'") {
          col += 3;
          continue;
        }
        if (c[col + 2] === "'") {
          col += 2;
          continue;
        }
      }
    }
    if ((!inQuote || startInQuotes) && (ch === init || ch === find) && (backslashes(c, col) & 1) === escaped) {
      if (ch === init) depth += 1;
      else if (depth === 0) return { line, col };
      else depth -= 1;
    }
  }
}
