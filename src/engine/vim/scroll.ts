/** The window: what Ctrl-d and its like show, and going back through jumps and changes. */
import { len } from "./text";
import { beep, curLine, fixCursor, lastLine, markJump, toCell, toFirstText, wanted, type Ed } from "./state";
import type { Pos } from "./types";

const bottom = (ed: Ed): number => ed.top + ed.options.height - 1;

/** Puts a line in the middle, with `above` lines over it. `atEnd`: also when lines past the end of the text have to be shown. */
function center(ed: Ed, line: number, atEnd: boolean, above = Math.floor((ed.options.height - 1) / 2)): void {
  const { height } = ed.options;
  const below = lastLine(ed) - line;
  ed.top = Math.max(0, line - (atEnd ? above : Math.max(above, height - 1 - below)));
}

/** Scrolls when the cursor is out of the window: a little when it is near, else it comes to the middle. */
export function showCursor(ed: Ed): void {
  const { height } = ed.options;
  const { line } = ed.cursor;
  if (line < ed.top) {
    if (ed.top - line >= Math.max(2, Math.floor(height / 2) - 1)) center(ed, line, false);
    else ed.top = line;
  } else if (line > bottom(ed)) {
    const by = line - bottom(ed);
    // Also when no more than a window of text is left below.
    if (by <= Math.floor((height + 1) / 2) || lastLine(ed) - bottom(ed) <= height) ed.top += by;
    else if (by <= height + 1) center(ed, line, false, Math.floor(height / 2));
    else center(ed, line, false);
  }
}

/** zz zt zb and z<CR> z. z- */
export function placeLine(ed: Ed, name: string, count: number | null): void {
  if (count !== null && count - 1 !== ed.cursor.line) {
    markJump(ed);
    ed.cursor = { line: Math.max(0, Math.min(lastLine(ed), count - 1)), col: ed.cursor.col };
    fixCursor(ed);
  }
  if (name === "z<CR>" || name === "z." || name === "z-") toFirstText(ed);
  const { line } = ed.cursor;
  if (name === "zt" || name === "z<CR>") ed.top = line;
  else if (name === "zb" || name === "z-") ed.top = Math.max(0, line - ed.options.height + 1);
  else center(ed, line, true);
}

/** Ctrl-e and Ctrl-y: the text moves and the cursor stays, as long as it is seen. */
export function scrollLines(ed: Ed, by: number): void {
  ed.top = Math.max(0, Math.min(lastLine(ed), ed.top + by));
  const line = Math.max(ed.top, Math.min(bottom(ed), ed.cursor.line));
  if (line !== ed.cursor.line) toCell(ed, line, wanted(ed));
}

/** Ctrl-d and Ctrl-u. A count sets how many lines they go from now on. */
export function halfPage(ed: Ed, down: boolean, count: number | null): boolean {
  const { height } = ed.options;
  if (count !== null) ed.halfPage = Math.min(height, count);
  const by = Math.min(height, ed.halfPage);
  const from = ed.cursor.line;
  const goal = Math.max(0, Math.min(lastLine(ed), from + (down ? by : -by)));
  const last = Math.max(0, lastLine(ed) - height + 1);
  const top = down ? Math.max(ed.top, Math.min(last, ed.top + by)) : Math.max(0, ed.top - by);
  if (goal === from && top === ed.top) {
    // Only after a $ that could not go down as far as its count is the cursor not in the wanted column.
    const { col } = ed.cursor;
    toCell(ed, from, wanted(ed));
    if (ed.cursor.col === col) return beep(ed);
  }
  ed.top = top;
  toFirstText(ed, goal);
  return true;
}

/** Ctrl-f and Ctrl-b: a window full, less two lines that are seen again, as far as there are any. */
export function fullPage(ed: Ed, down: boolean, count: number): boolean {
  const { height } = ed.options;
  const last = lastLine(ed);
  const seen = down ? (bottom(ed) >= last ? 0 : 2) : Math.min(2, last - ed.top);
  const step = Math.max(1, height - seen);
  const top = Math.max(0, Math.min(last, ed.top + (down ? 1 : -1) * step * count));
  if (top === ed.top) return beep(ed);
  ed.top = top;
  toFirstText(ed, down ? top : Math.min(last, bottom(ed)));
  return true;
}

// ---------------------------------------------------------------- jumps and changes

function goTo(ed: Ed, pos: Pos): boolean {
  if (pos.line > lastLine(ed)) {
    ed.wantOld = true;
    return beep(ed, "E19: Mark has invalid line number");
  }
  ed.cursor = pos;
  const size = len(curLine(ed));
  ed.cursor = { line: pos.line, col: Math.max(0, Math.min(pos.col, size - 1)) };
  ed.wantOld = true;
  return true;
}

/** Of jumps on the same line only the newest is kept. */
function tidyJumps(ed: Ed): void {
  const atEnd = ed.jumpAt >= ed.jumps.length;
  const kept: Pos[] = [];
  let at = ed.jumpAt;
  ed.jumps.forEach((jump, i) => {
    if (i === ed.jumpAt) at = kept.length;
    if (!ed.jumps.some((other, k) => k > i && other.line === jump.line)) kept.push(jump);
  });
  ed.jumps = kept;
  ed.jumpAt = atEnd ? kept.length : at;
}

/** Ctrl-o (by < 0) and Ctrl-i. */
export function jump(ed: Ed, by: number): boolean {
  tidyJumps(ed);
  if (ed.jumps.length === 0 || ed.jumpAt + by < 0 || ed.jumpAt + by >= ed.jumps.length) return beep(ed);
  if (ed.jumpAt === ed.jumps.length) {
    markJump(ed);
    ed.jumpAt = ed.jumps.length - 1;
    if (ed.jumpAt + by < 0) return beep(ed);
  }
  ed.jumpAt += by;
  return goTo(ed, ed.jumps[ed.jumpAt]);
}

/** g; (by < 0) and g, */
export function changePlace(ed: Ed, by: number): boolean {
  const last = ed.changes.length - 1;
  if (last < 0) return beep(ed, "E664: Changelist is empty");
  const to = Math.max(0, Math.min(last, ed.changeAt + by));
  if ((ed.changeAt + by < 0 && ed.changeAt === 0) || (ed.changeAt + by > last && ed.changeAt === last)) {
    return beep(ed, by < 0 ? "E662: At start of changelist" : "E663: At end of changelist");
  }
  ed.changeAt = to;
  return goTo(ed, ed.changes[to]);
}
