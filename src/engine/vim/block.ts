/** What an operator works on, and the part of each line that a block covers. */
import { cells, cellsAt, chars, len, slice, spaces, width } from "./text";
import { lineAt, type Ed, type Slot } from "./state";
import type { Pos } from "./types";

export interface Region {
  start: Pos;
  end: Pos;
  /** How many lines. */
  lines: number;
  linewise: boolean;
  inclusive: boolean;
  block: boolean;
  /** The cells of a block, and whether it reaches the end of every line. */
  startCell: number;
  endCell: number;
  toEnd: boolean;
  visual: boolean;
  /** Start and end are the same place and nothing lies between. */
  empty: boolean;
  op: string;
  register: string | null;
  numbered: boolean;
  /** v, V or Ctrl-v was pressed after the operator. */
  forced: boolean;
}

/** The part of one line inside a block, with the cells of tabs and wide characters that it cuts. */
export interface Piece {
  col: number;
  len: number;
  /** Cells to fill with blanks before and after. */
  lead: number;
  trail: number;
  startCell: number;
  endCell: number;
  /** The line ends before the block does. */
  short: boolean;
  /** The block lies inside one character. */
  one: boolean;
  /** Blanks in front of the block, in cells and in characters. */
  blankCells: number;
  blanks: number;
  /** Cells of the character before the block and of the last one in it. */
  startCells: number;
  endCells: number;
}

/** Vim's block_prep. `cutting`: for a change, where a cut tab becomes the blanks that stay. */
export function pieceOf(line: string, region: Region, cutting: boolean): Piece {
  const c = chars(line);
  const { startCell: from, endCell: to, op } = region;
  const out: Piece = { col: 0, len: 0, lead: 0, trail: 0, startCell: 0, endCell: 0, short: false, one: false, blankCells: 0, blanks: 0, startCells: 0, endCells: 0 };
  let cell = 0;
  let at = 0;
  let size = 0;
  let prev = 0;
  while (cell < from && at < c.length) {
    size = cells(c[at], cell);
    cell += size;
    if (c[at] === " " || c[at] === "\t") {
      out.blankCells += size;
      out.blanks += 1;
    } else out.blankCells = out.blanks = 0;
    prev = at;
    at += 1;
  }
  out.startCell = cell;
  out.startCells = size;
  let start = at;
  if (cell < from) {
    out.endCell = cell;
    out.short = true;
    if (!cutting || op === "A") out.trail = to - from + 1;
    out.col = start;
    return out;
  }
  out.lead = cell - from;
  if (cutting && out.lead > 0) out.lead = out.startCells - out.lead;
  let end = start;
  out.endCell = cell;
  if (cell > to) {
    out.one = true;
    if (op === "I") out.trail = out.startCells - out.lead;
    else if (op === "A") {
      out.lead += to - from + 1;
      out.trail = out.startCells - out.lead;
    } else {
      out.lead = to - from + 1;
      if (cutting && op !== "<") {
        out.lead = out.startCells - (cell - from);
        out.trail = cell - to - 1;
      }
    }
  } else {
    let prevEnd = end;
    while (cell <= to && end < c.length) {
      prevEnd = end;
      size = cells(c[end], cell);
      cell += size;
      end += 1;
    }
    out.endCell = cell;
    if (cell <= to && (!cutting || op === "A" || op === "r")) {
      out.short = true;
      out.trail = op === "A" ? to - cell + (region.inclusive ? 1 : 0) : 0;
    } else if (cell > to) {
      out.trail = cell - to - 1;
      if (!cutting && out.trail > 0) {
        out.trail = size - out.trail;
        if (end !== start) end = prevEnd;
      }
    }
  }
  out.endCells = size;
  if (cutting && out.lead > 0) start = prev;
  out.len = end - start;
  out.col = start;
  return out;
}

/** Sets the cells and the corners of a block from its two ends. */
export function measureBlock(ed: Ed, region: Region, cellsWide: number | null): void {
  const a = cellsAt(lineAt(ed, region.start.line), region.start.col);
  let { start, end } = a;
  if (cellsWide === null) {
    const b = cellsAt(lineAt(ed, region.end.line), region.end.col);
    start = Math.min(start, b.start);
    end = Math.max(end, b.end);
  } else if (!region.toEnd) end = start + cellsWide - 1;
  if (region.toEnd) {
    end = 0;
    for (let l = region.start.line; l <= region.end.line; l++) end = Math.max(end, width(lineAt(ed, l)));
  }
  region.startCell = start;
  region.endCell = end;
}

/** The text of a region, as a register keeps it. */
export function textOf(ed: Ed, region: Region): { slot: Slot; lines: number } {
  const { start, end } = region;
  if (region.block) {
    const rows: string[] = [];
    for (let l = start.line; l <= end.line; l++) {
      const line = lineAt(ed, l);
      const p = pieceOf(line, region, false);
      rows.push(spaces(p.lead) + slice(line, p.col, p.col + p.len) + spaces(p.trail));
    }
    let wide = region.endCell - region.startCell;
    if (region.toEnd && wide > 0) wide -= 1;
    return { slot: { text: rows.join("\n"), kind: "block", width: wide }, lines: region.lines };
  }
  if (region.linewise) return { slot: { text: ed.lines.slice(start.line, end.line + 1).join("\n"), kind: "line" }, lines: region.lines };
  // From the first column to the first column of another line: that is whole lines.
  if (start.col === 0 && end.col === 0 && !region.inclusive && !region.visual && region.lines > 1) {
    return { slot: { text: ed.lines.slice(start.line, end.line).join("\n"), kind: "line" }, lines: region.lines - 1 };
  }
  const to = end.col + (region.inclusive ? 1 : 0);
  if (region.lines === 1) return { slot: { text: slice(lineAt(ed, start.line), start.col, to), kind: "char" }, lines: 1 };
  const middle = ed.lines.slice(start.line + 1, end.line);
  return { slot: { text: [slice(lineAt(ed, start.line), start.col), ...middle, slice(lineAt(ed, end.line), 0, to)].join("\n"), kind: "char" }, lines: region.lines };
}

export const lineLen = (ed: Ed, line: number): number => len(lineAt(ed, line));
