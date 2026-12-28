/** Putting a register into the text: p P gp gP ]p, :put, and p on a selection. */
import { cells, cellsAt, chars, colAtCell, indentLen, len, slice, spaces, width } from "./text";
import { save, saveCursorLine } from "./undo";
import {
  addLines, beep, changeLine, curChar, curLine, fixCursor, isEmptyText, lastLine, lineAt, mayGrow, noteChange, putLine, setMark, shiftMarks, toFirstText, type Ed, type Slot,
} from "./state";

export interface PutHow {
  after: boolean;
  count: number;
  /** gp: the cursor ends behind the text. */
  cursorBehind?: boolean;
  /** ]p: the lines get the indent of the line the cursor is on. */
  fixIndent?: boolean;
  /** :put, and p on selected lines: always whole lines. */
  asLines?: boolean;
  /** The cursor ends on the last line put (:put). */
  onLast?: boolean;
  /** Whole lines put in place of characters split their line. */
  splitLine?: boolean;
  /** Whole lines put in place of a block go below it. */
  belowBlock?: number;
  /** p on a selection: a single piece goes on every one of these lines. */
  downTo?: number;
}

export function put(ed: Ed, from: Slot | null, name: string, how: PutHow): boolean {
  // The black hole holds nothing, but asked for lines it gives an empty one.
  const slot: Slot | null = name === "_" ? { text: "", kind: "char" } : from;
  setMark(ed, "[", ed.cursor);
  setMark(ed, "]", ed.cursor);
  if (!slot) {
    // Vim has begun an undo step by now: the next u only takes back this nothing.
    save(ed, ed.cursor.line + 1, 0);
    return beep(ed, `E353: Nothing in register ${name}`);
  }
  const { count } = how;
  let { after } = how;
  mayGrow(ed, count * slot.text.length);
  let kind = slot.kind;
  const parts = slot.text.split("\n");
  save(ed, ed.cursor.line + 1, 0);
  let split = 0;
  if (kind === "line") {
    if (how.splitLine) {
      saveCursorLine(ed);
      const line = curLine(ed);
      const at = ed.cursor.col + (after && curChar(ed) !== "" ? 1 : 0);
      addLines(ed, ed.cursor.line + 1, [slice(line, at)]);
      putLine(ed, ed.cursor.line, slice(line, 0, at));
      split = 1;
      after = true;
    }
    if (how.belowBlock !== undefined) {
      ed.cursor = { line: how.belowBlock, col: ed.cursor.col };
      after = true;
    }
    setMark(ed, "[", ed.cursor);
    setMark(ed, "]", ed.cursor);
  }
  if (how.asLines) kind = "line";

  if (kind === "block") putBlock(ed, parts, slot.width ?? Math.max(...parts.map(width)) - 1, { ...how, after });
  else if (kind === "char" && parts.length === 1) putPiece(ed, parts[0], { ...how, after });
  else putLines(ed, parts, kind === "line", { ...how, after }, split);
  ed.wantOld = true;
  return true;
}

function putBlock(ed: Ed, parts: readonly string[], wide: number, how: PutHow): void {
  const first = ed.cursor.line;
  save(ed, first, Math.min(parts.length + 1, ed.lines.length - first));
  const line = curLine(ed);
  let cell: number;
  let col = ed.cursor.col;
  if (how.after && curChar(ed) !== "") {
    cell = cellsAt(line, col).end + 1;
    col += 1;
  } else cell = cellsAt(line, col).start;

  let made = 0;
  let endCol = 0;
  parts.forEach((part, i) => {
    const at = first + i;
    if (at > lastLine(ed)) {
      addLines(ed, at, [""]);
      made += 1;
    }
    const old = lineAt(ed, at);
    const c = chars(old);
    let seen = 0;
    let to = 0;
    let last = 0;
    while (seen < cell && to < c.length) {
      last = cells(c[to], seen);
      seen += last;
      to += 1;
    }
    const short = seen < cell || (seen === cell && to >= c.length);
    let lead = 0;
    let trail = 0;
    let gone = 0;
    if (seen < cell) lead = cell - seen;
    else if (seen > cell) {
      trail = seen - cell;
      lead = last - trail;
      to -= 1;
      if (c[to] === "\t") gone = 1;
      else trail = 0;
    }
    const pad = Math.max(0, wide + 1 - partWidth(part));
    let text = "";
    for (let j = 0; j < how.count; j++) text += part + (j < how.count - 1 || !short ? spaces(pad) : "");
    putLine(ed, at, slice(old, 0, to) + spaces(lead) + text + spaces(trail) + slice(old, to + gone));
    if (i === 0) col += lead;
    endCol = to + lead + len(text) + trail - 1;
  });
  noteChange(ed, first, 0);
  setMark(ed, "[", { line: first, col });
  const end = { line: first + parts.length - 1, col: Math.max(0, endCol) };
  setMark(ed, "]", end);
  if (how.cursorBehind) ed.cursor = { line: end.line, col: Math.min(end.col + 1, len(lineAt(ed, end.line))) };
  else ed.cursor = { line: first, col };
  sayLines(ed, made);
}

/** Cells of a piece of a block, each character counted as if it stood at the start of a line. */
function partWidth(part: string): number {
  let n = 0;
  for (const ch of part) n += cells(ch, 0);
  return n;
}

function putPiece(ed: Ed, piece: string, how: PutHow): void {
  saveCursorLine(ed);
  const { line } = ed.cursor;
  let col = ed.cursor.col;
  const text = piece.repeat(how.count);
  const size = len(text);
  if (how.after && curChar(ed) !== "" && size > 0) col += 1;
  setMark(ed, "[", { line, col });
  const cell = how.downTo !== undefined && how.downTo > line ? cellsAt(curLine(ed), col).end : 0;
  for (let at = line; at <= Math.max(line, how.downTo ?? line); at++) {
    const old = lineAt(ed, at);
    const from = at === line ? col : colAtCell(old, cell);
    if (at > line && cell > width(old)) continue;
    if (size > 0) changeLine(ed, at, slice(old, 0, from) + text + slice(old, from), from);
  }
  const lastCol = size > 0 ? col + size - 1 : col;
  setMark(ed, "]", { line, col: lastCol });
  // An empty text leaves the cursor where it is.
  if (size > 0) ed.cursor = { line, col: how.cursorBehind || ed.aside ? lastCol + 1 : lastCol };
}

function putLines(ed: Ed, parts: readonly string[], whole: boolean, how: PutHow, split: number): void {
  const n = parts.length;
  const start = ed.cursor;
  let { line } = start;
  const wasEmpty = isEmptyText(ed);
  if (whole) save(ed, how.after ? line + (wasEmpty ? 0 : 1) : line, wasEmpty ? 1 : 0);
  else saveCursorLine(ed);
  let made = split;
  let endCol = len(parts[n - 1]) - 1;

  if (!whole) {
    // Characters over many lines: the line breaks in two, and the pieces go between.
    let { col } = start;
    if (how.after && curChar(ed) !== "") col += 1;
    const from = { line, col };
    const fix = how.fixIndent ? indentFixer(indentOf(curLine(ed))) : null;
    // Each further copy goes between the first line and the copy before.
    for (let k = 0; k < how.count; k++) {
      const old = lineAt(ed, line);
      const added = [...parts.slice(1, -1), parts[n - 1] + slice(old, col)];
      const fixed = fix ? added.map(fix) : added;
      putLine(ed, line, slice(old, 0, col) + parts[0]);
      addLines(ed, line + 1, fixed);
      made += n - 1;
      if (k === how.count - 1) endCol += len(fixed[n - 2]) - len(added[n - 2]);
    }
    setMark(ed, "[", from);
    shiftMarks(ed, line + 1, Infinity, made, 0);
    noteChange(ed, line, col);
    const end = { line: line + made, col: Math.max(0, endCol) };
    setMark(ed, "]", end);
    ed.cursor = how.cursorBehind ? { line: line + made, col: endCol + 1 } : from;
    sayLines(ed, made);
    return;
  }

  if (how.after) line += 1;
  const at = line;
  let lines = parts;
  if (how.fixIndent) {
    const fix = indentFixer(indentOf(curLine(ed)));
    lines = Array.from({ length: how.count }, () => parts.map(fix)).flat();
    endCol = len(lines[lines.length - 1]) - 1;
  } else if (how.count > 1) lines = Array.from({ length: how.count }, () => parts).flat();
  addLines(ed, at, lines);
  made += lines.length;
  shiftMarks(ed, at, Infinity, made, 0);
  noteChange(ed, at, 0);
  setMark(ed, "[", { line: at, col: 0 });
  setMark(ed, "]", { line: at + lines.length - 1, col: Math.max(0, endCol) });
  if (how.onLast) toFirstText(ed, at + lines.length - 1);
  else if (how.cursorBehind) ed.cursor = { line: Math.min(at + lines.length, lastLine(ed)), col: 0 };
  else toFirstText(ed, at);
  fixCursor(ed);
  sayLines(ed, made);
}

const indentOf = (line: string): number => width(line.slice(0, indentLen(line)));

/** Moves all lines it is given by as much as the first one needs to stand at `goal`. */
function indentFixer(goal: number): (line: string) => string {
  let by: number | null = null;
  return (line) => {
    if (line === "") return "";
    by ??= goal - indentOf(line);
    return spaces(indentOf(line) + by) + line.slice(indentLen(line));
  };
}

export function sayLines(ed: Ed, more: number): void {
  if (ed.noLines) ed.message = "--No lines in buffer--";
  else if (Math.abs(more) > 2) ed.message = more > 0 ? `${more} more lines` : `${-more} fewer lines`;
}

