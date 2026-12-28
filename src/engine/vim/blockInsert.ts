/** Typing for a whole block: I, A and c. The first line is typed on, the others get the same text at the Esc. */
import { cellsAt, indentLen, len, slice, spaces, width } from "./text";
import { pieceOf, type Piece, type Region } from "./block";
import { fixCursor, lastLine, lineAt, noteChange, putLine, setMark, type BlockInsert, type Ed, type Session } from "./state";
import { save, saveCursorLine } from "./undo";

const indentOf = (line: string): { indent: number; indentCells: number } => {
  const indent = indentLen(line);
  return { indent, indentCells: width(line.slice(0, indent)) };
};

/** Puts the cursor where the typing goes, and keeps what is needed to do it on the other lines. */
export function beginBlockInsert(ed: Ed, region: Region): BlockInsert {
  const { line } = region.start;
  if (region.op === "c") {
    const text = lineAt(ed, line);
    return { region, piece: { ...pieceOf(text, region, true), col: ed.cursor.col }, behind: len(text), ...indentOf(text), from: ed.cursor };
  }
  ed.cursor = { line, col: region.start.col };
  const text = lineAt(ed, line);
  let piece = pieceOf(text, region, true);
  const behind = len(text) - piece.col - (region.op === "A" ? piece.len : 0);
  if (region.op === "A") {
    ed.cursor = { line, col: Math.min(len(text), Math.max(ed.cursor.col, piece.col + piece.len)) };
    if (piece.short && !region.toEnd && piece.trail > 0) {
      saveCursorLine(ed);
      putLine(ed, line, slice(text, 0, ed.cursor.col) + spaces(piece.trail) + slice(text, ed.cursor.col));
      ed.cursor = { line, col: ed.cursor.col + piece.trail };
      piece = { ...piece, len: piece.len + piece.trail };
    }
  }
  return { region, piece, behind, ...indentOf(text), from: ed.cursor };
}

/** The Esc: finds out what was typed on the first line and gives it to the others. */
export function finishBlockInsert(ed: Ed, session: Session): void {
  const block = session.block as BlockInsert;
  const { ended } = session;
  if (!ended) return;
  if (block.region.op === "c") finishChange(ed, block);
  else finishInsert(ed, block, session.start, ended);
}

function finishChange(ed: Ed, block: BlockInsert): void {
  const { region } = block;
  const { start, end } = region;
  if (start.line === end.line) return;
  const first = lineAt(ed, start.line);
  // Deleting while typing can take the lines of the block away.
  const last = Math.min(end.line, lastLine(ed));
  let { col } = block.piece;
  let { behind } = block;
  if (col > block.indent) {
    const more = indentLen(first) - block.indent;
    behind += more;
    col += more;
  }
  const n = len(first) - behind;
  if (n <= 0) return;
  const text = slice(first, col, col + n);
  for (let l = start.line + 1; l <= last; l++) {
    const line = lineAt(ed, l);
    const p = pieceOf(line, region, true);
    if (!p.short) putLine(ed, l, slice(line, 0, p.col) + text + slice(line, p.col));
  }
  fixCursor(ed);
  noteChange(ed, start.line + 1, 0);
}

function finishInsert(ed: Ed, block: BlockInsert, insertStart: Ed["cursor"], ended: NonNullable<Session["ended"]>): void {
  const region = { ...block.region };
  const { origin, end } = ended;
  // Somewhere else by now: Vim does not know what to do either.
  if (origin.line !== end.line || origin.line !== region.start.line || ed.cursor.line !== region.start.line) return;
  let { piece, behind } = block;
  const { line } = region.start;
  if (origin.col < region.start.col) region.start = origin;
  const first = lineAt(ed, line);
  const post = indentOf(first);
  let grew = false;
  if (ended.start.col > block.indent && post.indent > block.indent) {
    piece = { ...piece, col: piece.col + post.indent - block.indent, startCell: piece.startCell + post.indentCells - block.indentCells };
    grew = true;
  }
  if (!region.toEnd && !grew) {
    const cell = cellsAt(first, origin.col).start;
    if (region.op === "I" && region.start.col !== origin.col) {
      region.start = origin;
      behind -= cell - region.startCell;
      region.startCell = cell;
    } else if (region.op === "A" && region.start.col >= origin.col) {
      region.start = origin;
      behind += piece.len - (cell - region.startCell);
      region.startCell = cell;
      region.op = "I";
    }
  }
  const next = pieceOf(first, region, true);
  if (grew && piece.col - post.indent > 0) {
    region.start = { line, col: region.start.col + post.indent - block.indent };
    region.startCell += post.indentCells - block.indentCells;
    region.endCell += post.indentCells - block.indentCells;
  }
  if (!region.toEnd || next.len < piece.len) {
    let size = next.len;
    if (region.op === "A") {
      behind += next.len - piece.len;
      if (next.trail > 0) size -= 1;
    }
    piece = { ...piece, col: next.col, len: size };
  }
  let at = piece.col;
  if (region.op === "A") {
    at += piece.len;
    if (region.toEnd && block.from.line === insertStart.line && block.from.col > insertStart.col) {
      const by = block.from.col - insertStart.col;
      at -= by;
      if (region.endCell > by) region.endCell -= by + 1;
    }
  }
  const size = len(first);
  const from = Math.max(0, Math.min(at, size));
  const n = size - from - behind;
  if (behind < 0 || n <= 0) return;
  const text = slice(first, from, from + n);
  save(ed, region.start.line + 1, region.end.line - region.start.line);
  for (let l = ed.cursor.line + 1; l <= Math.min(region.end.line, lastLine(ed)); l++) {
    const made = withText(lineAt(ed, l), region, text);
    if (!made) continue;
    putLine(ed, l, made.line);
    if (l === region.end.line) setMark(ed, "]", { line: l, col: made.behind });
  }
  noteChange(ed, ed.cursor.line + 1, 0);
  ed.cursor = { line: ed.cursor.line, col: region.start.col };
  fixCursor(ed);
  ed.wantOld = true;
}

/** One more line of the block with the typed text put in, and the column behind that. Null where the line is too short. */
function withText(line: string, region: Region, text: string): { line: string; behind: number } | null {
  const p: Piece = pieceOf(line, region, true);
  const before = region.op === "I";
  if (p.short && before) return null;
  let blanks: number;
  let at: number;
  let wide = 0;
  if (before) {
    wide = p.startCells;
    blanks = p.lead;
    at = p.col;
  } else {
    wide = p.endCells;
    if (!p.short) {
      blanks = p.trail > 0 ? wide - p.trail : 0;
      at = p.col + p.len - (blanks !== 0 ? 1 : 0);
    } else {
      blanks = region.toEnd ? 0 : region.endCell - p.endCell + 1;
      at = p.col + p.len;
    }
  }
  blanks = Math.max(0, blanks);
  let rest = slice(line, at);
  let after = "";
  if (blanks > 0 && !p.short && rest[0] === "\t") {
    after = spaces(wide - blanks);
    rest = rest.slice(1);
  }
  return { line: slice(line, 0, at) + spaces(blanks) + text + after + rest, behind: at + blanks + len(text) };
}
