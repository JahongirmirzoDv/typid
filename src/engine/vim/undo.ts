/**
 * Undo, redo and U. Like Vim, a step keeps the lines that a change touched and where
 * the cursor was, because the place the cursor goes back to follows from them.
 */
import { len } from "./text";
import { END, beep, curLine, isEmptyText, markJump, noteChange, putLine, setMark, shiftMarks, swapLines, toFirstText, type Ed, type Saved } from "./state";

const NAMED = /^[a-z]$/;

const namedMarks = (ed: Ed) => Object.fromEntries(Object.entries(ed.marks).filter(([name]) => NAMED.test(name)));

/** The newest entry gets its final size before another one follows it. */
function settle(ed: Ed, saved: Saved | null): Saved | null {
  if (!saved || saved.now >= 0) return saved;
  return { ...saved, now: ed.lines.length - saved.top - saved.below };
}

/** Keeps `n` lines from line `top` on, just before they are changed. */
export function save(ed: Ed, top: number, n: number): void {
  if (n === 1) saveForU(ed, top);
  saveOnly(ed, top, n);
}

/** The same without a thought for U, as :s and deleted lines do it. */
export function saveOnly(ed: Ed, top: number, n: number): void {
  const { undo } = ed;
  const below = ed.lines.length - top - n;
  if (undo.closed || !undo.done) {
    const step = { saved: { top, below, lines: ed.lines.slice(top, top + n), now: -1, next: null }, cursor: ed.cursor, marks: namedMarks(ed), selected: ed.selected, noLines: ed.noLines, next: undo.done };
    ed.undo = { ...undo, done: step, undone: null, closed: false };
    ed.freshChange = true;
    return;
  }
  const step = undo.done;
  if (n === 1 && reuse(ed, top, below)) return;
  const saved: Saved = { top, below, lines: ed.lines.slice(top, top + n), now: -1, next: settle(ed, step.saved) };
  ed.undo = { ...undo, done: { ...step, saved } };
}

/** A line kept a moment ago need not be kept again, as long as no lines came or went since. */
function reuse(ed: Ed, top: number, below: number): boolean {
  const step = ed.undo.done;
  if (!step) return false;
  const passed: Saved[] = [];
  let entry = step.saved;
  for (let i = 0; i < 10 && entry; i++, entry = entry.next) {
    const now = entry.now >= 0 ? entry.now : ed.lines.length - entry.top - entry.below;
    if (now !== entry.lines.length) return false;
    if (entry.lines.length > 1 && top >= entry.top && top + 1 <= entry.top + entry.lines.length) return false;
    if (entry.lines.length === 1 && entry.top === top) {
      let rest = entry.next;
      for (const p of passed.reverse()) rest = { ...(settle(ed, p) as Saved), next: rest };
      ed.undo = { ...ed.undo, done: { ...step, saved: { ...entry, below, now: -1, next: rest } } };
      return true;
    }
    passed.push(entry);
  }
  return false;
}

export const saveCursorLine = (ed: Ed): void => save(ed, ed.cursor.line, 1);

/** Ends the current step: what changes next is undone on its own. */
export function closeStep(ed: Ed): void {
  if (ed.undo.closed) return;
  const step = ed.undo.done;
  ed.undo = { ...ed.undo, closed: true, done: step && { ...step, saved: settle(ed, step.saved) } };
}

function saveForU(ed: Ed, at: number): void {
  if (ed.undo.line?.at === at) return;
  ed.undo = { ...ed.undo, line: { at, text: ed.lines[at], col: ed.cursor.line === at ? ed.cursor.col : 0 } };
}

/** U is not possible any more after lines came or went. */
export function forgetU(ed: Ed): void {
  if (ed.undo.line) ed.undo = { ...ed.undo, line: null };
}

/** U: the last changed line as it was before. Again: back. */
export function undoLine(ed: Ed): boolean {
  const { line } = ed.undo;
  if (!line || line.at >= ed.lines.length) return beep(ed);
  save(ed, line.at, 1);
  const old = ed.lines[line.at];
  putLine(ed, line.at, line.text);
  noteChange(ed, line.at, 0);
  ed.undo = { ...ed.undo, line: { at: line.at, text: old, col: ed.cursor.line === line.at ? ed.cursor.col : line.col } };
  ed.cursor = { line: line.at, col: line.col };
  ed.wantOld = true;
  return true;
}

/** u and Ctrl-r. True when at least one step was there. */
export function undoSteps(ed: Ed, times: number, back: boolean): boolean {
  closeStep(ed);
  for (let i = 0; i < times; i++) {
    const step = back ? ed.undo.done : ed.undo.undone;
    if (!step) {
      const message = back ? "Already at oldest change" : "Already at newest change";
      // Like Vim, a count that is too big does what it can.
      if (i === 0) return beep(ed, message);
      ed.message = message;
      break;
    }
    markJump(ed);
    swapStep(ed, back);
  }
  return true;
}

function swapStep(ed: Ed, back: boolean): void {
  const step = (back ? ed.undo.done : ed.undo.undone) as NonNullable<Ed["undo"]["done"]>;
  const marksNow = namedMarks(ed);
  const selectedNow = ed.selected;
  const emptyNow = ed.noLines;
  const countBefore = ed.lines.length;
  let line = END;
  // The marks '[ and '], counted from 1 as Vim does it, with the odd way it moves them.
  let first = countBefore;
  let last = 0;
  let turned: Saved | null = null;
  let changed = 0;

  for (let entry = step.saved; entry; entry = entry.next) {
    const { top, below } = entry;
    const oldSize = ed.lines.length - top - below;
    const newSize = entry.lines.length;
    if (top < line) {
      // The cursor goes back to where it was, when that is in this place, else to the first line that differs.
      if (step.cursor.line + 1 >= top && step.cursor.line <= top + newSize) line = step.cursor.line;
      else {
        let i = 0;
        while (i < newSize && i < oldSize && ed.lines[top + i] === entry.lines[i]) i += 1;
        if (i === newSize && line === END && entry.next === null) line = top;
        else if (i < newSize) line = top + i;
      }
    }
    const old = ed.lines.slice(top, top + oldSize);
    swapLines(ed, top, oldSize, entry.lines);
    if (oldSize !== newSize) {
      const more = newSize - oldSize;
      shiftMarks(ed, top, top + oldSize - 1, null, more);
      if (first > top + oldSize) first += more;
      if (last > top + oldSize) last += more;
    }
    if (oldSize > 0 || newSize > 0) noteChange(ed, top, 0);
    first = Math.min(first, top + 1);
    last = Math.max(last, newSize === 0 ? top + 1 : top + newSize);
    changed += newSize;
    turned = { top, below, lines: old, now: newSize, next: turned };
  }

  if (step.noLines && isEmptyText(ed)) ed.noLines = true;

  line = Math.min(line, ed.lines.length - 1);
  // An "o" leaves its line, so the cursor belongs on the one above, where it was.
  const row = step.cursor.line + 1 === line && line > 0 ? line - 1 : line;
  if (step.cursor.line === row) ed.cursor = { line: row, col: step.cursor.col };
  else toFirstText(ed, row);
  // Within Ctrl-o the cursor may be behind the last character.
  ed.cursor = { line: ed.cursor.line, col: Math.max(0, Math.min(ed.cursor.col, len(curLine(ed)) - (ed.aside ? 0 : 1))) };

  const marks: Record<string, typeof step.cursor> = {};
  for (const [name, pos] of Object.entries(ed.marks)) marks[name] = pos;
  for (const [name, pos] of Object.entries(step.marks)) marks[name] = pos;
  ed.marks = marks;
  if (step.saved) {
    const inText = (n: number) => Math.max(0, Math.min(n, ed.lines.length) - 1);
    setMark(ed, "[", { line: inText(first), col: 0 });
    setMark(ed, "]", { line: inText(last), col: 0 });
  }
  if (step.selected) ed.selected = step.selected;
  const other = { ...step, saved: turned, marks: { ...step.marks, ...marksNow }, selected: step.selected ? selectedNow : null, noLines: emptyNow };
  ed.undo = back
    ? { ...ed.undo, done: step.next, undone: { ...other, next: ed.undo.undone } }
    : { ...ed.undo, done: { ...other, next: ed.undo.done }, undone: step.next };
  sayUndone(ed, countBefore, changed);
}

function sayUndone(ed: Ed, before: number, changed: number): void {
  const more = ed.lines.length - before;
  const n = Math.abs(more) || changed;
  const what = more > 0 ? (n === 1 ? "more line" : "more lines") : more < 0 ? (n === 1 ? "line less" : "fewer lines") : n === 1 ? "change" : "changes";
  ed.message = `${n} ${what}`;
}
