/** The lines a ":" command works on: 5 . $ % 'a /pat/ +2 and what stands between them. */
import { compileFor, find, splitPattern, pickPattern, NO_PATTERN } from "./search";
import { markAt } from "./motions";
import { fixCursor, lastLine, type Ed } from "./state";

export interface Range {
  /** Counted from 1 as typed; 0 stands for "before the first line". */
  from: number;
  to: number;
  /** How many addresses were typed: 0 for none, 1, 2 or more. */
  given: number;
  rest: string;
}

export interface Address {
  line: number | null;
  rest: string;
}

/** One address, counted from line `here`. A string is what Vim would say is wrong. */
export function readAddress(ed: Ed, text: string, here: number = ed.cursor.line + 1): Address | string {
  let rest = text.trimStart();
  let line: number | null = null;
  const first = rest[0] ?? "";
  if (first === ".") {
    line = here;
    rest = rest.slice(1);
  } else if (first === "$") {
    line = lastLine(ed) + 1;
    rest = rest.slice(1);
  } else if (first === "'") {
    const pos = markAt(ed, rest[1] ?? "");
    if (!pos) return "E20: Mark not set";
    if (pos.line > lastLine(ed)) return "E19: Mark has invalid line number";
    line = pos.line + 1;
    rest = rest.slice(2);
  } else {
    const digits = /^\d+/.exec(rest)?.[0];
    if (digits) {
      line = Number(digits);
      rest = rest.slice(digits.length);
    }
  }
  for (;;) {
    rest = rest.trimStart();
    if (rest[0] === "/" || rest[0] === "?") {
      // Behind another address the search begins there.
      const from: number = line ? Math.min(line, lastLine(ed) + 1) : here;
      const hit = lineOfPattern(ed, rest, from);
      if (typeof hit === "string") return hit;
      ({ line, rest } = hit);
      continue;
    }
    const step = /^([+-]?)(\d*)/.exec(rest) as RegExpExecArray;
    if (step[0] === "") break;
    line ??= here;
    const by = step[2] === "" ? 1 : Number(step[2]);
    line += step[1] === "-" ? -by : by;
    rest = rest.slice(step[0].length);
  }
  return { line, rest };
}

function lineOfPattern(ed: Ed, text: string, from: number): { line: number; rest: string } | string {
  const forward = text[0] === "/";
  const split = splitPattern(text.slice(1), text[0]);
  const known = pickPattern(ed, split.pattern, "search");
  if (known === null) return NO_PATTERN;
  const pattern = compileFor(ed, known);
  if (typeof pattern === "string") return pattern;
  ed.way = { forward, offset: { kind: "", by: 0 } };
  // Line 0 stands above the first one, which is then looked at too.
  const start = from === 0 ? { line: 0, col: 0 } : { line: from - 1, col: forward ? Infinity : 0 };
  const hit = find(ed, start, pattern, { forward, count: 1, here: forward && from === 0 });
  if (!hit) return `E486: Pattern not found: ${known}`;
  ed.wantOld = true;
  return { line: hit.pos.line + 1, rest: split.rest ?? "" };
}

/** All addresses in front of a command. */
export function readRange(ed: Ed, text: string): Range | string {
  let rest = text;
  let here = ed.cursor.line + 1;
  let from = here;
  let to = from;
  let given = 0;
  // Behind a ";" the cursor stays at that line, even when the rest goes wrong.
  let { cursor } = ed;
  const wrong = (message: string): string => {
    ed.cursor = cursor;
    return message;
  };
  for (;;) {
    from = to;
    to = here;
    const address = readAddress(ed, rest, here);
    if (typeof address === "string") return wrong(address);
    rest = address.rest;
    if (address.line === null) {
      if (rest[0] === "%") {
        from = 1;
        to = lastLine(ed) + 1;
        rest = rest.slice(1);
        given += 1;
      }
    } else to = address.line;
    given += 1;
    rest = rest.trimStart();
    if (rest[0] === ";") {
      here = to;
      ed.cursor = { line: Math.max(0, to - 1), col: ed.cursor.col };
      fixCursor(ed);
      ({ cursor } = ed);
    } else if (rest[0] !== ",") {
      if (given === 1) {
        from = to;
        if (address.line === null) given = 0;
      }
      break;
    }
    rest = rest.slice(1);
  }
  if (given > 1 && from > to && rest !== "") return wrong("E493: Backwards range given");
  if (from < 0 || to < 0 || from > lastLine(ed) + 1 || to > lastLine(ed) + 1) {
    // A bare number past the end only means the last line.
    if (rest !== "" || from < 0 || to < 0) return wrong("E16: Invalid range");
  }
  return { from, to, given, rest };
}
