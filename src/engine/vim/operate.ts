/** An operator meets what it works on: Vim's rules for whole lines, line ends and selections. */
import { cellsAt, samePos, before } from "./text";
import { measureBlock, type Region } from "./block";
import { beginBlockInsert } from "./blockInsert";
import type { Command } from "./command";
import { count, countAll, join, recase, remove, replaceAll, shift, yank } from "./edits";
import { openLine, startInsert } from "./insert";
import { argChar, charOf, type Span } from "./motions";
import { put, type PutHow } from "./put";
import { readRegister } from "./registers";
import {
  END, beep, curChar, curLine, dropLines, fixCursor, isVisual, lastLine, lineAt, remember, shiftMarks, startsBlank, toCell, wanted, type Dot, type Ed, type Shape, type Slot, type VisualMode,
} from "./state";
import type { VimKey } from "./types";
import { saveCursorLine } from "./undo";

/** Operators that take whole lines anyway. */
const ON_LINES = new Set([">", "<", "J", "gJ", ":"]);

/** A command's name and argument as the keys that give it. */
export function keysOfName(name: string, arg: string | null): VimKey[] {
  const keys: VimKey[] = /^<.+>$/.test(name) ? [name] : name.length > 1 && name[1] === "<" && name.length > 2 ? [name[0], name.slice(1)] : [...name];
  if (arg === null) return keys;
  if (name === "/" || name === "?") return [...keys, ...arg, "<CR>"];
  return arg.startsWith("<C-v>") && arg.length > 5 ? [...keys, "<C-v>", arg.slice(5)] : [...keys, arg];
}

const dotOf = (cmd: Command, keys: VimKey[], shape: Shape | null = null): Dot => ({ register: cmd.register, count: shape ? 0 : (cmd.count ?? 0), keys, shape });
export const dotFor = (cmd: Command): Dot => dotOf(cmd, keysOfName(cmd.name, cmd.arg));

/** The region between the operator and where its move went. */
function regionOfMove(ed: Ed, op: string, cmd: Command, span: Span): Region {
  let { linewise, inclusive } = span;
  if (cmd.force === "V") linewise = true;
  else if (cmd.force === "v") {
    if (!linewise && ed.cursor.col > 0 && curChar(ed) === "") {
      ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
      inclusive = true;
    }
    inclusive = linewise ? false : !inclusive;
    linewise = false;
  }
  const [start, end] = before(span.start, ed.cursor) ? [span.start, ed.cursor] : [ed.cursor, span.start];
  const region: Region = {
    start, end, lines: end.line - start.line + 1, linewise, inclusive, block: false, startCell: 0, endCell: 0, toEnd: false, visual: false, empty: false, op,
    register: cmd.register, numbered: span.numbered, forced: cmd.force !== "",
  };
  if (cmd.force === "<C-v>") {
    ed.selected = { mode: "visual-block", start: span.start, end: ed.cursor, want: wanted(ed) };
    region.inclusive = inclusive || linewise;
    region.linewise = false;
    region.toEnd = wanted(ed) === END;
    region.block = true;
    cornersOfBlock(ed, region, null);
  }
  ed.cursor = region.start;
  return region;
}

function cornersOfBlock(ed: Ed, region: Region, wide: number | null): void {
  measureBlock(ed, region, wide);
  const { mode } = ed;
  // In Visual mode a corner may stand behind the end of its line.
  ed.mode = "visual-block";
  toCell(ed, region.end.line, region.endCell);
  region.end = ed.cursor;
  toCell(ed, region.start.line, region.startCell);
  region.start = ed.cursor;
  ed.mode = mode;
}

/** The region of the selection, or of one of the same size for the dot. Visual mode ends here. */
export function regionOfSelection(ed: Ed, op: string, cmd: Command): Region {
  const seen = ed.mode as VisualMode;
  const { again } = ed.run;
  // Capitals take whole lines, or in a block all up to the line ends.
  const lines = cmd.name === "S" || cmd.name === "R" || ("XDCYIA".includes(cmd.name) && seen !== "visual-block");
  const mode = lines ? "visual-line" : seen;
  ed.mode = mode;
  if (!lines && (cmd.name === "C" || cmd.name === "D")) {
    ed.want = END;
    ed.wantOld = false;
  }
  let anchor = ed.anchor ?? ed.cursor;
  if (again) {
    anchor = ed.cursor;
    const line = Math.min(lastLine(ed), anchor.line + again.lines - 1);
    if (again.cells === END || mode === "visual") {
      const cell = cellsAt(curLine(ed), anchor.col);
      const here = curChar(ed) === "\t" ? cell.end : cell.start;
      ed.want = mode !== "visual" ? END : again.lines <= 1 ? here + again.cells - 1 : again.cells;
      ed.wantOld = false;
      // Behind the second cell Vim's sum gets too large, and it starts over at the first column.
      if (mode === "visual" && again.lines <= 1 && again.cells === END && here > 1) ed.cursor = { line, col: 0 };
      else toCell(ed, line, ed.want);
    } else {
      ed.want = 0;
      ed.wantOld = false;
      ed.cursor = { line, col: anchor.col };
    }
  } else {
    // gv brings the selection back as it was before a capital took whole lines.
    ed.selected = { mode: seen, start: anchor, end: ed.cursor, want: wanted(ed) };
    if (mode === "visual-line") anchor = { line: anchor.line, col: 0 };
  }
  const toEnd = wanted(ed) === END;
  const [start, end] = before(anchor, ed.cursor) ? [anchor, ed.cursor] : [ed.cursor, anchor];
  const block = mode === "visual-block";
  const region: Region = {
    start, end, lines: end.line - start.line + 1, linewise: mode === "visual-line", inclusive: true, block, startCell: 0, endCell: 0, toEnd, visual: true, empty: false, op,
    register: cmd.register, numbered: false, forced: false,
  };
  if (block) cornersOfBlock(ed, region, again ? again.cells : null);
  let used = ed.cells ?? { start: 0, end: 0 };
  if (block) used = { start: region.startCell, end: region.endCell };
  if (!again) {
    let cells = END;
    if (!toEnd) {
      if (!block) used = { ...used, end: cellsAt(lineAt(ed, end.line), end.col).end };
      if (!block && region.lines <= 1) used.start = cellsAt(lineAt(ed, start.line), start.col).start;
      cells = block || region.lines <= 1 ? used.end - used.start + 1 : used.end;
    }
    ed.shape = { mode, lines: region.lines, cells, count: cmd.count ?? 0 };
  }
  ed.cells = used;
  region.startCell = used.start;
  region.endCell = used.end;
  if (mode === "visual" && charOf(ed, region.end) === "") {
    region.inclusive = false;
    // The end of the line was selected too, so the line break goes along.
    if (!ON_LINES.has(op) && region.end.line < lastLine(ed)) {
      region.end = { line: region.end.line + 1, col: 0 };
      region.lines += 1;
    }
  }
  ed.cursor = region.start;
  ed.mode = "normal";
  ed.anchor = null;
  return region;
}

/** Does an operator over a move, an object or the selection. */
export function operate(ed: Ed, op: string, cmd: Command, span: Span | null): boolean {
  const selecting = isVisual(ed.mode);
  const { again } = ed.run;
  const amount = again ? again.count || 1 : (cmd.count ?? 1);
  const opKeys = keysOfName(op, null);
  const want = selecting && amount > 1 ? wanted(ed) : null;
  const region = selecting ? regionOfSelection(ed, op, cmd) : regionOfMove(ed, op, cmd, span as Span);
  if (op !== "y") {
    if (!selecting || cmd.name === "gn" || cmd.name === "gN") {
      const move = cmd.name === "line" ? opKeys : keysOfName(cmd.name, cmd.arg);
      remember(ed, dotOf(cmd, [...opKeys, ...(cmd.force ? [cmd.force] : []), ...move]));
    } else remember(ed, dotOf(cmd, op === "r" ? keysOfName("r", cmd.arg) : opKeys, again ?? ed.shape));
  }
  ed.wantOld = true;
  region.empty = !region.linewise && (!region.inclusive || (op === "y" && charOf(ed, region.end) === "")) && samePos(region.start, region.end);

  // A move that ends in the first column stops at the end of the line before, or takes whole lines.
  if (!region.linewise && !region.inclusive && !span?.keepEnd && region.end.col === 0 && !region.visual && !region.block && region.lines > 1) {
    region.lines -= 1;
    const line = region.end.line - 1;
    region.end = { line, col: region.end.col };
    if (startsBlank(curLine(ed), ed.cursor.col)) region.linewise = true;
    else {
      const size = [...lineAt(ed, line)].length;
      region.end = { line, col: Math.max(0, size - 1) };
      if (size > 0) region.inclusive = true;
    }
  }

  switch (op) {
    case ">":
    case "<":
      shift(ed, region, selecting ? amount : 1, true);
      return true;
    case "J":
    case "gJ": {
      const n = Math.max(2, region.lines);
      return ed.cursor.line + n - 1 > lastLine(ed) ? beep(ed) : join(ed, n, op === "J");
    }
    case "d":
      return remove(ed, region);
    case "y": {
      const done = yank(ed, region);
      fixCursor(ed);
      return done;
    }
    case "gu":
    case "gU":
    case "g~":
      recase(ed, region, op);
      fixCursor(ed);
      return true;
    case "r":
      replaceAll(ed, region, argChar(cmd.arg ?? ""));
      return true;
    case "c":
      return change(ed, region);
    case "I":
    case "A":
      insertAt(ed, region, amount, want);
      return true;
    case "<C-a>":
    case "<C-x>":
    case "g<C-a>":
    case "g<C-x>":
      countAll(ed, region, op.endsWith("a>") ? amount : -amount, op[0] === "g");
      fixCursor(ed);
      return true;
    default:
      return beep(ed);
  }
}

function change(ed: Ed, region: Region): boolean {
  const from = region.linewise ? 0 : region.start.col;
  if (ed.noLines) saveCursorLine(ed);
  else if (!remove(ed, region)) return false;
  // The delete may have made whole lines of it.
  if ((region.linewise ? 0 : from) > ed.cursor.col && curLine(ed) !== "") ed.cursor = { line: ed.cursor.line, col: ed.cursor.col + 1 };
  const block = region.block ? beginBlockInsert(ed, region) : null;
  startInsert(ed, "c", ed.dot as Dot, { indented: region.linewise && ed.options.autoindent && !ed.noLines, block });
  return true;
}

/** I and A on a selection. */
function insertAt(ed: Ed, region: Region, amount: number, want: number | null): void {
  let block = null;
  if (region.block) block = beginBlockInsert(ed, region);
  else if (region.op === "A") {
    ed.cursor = region.end;
    fixCursor(ed);
    if (curLine(ed) !== "" && region.startCell !== region.endCell) ed.cursor = { line: ed.cursor.line, col: ed.cursor.col + 1 };
  }
  startInsert(ed, "c", ed.dot as Dot, { count: amount, block, want });
}

// ---------------------------------------------------------------- p and P

export function putCommand(ed: Ed, cmd: Command): boolean {
  const name = cmd.name;
  const register = cmd.register ?? '"';
  const how: PutHow = { after: name === "p" || name === "gp" || name === "]p", count: cmd.count ?? 1, cursorBehind: name[0] === "g", fixIndent: "[]".includes(name[0]) };
  if (isVisual(ed.mode)) return putOver(ed, cmd, how);
  remember(ed, dotFor(cmd));
  return put(ed, readRegister(ed, register), register, how);
}

/** p on a selection: the text put takes its place. P leaves the registers as they are. */
function putOver(ed: Ed, cmd: Command, how: PutHow): boolean {
  const mode = ed.mode as VisualMode;
  const slot: Slot | null = readRegister(ed, cmd.register);
  const keep = cmd.name === "P";
  operate(ed, "d", { ...cmd, name: "d", register: keep ? "_" : null }, null);
  ed.run.failed = false;
  ed.message = "";
  const selected = ed.selected;
  const empty = ed.noLines;
  const start = ed.marks["["] ?? ed.cursor;
  if (mode === "visual-line") how.asLines = true;
  else if (mode === "visual") how.splitLine = true;
  if (mode === "visual-block" && how.after && selected) how.belowBlock = selected.end.line;
  how.after = mode === "visual-line" ? ed.cursor.line < start.line : ed.cursor.col < start.col;
  if (selected) how.downTo = Math.max(selected.start.line, selected.end.line);
  const done = put(ed, slot, cmd.register ?? '"', how);
  if (ed.selected && ed.marks["["] && ed.marks["]"]) ed.selected = { ...ed.selected, start: ed.marks["["], end: ed.marks["]"] };
  if (empty && lastLine(ed) > 0 && lineAt(ed, lastLine(ed)) === "") {
    const last = lastLine(ed);
    dropLines(ed, last, 1);
    shiftMarks(ed, last, last, null, -1);
    if (ed.cursor.line > lastLine(ed)) toCell(ed, lastLine(ed), END);
  }
  return done;
}

/** r with a line break: the characters go and the line breaks there, once. */
export function breakLine(ed: Ed, cmd: Command, cut: (n: number) => void): void {
  const n = cmd.count ?? 1;
  saveCursorLine(ed);
  cut(n);
  openLine(ed, true, true);
}

export const countUnder = (ed: Ed, cmd: Command): boolean => {
  remember(ed, dotFor(cmd));
  return count(ed, (cmd.name === "<C-a>" ? 1 : -1) * (cmd.count ?? 1));
};
