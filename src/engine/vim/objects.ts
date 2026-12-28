/**
 * Text objects of words, sentences and paragraphs. Each one leaves the cursor on its end and
 * tells `Thing` where it starts. In a Visual mode it moves the other end of the selection
 * instead, and makes a selection that has already grown longer. False when there is none.
 */
import { before, isBlank, isEmptyOrBlank, samePos } from "./text";
import { isVisual, lastLine, lineAt, markJump, type Ed } from "./state";
import { at, cls, decCursor, decl, incl, sentence, wordBack, wordEnd, wordEndBack, wordForward } from "./words";
import type { Pos } from "./types";

/** What an operator works on, besides the cursor. */
export interface Thing {
  start: Pos;
  linewise: boolean;
  inclusive: boolean;
  /** The end stands, even in the first column of a line. */
  keepEnd?: boolean;
}

const inclCursor = (ed: Ed): number => {
  const step = incl(ed, ed.cursor);
  ed.cursor = step.pos;
  return step.how;
};
const declCursor = (ed: Ed): number => {
  const step = decl(ed, ed.cursor);
  ed.cursor = step.pos;
  return step.how;
};
function left(ed: Ed): boolean {
  if (ed.cursor.col === 0) return false;
  ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
  return true;
}

/** Back to the start of a run of characters of one kind. */
function backInLine(ed: Ed, big: boolean): void {
  const kind = cls(ed, big);
  while (ed.cursor.col > 0) {
    const pos = ed.cursor;
    decCursor(ed);
    if (cls(ed, big) !== kind) {
      ed.cursor = pos;
      return;
    }
  }
}

/** The other end of the selection when it is more than one character, else null. */
export function grown(ed: Ed): Pos | null {
  return isVisual(ed.mode) && ed.anchor && !samePos(ed.anchor, ed.cursor) ? ed.anchor : null;
}

/** iw aw iW aW */
export function wordObject(ed: Ed, thing: Thing, count: number, around: boolean, big: boolean): boolean {
  const selecting = isVisual(ed.mode);
  let n = count;
  let inclusive = true;
  let wantsBlanks = false;
  let start = ed.cursor;
  if (!grown(ed)) {
    backInLine(ed, big);
    start = ed.cursor;
    if ((cls(ed, big) === 0) === around) {
      if (!wordEnd(ed, 1, big, true, true)) return false;
    } else {
      wordForward(ed, 1, big, true);
      if (ed.cursor.col === 0) declCursor(ed);
      else left(ed);
      if (around) wantsBlanks = true;
    }
    if (selecting) ed.anchor = start;
    else thing.start = start;
    n -= 1;
  }

  for (; n > 0; n--) {
    inclusive = true;
    if (selecting && ed.anchor && before(ed.cursor, ed.anchor)) {
      // The cursor is at the start of the selection: it grows backwards.
      if (declCursor(ed) === -1) return false;
      if (around !== (cls(ed, big) !== 0)) {
        if (!wordBack(ed, 1, big, true)) return false;
      } else {
        if (!wordEndBack(ed, 1, big, true)) return false;
        inclCursor(ed);
      }
    } else {
      if (inclCursor(ed) === -1) return false;
      if (around !== (cls(ed, big) === 0)) {
        if (!wordForward(ed, 1, big, true) && n > 1) return false;
        if (!left(ed)) inclusive = false;
      } else if (!wordEnd(ed, 1, big, true, true)) return false;
    }
  }

  if (wantsBlanks && (cls(ed, big) !== 0 || (ed.cursor.col === 0 && !inclusive))) {
    // No blanks behind the last word: take those in front of the first, but never the indent.
    const end = ed.cursor;
    ed.cursor = start;
    if (left(ed)) {
      backInLine(ed, big);
      if (cls(ed, big) === 0 && ed.cursor.col > 0) {
        if (selecting) ed.anchor = ed.cursor;
        else thing.start = ed.cursor;
      }
    }
    ed.cursor = end;
  }
  if (selecting) {
    if (ed.mode === "visual-line") ed.mode = "visual";
  } else thing.inclusive = inclusive;
  return true;
}

// ---------------------------------------------------------------- sentences

/** A sentence on or back, where there is one. */
function toSentence(ed: Ed, forward: boolean): void {
  const pos = sentence(ed, ed.cursor, forward, 1);
  if (!pos) return;
  markJump(ed);
  ed.cursor = pos;
}

/** Back to the first of the blanks in front of a place. */
function firstBlank(ed: Ed, from: Pos): Pos {
  let pos = from;
  for (;;) {
    const step = decl(ed, pos);
    pos = step.pos;
    if (step.how === -1) return pos;
    if (!isBlank(at(ed, pos))) return incl(ed, pos).pos;
  }
}

/** On over `count` sentences and the blanks between them, in turn. */
function overSentences(ed: Ed, count: number, atStart: boolean): void {
  let inStart = atStart;
  for (let n = count; n > 0; n--) {
    toSentence(ed, true);
    if (inStart) ed.cursor = firstBlank(ed, ed.cursor);
    if (n === 1 || inStart) declCursor(ed);
    inStart = !inStart;
  }
}

function growSentences(ed: Ed, count: number, around: boolean, start: Pos, from = start): void {
  const anchor = ed.anchor as Pos;
  let n = around ? count * 2 : count;
  let pos = start;
  if (before(start, anchor)) {
    let atStart = true;
    pos = decl(ed, pos).pos;
    while (before(pos, ed.cursor)) {
      if (!isBlank(at(ed, pos))) {
        atStart = false;
        break;
      }
      pos = incl(ed, pos).pos;
    }
    if (!atStart) {
      toSentence(ed, false);
      if (samePos(ed.cursor, start)) atStart = true;
      else toSentence(ed, true);
    }
    for (; n > 0; n--) {
      if (atStart) ed.cursor = firstBlank(ed, ed.cursor);
      if (!atStart || (!around && !isBlank(at(ed, ed.cursor)))) toSentence(ed, false);
      atStart = !atStart;
    }
    return;
  }
  pos = incl(ed, from).pos;
  let atStart = true;
  if (!samePos(pos, ed.cursor)) {
    atStart = false;
    while (before(pos, ed.cursor)) {
      if (!isBlank(at(ed, pos))) {
        atStart = true;
        break;
      }
      pos = incl(ed, pos).pos;
    }
    if (atStart) toSentence(ed, false);
    else ed.cursor = start;
  }
  overSentences(ed, n, atStart);
}

/** is as */
export function sentenceObject(ed: Ed, thing: Thing, count: number, around: boolean): boolean {
  let start = ed.cursor;
  let pos = start;
  toSentence(ed, true);
  const selecting = isVisual(ed.mode);
  if (selecting && ed.anchor && !samePos(start, ed.anchor)) {
    growSentences(ed, count, around, start);
    return true;
  }
  while (isBlank(at(ed, pos))) pos = incl(ed, pos).pos;
  const blankFirst = samePos(pos, ed.cursor);
  if (blankFirst) start = firstBlank(ed, start);
  else {
    toSentence(ed, false);
    start = ed.cursor;
  }
  const n = around ? count * 2 : blankFirst ? count - 1 : count;
  if (n > 0) overSentences(ed, n, true);
  else declCursor(ed);
  if (around) {
    if (blankFirst) {
      ed.cursor = firstBlank(ed, ed.cursor);
      if (isBlank(at(ed, ed.cursor))) declCursor(ed);
    } else if (!isBlank(at(ed, ed.cursor))) start = firstBlank(ed, start);
  }
  if (selecting) {
    if (samePos(start, ed.cursor)) {
      growSentences(ed, count, around, start, pos);
      return true;
    }
    ed.anchor = start;
    ed.mode = "visual";
  } else {
    thing.inclusive = inclCursor(ed) === -1;
    thing.start = start;
    thing.linewise = false;
  }
  return true;
}

// ---------------------------------------------------------------- paragraphs

const white = (ed: Ed, line: number): boolean => isEmptyOrBlank(lineAt(ed, line));

function growParagraphs(ed: Ed, count: number, around: boolean): boolean {
  const step = ed.cursor.line < (ed.anchor as Pos).line ? -1 : 1;
  const stop = step < 0 ? 0 : lastLine(ed);
  let line = ed.cursor.line;
  let ok = true;
  for (let n = 0; n < count; n++) {
    if (line === stop) {
      ok = false;
      break;
    }
    let was: boolean | null = null;
    for (let t = 0; t < 2; t++) {
      line += step;
      const now = white(ed, line);
      if (was === now) {
        line -= step;
        break;
      }
      while (line !== stop) {
        if (now !== white(ed, line + step) || (!now && lineAt(ed, line + (step > 0 ? 1 : 0)) === "")) break;
        line += step;
      }
      if (!around || line === stop) break;
      was = now;
    }
  }
  ed.cursor = { line, col: 0 };
  return ok;
}

/** ip ap */
export function paragraphObject(ed: Ed, thing: Thing, count: number, around: boolean): boolean {
  const selecting = isVisual(ed.mode) && ed.anchor !== null;
  if (selecting && ed.anchor?.line !== ed.cursor.line) return growParagraphs(ed, count, around);
  const last = lastLine(ed);
  let start = ed.cursor.line;
  const blankFirst = white(ed, start);
  while (start > 0 && (blankFirst ? white(ed, start - 1) : !white(ed, start - 1) && lineAt(ed, start) !== "")) start -= 1;
  let end = start;
  while (end <= last && white(ed, end)) end += 1;
  end -= 1;
  for (let n = !around && blankFirst ? count - 1 : count; n > 0; n--) {
    if (end === last) return false;
    const blanks = !around && white(ed, end + 1);
    if (around || !blanks) {
      end += 1;
      while (end < last && !white(ed, end + 1)) end += 1;
    }
    if (n === 1 && blankFirst && around) break;
    if (around || blanks) while (end < last && white(ed, end + 1)) end += 1;
  }
  if (!blankFirst && !white(ed, end) && around) while (start > 0 && white(ed, start - 1)) start -= 1;
  if (selecting) {
    // V on the first line of the paragraph has selected that line already, and Vim goes on from there.
    if (ed.mode === "visual-line" && start === ed.cursor.line) return growParagraphs(ed, count, around);
    if (ed.anchor?.line !== start) ed.anchor = { line: start, col: 0 };
    ed.mode = "visual-line";
  } else {
    thing.start = { line: start, col: 0 };
    thing.linewise = true;
  }
  ed.cursor = { line: end, col: 0 };
  return true;
}
