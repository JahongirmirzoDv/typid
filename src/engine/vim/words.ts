/** Moves by characters, words, sentences and paragraphs, step by step as Vim takes them. */
import { charAt, charClass, len, samePos } from "./text";
import { curLine, lastLine, lineAt, type Ed } from "./state";
import type { Pos } from "./types";

/** One step on: 0 within a line, 2 onto its end, 1 onto the next line, -1 at the end of the text. */
export function inc(ed: Ed, pos: Pos): { pos: Pos; how: -1 | 0 | 1 | 2 } {
  const size = len(lineAt(ed, pos.line));
  if (pos.col < size) return { pos: { line: pos.line, col: pos.col + 1 }, how: pos.col + 1 < size ? 0 : 2 };
  if (pos.line < lastLine(ed)) return { pos: { line: pos.line + 1, col: 0 }, how: 1 };
  return { pos, how: -1 };
}

/** One step on that passes over the end of a line. */
export function incl(ed: Ed, pos: Pos): { pos: Pos; how: -1 | 0 | 1 | 2 } {
  const step = inc(ed, pos);
  return step.how >= 1 && step.pos.col > 0 ? inc(ed, step.pos) : step;
}

/** One step back: 0 within a line, 1 onto the end of the line before, -1 at the start of the text. */
export function dec(ed: Ed, pos: Pos): { pos: Pos; how: -1 | 0 | 1 } {
  if (pos.col > 0) return { pos: { line: pos.line, col: Math.min(pos.col, len(lineAt(ed, pos.line)) + 1) - 1 }, how: 0 };
  if (pos.line > 0) return { pos: { line: pos.line - 1, col: len(lineAt(ed, pos.line - 1)) }, how: 1 };
  return { pos, how: -1 };
}

export function decl(ed: Ed, pos: Pos): { pos: Pos; how: -1 | 0 | 1 } {
  const step = dec(ed, pos);
  return step.how === 1 && step.pos.col > 0 ? dec(ed, step.pos) : step;
}

export function incCursor(ed: Ed): -1 | 0 | 1 | 2 {
  const step = inc(ed, ed.cursor);
  ed.cursor = step.pos;
  return step.how;
}
export function decCursor(ed: Ed): -1 | 0 | 1 {
  const step = dec(ed, ed.cursor);
  ed.cursor = step.pos;
  return step.how;
}

export const at = (ed: Ed, pos: Pos): string => charAt(lineAt(ed, pos.line), pos.col);

/** The kind of character under the cursor. For big words there are only blanks and the rest. */
export function cls(ed: Ed, big: boolean): number {
  const c = charClass(charAt(curLine(ed), ed.cursor.col));
  return c !== 0 && big ? 1 : c;
}

const onEmptyLine = (ed: Ed): boolean => ed.cursor.col === 0 && curLine(ed) === "";

/** Passes over all characters of one kind. True when the text ended there. */
function skip(ed: Ed, kind: number, big: boolean, forward: boolean): boolean {
  while (cls(ed, big) === kind) if ((forward ? incCursor(ed) : decCursor(ed)) === -1) return true;
  return false;
}

/** w and W. With `stopAtEnd` (after an operator) the last word does not run into the next line. */
export function wordForward(ed: Ed, count: number, big: boolean, stopAtEnd: boolean): boolean {
  for (let n = count - 1; n >= 0; n--) {
    const kind = cls(ed, big);
    const inLast = ed.cursor.line === lastLine(ed);
    let how: number = incCursor(ed);
    if (how === -1 || (how >= 1 && inLast)) return false;
    if (how >= 1 && stopAtEnd && n === 0) return true;
    if (kind !== 0) {
      while (cls(ed, big) === kind) {
        how = incCursor(ed);
        if (how === -1 || (how >= 1 && stopAtEnd && n === 0)) return true;
      }
    }
    while (cls(ed, big) === 0) {
      if (onEmptyLine(ed)) break;
      how = incCursor(ed);
      // Blanks at the end of a line are a stop too: the indent of the next line stays.
      if (how === -1 || (how >= 1 && (inLast || (stopAtEnd && n === 0)))) return true;
    }
  }
  return true;
}

/** b and B. With `stop`, a word begun is a word done (for text objects). */
export function wordBack(ed: Ed, count: number, big: boolean, stop: boolean): boolean {
  let halt = stop;
  for (let n = 0; n < count; n++, halt = false) {
    const kind = cls(ed, big);
    if (decCursor(ed) === -1) return false;
    if (!halt || kind === cls(ed, big) || kind === 0) {
      let found = false;
      while (cls(ed, big) === 0) {
        if (onEmptyLine(ed)) {
          found = true;
          break;
        }
        if (decCursor(ed) === -1) return true;
      }
      if (found) continue;
      if (skip(ed, cls(ed, big), big, false)) return true;
    }
    incCursor(ed);
  }
  return true;
}

/** e and E, and what cw goes by: with `stop`, the end of a word counts when the cursor is on it. */
export function wordEnd(ed: Ed, count: number, big: boolean, stop: boolean, stopOnEmpty: boolean): boolean {
  let halt = stop;
  for (let n = 0; n < count; n++, halt = false) {
    const kind = cls(ed, big);
    if (incCursor(ed) === -1) return false;
    if (cls(ed, big) === kind && kind !== 0) {
      if (skip(ed, kind, big, true)) return false;
    } else if (!halt || kind === 0) {
      let found = false;
      while (cls(ed, big) === 0) {
        if (stopOnEmpty && onEmptyLine(ed)) {
          found = true;
          break;
        }
        if (incCursor(ed) === -1) return false;
      }
      if (found) continue;
      if (skip(ed, cls(ed, big), big, true)) return false;
    }
    decCursor(ed);
  }
  return true;
}

/** ge and gE. With `stopAtStart` it stays on its line (for text objects). */
export function wordEndBack(ed: Ed, count: number, big: boolean, stopAtStart: boolean): boolean {
  for (let n = 0; n < count; n++) {
    const kind = cls(ed, big);
    let how: number = decCursor(ed);
    if (how === -1) return false;
    if (stopAtStart && how === 1) return true;
    if (kind !== 0) {
      while (cls(ed, big) === kind) {
        how = decCursor(ed);
        if (how === -1 || (stopAtStart && how === 1)) return true;
      }
    }
    while (cls(ed, big) === 0) {
      if (onEmptyLine(ed)) break;
      how = decCursor(ed);
      if (how === -1 || (stopAtStart && how === 1)) return true;
    }
  }
  return true;
}

const blank = (ch: string) => ch === " " || ch === "\t";
const ENDS = ".!?";
const CLOSERS = ")]\"'";
const among = (set: string, ch: string) => ch !== "" && set.includes(ch);

/** ) and (: where the sentence begins, or null. */
export function sentence(ed: Ed, from: Pos, forward: boolean, count: number): Pos | null {
  let pos = from;
  const step = (p: Pos) => (forward ? incl(ed, p) : decl(ed, p));
  let retried = false;
  for (let left = count - 1; left >= 0; left--) {
    let noSkip = false;
    let found = false;
    const begin = pos;
    if (at(ed, pos) === "") {
      // On an empty line: on to the next line that is not.
      const start = pos;
      do {
        const s = step(pos);
        pos = s.pos;
        if (s.how === -1) {
          if (left > 0 && samePos(pos, start)) return null;
          break;
        }
      } while (at(ed, pos) === "");
      found = forward;
    } else if (!forward) pos = decl(ed, pos).pos;

    if (!found) {
      // Back over blanks and marks to the end of the text before them.
      let dot = false;
      for (let ch = at(ed, pos); blank(ch) || among(ENDS + CLOSERS, ch); ch = at(ed, pos)) {
        const s = decl(ed, pos);
        if (s.how === -1 || (lineAt(ed, s.pos.line) === "" && forward)) break;
        if (dot) break;
        if (among(ENDS, ch)) dot = true;
        if (among(CLOSERS, ch) && !among(ENDS + CLOSERS, at(ed, s.pos))) break;
        pos = s.pos;
      }
      const startLine = pos.line;
      for (;;) {
        const ch = at(ed, pos);
        if (ch === "") {
          if (!forward && pos.line !== startLine) pos = { line: pos.line + 1, col: pos.col };
          break;
        }
        if (among(ENDS, ch)) {
          let to = pos;
          let how: number;
          do {
            const s = inc(ed, to);
            to = s.pos;
            how = s.how;
          } while (how !== -1 && among(CLOSERS, at(ed, to)));
          const next = at(ed, to);
          if (how === -1 || blank(next) || next === "") {
            pos = to;
            if (at(ed, pos) === "") pos = inc(ed, pos).pos;
            break;
          }
        }
        const s = step(pos);
        pos = s.pos;
        if (s.how === -1) {
          if (left > 0) return null;
          noSkip = true;
          break;
        }
      }
    }
    while (!noSkip && blank(at(ed, pos))) {
      const s = incl(ed, pos);
      pos = s.pos;
      if (s.how === -1) break;
    }
    // A line that begins with a quote or a mark led back to itself: once more from the next character.
    if (forward && !retried && samePos(pos, begin)) {
      const s = incl(ed, pos);
      if (s.how === -1) break;
      pos = s.pos;
      retried = true;
      left += 1;
    } else retried = false;
  }
  return pos;
}

/** } and {: the empty line after or before a block of text. `toEnd`: the text ended first. */
export function paragraph(ed: Ed, from: number, forward: boolean, count: number): { line: number; toEnd: boolean } | null {
  let line = from;
  const last = lastLine(ed);
  for (let left = count - 1; left >= 0; left--) {
    let passed = false;
    for (let first = true; ; first = false) {
      const empty = lineAt(ed, line) === "";
      if (!empty) passed = true;
      if (!first && passed && empty) break;
      line += forward ? 1 : -1;
      if (line < 0 || line > last) {
        if (left > 0) return null;
        line -= forward ? 1 : -1;
        break;
      }
    }
  }
  return { line, toEnd: forward && line === last };
}
