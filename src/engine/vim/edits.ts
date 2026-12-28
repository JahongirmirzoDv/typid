/** What the operators do to a region: delete, change case, indent, join, replace, count. */
import { cells, changeCase, chars, indentLen, isEmptyOrBlank, len, slice, spaces, width } from "./text";
import { textOf, lineLen, pieceOf, type Region } from "./block";
import { canWrite, storeDelete, storeYank } from "./registers";
import {
  addLines, beep, changeLine, curChar, curLine, deleteLines, dropLines, fixCursor, lastLine, lineAt, mayGrow, noteChange, putLine, setMark, shiftMarks, shiftMarksOnLine, startsBlank, toFirstText, type Ed,
} from "./state";
import { sayLines } from "./put";
import type { Pos } from "./types";
import { forgetU, save, saveCursorLine } from "./undo";
import { dec, inc } from "./words";

const mark = (ed: Ed, from: Pos, to: Pos): void => {
  setMark(ed, "[", from);
  setMark(ed, "]", to);
};

/** y */
export function yank(ed: Ed, region: Region): boolean {
  if (region.register !== null && !canWrite(region.register)) return beep(ed);
  if (region.register === "_") return true;
  const { slot, lines } = textOf(ed, region);
  storeYank(ed, region.register, slot);
  if (lines > 2 && (slot.kind !== "char" || lines > 1)) ed.message = slot.kind === "block" ? `block of ${lines} lines yanked` : `${lines} lines yanked`;
  if (slot.kind === "line") mark(ed, { line: region.start.line, col: 0 }, { line: region.start.line + lines - 1, col: Infinity });
  else mark(ed, region.start, region.inclusive ? region.end : dec(ed, region.end).pos);
  return true;
}

/** d, and the first half of c. The cursor stands at the start of the region. False when nothing may be deleted. */
export function remove(ed: Ed, region: Region): boolean {
  const { start, end, op } = region;
  if (ed.noLines) return true;
  if (region.empty) {
    saveCursorLine(ed);
    return true;
  }
  // A delete over many lines that leaves only blanks takes whole lines instead.
  if (!region.linewise && !region.visual && !region.block && region.lines > 1 && !region.forced && op === "d") {
    const rest = slice(lineAt(ed, end.line), end.col + (region.inclusive ? 1 : 0));
    if (isEmptyOrBlank(rest) && startsBlank(curLine(ed), ed.cursor.col)) region.linewise = true;
  }
  if (!region.linewise && region.lines === 1 && op === "d" && lineAt(ed, start.line) === "") return true;

  if (region.register !== "_") {
    if (region.register !== null && !canWrite(region.register)) return beep(ed);
    const { slot } = textOf(ed, region);
    storeDelete(ed, region.register, slot, region.linewise || region.lines > 1 || region.numbered || ed.markFailed, !region.linewise && region.lines === 1);
  }

  const before = ed.lines.length;
  if (region.block) removeBlock(ed, region);
  else if (region.linewise) removeLines(ed, region);
  else if (region.lines === 1) {
    saveCursorLine(ed);
    const to = end.col + (region.inclusive ? 1 : 0);
    cutChars(ed, start.col, to - start.col, op === "d" && !region.visual && ed.aside === null);
  } else {
    save(ed, start.line, region.lines);
    const tail = slice(lineAt(ed, end.line), end.col + (region.inclusive ? 1 : 0));
    const head = slice(lineAt(ed, start.line), 0, start.col);
    const at = { ...ed.cursor };
    putLine(ed, start.line, head);
    noteChange(ed, start.line, start.col);
    if (region.lines > 2) deleteLines(ed, start.line + 1, region.lines - 2);
    putLine(ed, start.line + 1, tail);
    shiftMarksOnLine(ed, start.line + 1, 0, 0, 0);
    ed.cursor = at;
    joinPlain(ed, start.line);
    ed.cursor = at;
    if (ed.mode !== "insert" && op === "d") fixCursor(ed);
  }
  sayLines(ed, ed.lines.length - before);
  mark(ed, start, region.block ? { line: end.line, col: start.col } : start);
  return true;
}

/** Takes characters out of the cursor's line. With `back`, a cursor left behind the last one goes back onto it. */
export function cutChars(ed: Ed, col: number, n: number, back: boolean): void {
  const line = curLine(ed);
  const size = len(line);
  if (col >= size || n <= 0) return;
  changeLine(ed, ed.cursor.line, slice(line, 0, col) + slice(line, col + n), col);
  if (col + n >= size && back && col > 0) ed.cursor = { line: ed.cursor.line, col: col - 1 };
}

function removeLines(ed: Ed, region: Region): void {
  const { line } = region.start;
  if (region.op === "c") {
    if (region.lines > 1) {
      ed.cursor = { line: line + 1, col: ed.cursor.col };
      save(ed, line + 1, region.lines - 1);
      deleteLines(ed, line + 1, region.lines - 1);
    }
    ed.cursor = { line, col: ed.cursor.col };
    saveCursorLine(ed);
    const text = curLine(ed);
    const keep = ed.options.autoindent ? indentLen(text) : 0;
    changeLine(ed, line, text.slice(0, keep), keep);
    ed.cursor = { line, col: keep };
    if (region.lines > 1) forgetU(ed);
    return;
  }
  save(ed, line, region.lines);
  deleteLines(ed, line, region.lines);
  toFirstText(ed, Math.min(line, lastLine(ed)));
  forgetU(ed);
}

function removeBlock(ed: Ed, region: Region): void {
  const { start, end } = region;
  save(ed, start.line, region.lines);
  for (let l = start.line; l <= end.line; l++) {
    const line = lineAt(ed, l);
    const p = pieceOf(line, region, true);
    if (p.len === 0) continue;
    if (l === ed.cursor.line) ed.cursor = { line: l, col: p.col + p.lead };
    putLine(ed, l, slice(line, 0, p.col) + spaces(p.lead + p.trail) + slice(line, p.col + p.len));
  }
  fixCursor(ed);
  noteChange(ed, ed.cursor.line, ed.cursor.col);
}

/** Pulls the next line up behind this one, just as it is. */
export function joinPlain(ed: Ed, line: number): void {
  const head = lineAt(ed, line);
  shiftMarksOnLine(ed, line + 1, 0, -1, len(head));
  putLine(ed, line, head + lineAt(ed, line + 1));
  dropLines(ed, line + 1, 1);
  shiftMarks(ed, line + 1, line + 1, null, -1);
  noteChange(ed, line, len(head));
  // The last thing Vim does is to delete the second line, so "the last change" is where that was.
  noteChange(ed, line + 1, 0);
}

/** J and gJ over `count` lines from the cursor's on. */
export function join(ed: Ed, count: number, withSpace: boolean, keep = true): boolean {
  const { line } = ed.cursor;
  if (keep) save(ed, line, count);
  if (keep) setMark(ed, "[", { line, col: lineLen(ed, line) });
  const parts = ed.lines.slice(line, line + count);
  let text = parts[0];
  let size = len(text);
  let col = 0;
  let end = text;
  for (let t = 1; t < count; t++) {
    const next = withSpace ? parts[t].slice(indentLen(parts[t])) : parts[t];
    let gap = 0;
    if (withSpace && next !== "" && next[0] !== ")" && size > 0 && !end.endsWith("\t")) {
      // A line that ends in a blank needs no other one.
      if (end.endsWith(" ")) end = end.slice(0, -1);
      else gap = 1;
    }
    col = size;
    shiftMarksOnLine(ed, line + t, 0, -t, size + gap - (len(parts[t]) - len(next)), len(parts[t]) - len(next) - gap);
    text += spaces(gap) + next;
    size += gap + len(next);
    end = withSpace ? next : "";
  }
  if (count > 1) putLine(ed, line, text);
  else ed.noLines = false;
  noteChange(ed, line, len(parts[0]));
  if (keep) setMark(ed, "]", { line, col: size });
  // 3J on the last line joins one line, which is none.
  if (count > 1) {
    dropLines(ed, line + 1, count - 1);
    shiftMarks(ed, line + 1, line + count - 1, null, 1 - count);
    noteChange(ed, line + 1, 0);
  }
  sayLines(ed, 1 - count);
  ed.cursor = { line, col };
  fixCursor(ed);
  ed.wantOld = true;
  return true;
}

/** Runs a change on the part of each line that a region covers. */
function eachPart(ed: Ed, region: Region, change: (text: string) => string): boolean {
  const { start, end } = region;
  let changed = false;
  for (let l = start.line; l <= end.line; l++) {
    const line = lineAt(ed, l);
    let from = 0;
    let to = Infinity;
    if (region.block) {
      const p = pieceOf(line, region, false);
      from = p.col;
      to = p.col + p.len;
    } else if (!region.linewise) {
      if (l === start.line) from = start.col;
      if (l === end.line) to = end.col + 1;
    }
    const next = slice(line, 0, from) + change(slice(line, from, to)) + (to === Infinity ? "" : slice(line, to));
    if (next !== line) {
      putLine(ed, l, next);
      changed = true;
    }
  }
  return changed;
}

/** gu gU g~ */
export function recase(ed: Ed, region: Region, how: "gu" | "gU" | "g~"): void {
  save(ed, region.start.line, region.lines);
  let last = region.end;
  if (!region.block && !region.linewise && !region.inclusive) {
    last = dec(ed, region.end).pos;
    // Nothing between the two ends: Vim then takes the line the cursor is on.
    region.end = last.line < region.start.line ? { line: region.start.line, col: Infinity } : last;
  }
  if (eachPart(ed, region, (text) => changeCase(text, how))) noteChange(ed, region.start.line, region.linewise ? 0 : region.start.col);
  if (region.linewise) mark(ed, { line: region.start.line, col: 0 }, { line: region.end.line, col: Math.max(0, lineLen(ed, region.end.line) - 1) });
  else mark(ed, region.start, last);
  if (region.lines > 2) ed.message = `${region.lines} lines changed`;
}

/** r<CR> on a block: each line breaks there, and what was in the block is gone. */
function breakBlock(ed: Ed, region: Region): void {
  let last = region.end.line;
  for (let l = region.start.line; l <= last; l++) {
    const line = lineAt(ed, l);
    const p = pieceOf(line, region, true);
    if (p.len === 0) continue;
    putLine(ed, l, slice(line, 0, p.col) + spaces(p.lead));
    l += 1;
    last += 1;
    addLines(ed, l, [spaces(p.short ? 0 : p.trail) + slice(line, p.col + p.len)]);
    // From one line further down than they should: a mark on the line that comes next stays where it was, as in Vim.
    shiftMarks(ed, l + 1, Infinity, 1, 0);
  }
  noteChange(ed, region.start.line, 0);
  ed.cursor = region.start;
  fixCursor(ed);
  mark(ed, ed.cursor, { line: last, col: region.end.col });
}

/** r on a selection. */
export function replaceAll(ed: Ed, region: Region, ch: string): void {
  if (region.empty || ed.noLines) return;
  save(ed, region.start.line, region.lines);
  if (region.block) {
    const wide = cells(ch, 0);
    if (ch === "\r") {
      breakBlock(ed, region);
      return;
    }
    for (let l = region.start.line; l <= region.end.line; l++) {
      const line = lineAt(ed, l);
      const p = pieceOf(line, region, true);
      if (p.len === 0) continue;
      let n = region.endCell - region.startCell + 1;
      if (p.short) n -= region.endCell - p.endCell + 1;
      let { trail } = p;
      if (wide > 1) {
        if (n % 2 === 1 && !p.short) trail += 1;
        n = Math.floor(n / 2);
      }
      const rest = p.short ? "" : spaces(trail) + slice(line, p.col + p.len);
      putLine(ed, l, slice(line, 0, p.col) + spaces(p.lead) + ch.repeat(Math.max(0, n)) + rest);
    }
  } else {
    if (!region.linewise && !region.inclusive) region.end = dec(ed, region.end).pos;
    eachPart(ed, region, (text) => ch.repeat(len(text)));
  }
  ed.cursor = region.linewise ? { line: region.start.line, col: 0 } : region.start;
  fixCursor(ed);
  noteChange(ed, region.start.line, region.linewise ? 0 : region.start.col);
  mark(ed, ed.cursor, region.linewise ? { line: region.end.line, col: Math.max(0, lineLen(ed, region.end.line) - 1) } : region.end);
}

/** The line with its indent made `cellsWide` wide. */
export const withIndent = (line: string, cellsWide: number): string => spaces(cellsWide) + line.slice(indentLen(line));

export function shiftedLine(line: string, amount: number, right: boolean, shiftwidth: number): string {
  if (line === "") return line;
  const now = width(line.slice(0, indentLen(line)));
  return withIndent(line, Math.max(0, now + (right ? 1 : -1) * amount * shiftwidth));
}

/** > and <. `onTop` puts the cursor on the first line, else on the last. */
export function shift(ed: Ed, region: Region, amount: number, onTop: boolean): void {
  const right = region.op === ">";
  const { start, end } = region;
  const { shiftwidth } = ed.options;
  mayGrow(ed, right ? region.lines * amount * shiftwidth : 0);
  save(ed, start.line, region.lines);
  if (!region.block) toFirstText(ed, start.line);
  let { col } = ed.cursor;
  for (let l = start.line; l <= end.line; l++) {
    const line = lineAt(ed, l);
    if (line === "" && !region.block) col = 0;
    if (line === "") continue;
    const next = region.block ? shiftedBlock(line, region, right, amount * shiftwidth) : shiftedLine(line, amount, right, shiftwidth);
    if (next === line) continue;
    changeLine(ed, l, next, 0);
    if (!region.block) col = indentLen(next);
  }
  noteChange(ed, start.line, 0);
  if (region.block) ed.cursor = { line: start.line, col };
  else if (onTop) toFirstText(ed, start.line);
  // After a ":" line the cursor is on the last line, but at the indent of the last line that changed.
  else ed.cursor = { line: end.line, col: Math.max(0, Math.min(col, lineLen(ed, end.line) - 1)) };
  if (region.lines > 2) ed.message = `${region.lines} lines ${region.op}ed ${amount} time${amount === 1 ? "" : "s"}`;
  mark(ed, start, { line: end.line, col: Math.max(0, lineLen(ed, end.line) - 1) });
}

function shiftedBlock(line: string, region: Region, right: boolean, total: number): string {
  const p = pieceOf(line, region, true);
  if (p.short) return line;
  const c = chars(line);
  let at = p.col;
  let cell = p.startCell;
  if (right && p.lead > 0 && c[at] !== "\t") return slice(line, 0, at) + spaces(total + p.blankCells) + slice(line, at);
  if (right) {
    let wide = total + p.blankCells;
    if (p.lead > 0) at += 1;
    while (at < c.length && (c[at] === " " || c[at] === "\t")) {
      const size = cells(c[at], cell);
      wide += size;
      cell += size;
      at += 1;
    }
    const from = p.col - (p.blanks - (p.lead > 0 ? 1 : 0));
    return slice(line, 0, from) + spaces(wide) + slice(line, at);
  }
  if (p.lead > 0) at += 1;
  while (at < c.length && (c[at] === " " || c[at] === "\t")) {
    cell += cells(c[at], cell);
    at += 1;
  }
  const goal = cell - Math.min(cell - region.startCell, total);
  let keep = p.col;
  let kept = p.startCell - (p.lead > 0 ? p.startCells : 0);
  while (kept < goal) {
    const size = cells(c[keep], kept);
    if (kept + size > goal) break;
    kept += size;
    keep += 1;
  }
  return slice(line, 0, keep) + spaces(goal - kept) + slice(line, at);
}

// ---------------------------------------------------------------- Ctrl-a and Ctrl-x

const isDigit = (ch: string | undefined): boolean => ch !== undefined && ch >= "0" && ch <= "9";
const isHex = (ch: string | undefined): boolean => ch !== undefined && /^[\da-fA-F]$/.test(ch);
const isBin = (ch: string | undefined): boolean => ch === "0" || ch === "1";

/** Adds to the number at or after a column. `length`: only this many characters count, for a selection. Null: no number. */
function addTo(line: string, from: number, length: number | null, by: number, toLineEnd: boolean): { text: string; start: number; end: number } | null | "none" {
  const c = chars(line);
  let col = from;
  if (col >= c.length) return "none";
  let negative = false;
  let wasPositive = true;
  let max = Infinity;
  if (length === null) {
    while (col > 0 && isBin(c[col])) col -= 1;
    while (col > 0 && isHex(c[col])) col -= 1;
    const onHex = () => col > 0 && (c[col] === "x" || c[col] === "X") && c[col - 1] === "0" && isHex(c[col + 1]);
    const onBin = () => col > 0 && (c[col] === "b" || c[col] === "B") && c[col - 1] === "0" && isBin(c[col + 1]);
    if (!onHex()) {
      col = from;
      while (col > 0 && isDigit(c[col])) col -= 1;
    }
    if (onHex() || onBin()) col -= 1;
    else {
      col = from;
      while (col < c.length && !isDigit(c[col])) col += 1;
      while (col > 0 && isDigit(c[col - 1])) col -= 1;
    }
  } else {
    let left = length;
    while (col < c.length && left > 0 && !isDigit(c[col])) {
      col += 1;
      left -= 1;
    }
    if (left <= 0) return "none";
    if (col > from && c[col - 1] === "-") {
      negative = true;
      wasPositive = false;
    }
    max = toLineEnd ? Infinity : left;
  }
  if (!isDigit(c[col])) return null;
  const firstDigit = c[col];
  const visual = length !== null;
  if (!visual && col > 0 && c[col - 1] === "-") {
    col -= 1;
    negative = true;
  }

  // Read the number, with its sign when that is part of it.
  let at = col + (c[col] === "-" ? 1 : 0);
  const digitsFrom = at;
  const room = () => at - digitsFrom < max;
  let base = 10;
  let prefix = "";
  if (c[at] === "0" && max > 2) {
    if ((c[at + 1] === "x" || c[at + 1] === "X") && isHex(c[at + 2])) base = 16;
    else if ((c[at + 1] === "b" || c[at + 1] === "B") && isBin(c[at + 2])) base = 2;
    if (base !== 10) {
      prefix = `0${c[at + 1]}`;
      at += 2;
    }
  }
  let digits = "";
  const fits = base === 16 ? isHex : base === 2 ? isBin : isDigit;
  while (at < c.length && room() && fits(c[at])) digits += c[at++];
  if (prefix !== "" && negative) {
    if (c[col] === "-") col += 1;
    negative = false;
  }
  const wrap = BigInt("18446744073709551616");
  const zero = BigInt(0);
  let n = BigInt((base === 16 ? "0x" : base === 2 ? "0b" : "") + digits);
  const step = BigInt(Math.abs(by));
  const minus = by < 0 !== negative;
  if (n < wrap) {
    n = minus ? n - step : n + step;
    if (prefix !== "") n = ((n % wrap) + wrap) % wrap;
    else if (n < zero) {
      n = -n;
      negative = !negative;
    }
    if (n === zero && prefix === "") negative = false;
  }
  if (visual && !wasPositive && !negative && col > 0) col -= 1;

  const old = Array.from(c).slice(col, at);
  let size = old.length - (old[0] === "-" ? 1 : 0) - prefix.length;
  let shown = n.toString(base);
  const letters = old.filter((ch) => /[a-zA-Z]/.test(ch));
  if (base === 16 && letters.length > 0 && /[A-Z]/.test(letters[letters.length - 1])) shown = shown.toUpperCase();
  let text = (negative && (!visual || wasPositive) ? "-" : "") + prefix;
  size -= shown.length;
  if (firstDigit === "0" && size > 0) text += "0".repeat(size);
  text += shown;
  return { text: Array.from(c).slice(0, col).join("") + text + Array.from(c).slice(at).join(""), start: col, end: col + len(text) };
}

/** Ctrl-a and Ctrl-x under the cursor. */
export function count(ed: Ed, by: number): boolean {
  saveCursorLine(ed);
  const done = addTo(curLine(ed), ed.cursor.col, null, by, false);
  if (done === null) return beep(ed);
  if (done === "none") return true;
  const { line } = ed.cursor;
  changeLine(ed, line, done.text, done.start);
  ed.cursor = { line, col: Math.max(0, done.end - 1) };
  ed.wantOld = true;
  mark(ed, { line, col: done.start }, ed.cursor);
  return true;
}

/** Ctrl-a and Ctrl-x on every line of a selection; with `more` each number grows by one step more than the last. */
export function countAll(ed: Ed, region: Region, by: number, more: boolean): void {
  save(ed, region.start.line, region.lines);
  if (region.linewise) ed.cursor = { line: region.start.line, col: 0 };
  const { start } = region;
  let { end } = region;
  if (!region.block && !region.linewise && !region.inclusive) end = dec(ed, end).pos;
  let step = by;
  let changed = 0;
  let first: Pos | null = null;
  for (let l = start.line; l <= end.line; l++) {
    const line = lineAt(ed, l);
    let col = 0;
    let size = len(line);
    if (region.block) {
      const p = pieceOf(line, region, false);
      col = p.col;
      size = p.len;
    } else if (!region.linewise) {
      if (l === start.line) {
        col = start.col;
        size -= col;
      }
      if (l === end.line) size = Math.min(end.col, lineLen(ed, l) - 1) - col + 1;
    }
    const done = addTo(line, col, size, step, !region.linewise && region.toEnd);
    if (done === "none") continue;
    if (done === null) {
      beep(ed);
      continue;
    }
    changeLine(ed, l, done.text, done.start);
    changed += 1;
    first ??= { line: l, col: done.start };
    mark(ed, first, { line: l, col: Math.max(0, done.end - 1) });
    if (more) step += by;
  }
  if (changed > 2) ed.message = `${changed} lines changed`;
}

/** ~ in Normal mode. */
export function swapCase(ed: Ed, n: number): boolean {
  const line = curLine(ed);
  if (line === "") return beep(ed);
  saveCursorLine(ed);
  const { cursor } = ed;
  const to = Math.min(len(line), cursor.col + n);
  const next = slice(line, 0, cursor.col) + changeCase(slice(line, cursor.col, to), "g~") + slice(line, to);
  if (next !== line) {
    changeLine(ed, cursor.line, next, cursor.col);
    mark(ed, cursor, { line: cursor.line, col: Math.max(0, to - 1) });
  }
  ed.cursor = { line: cursor.line, col: to };
  fixCursor(ed);
  ed.wantOld = true;
  return true;
}

/** r in Normal mode, for all but a line break. */
export function replaceChars(ed: Ed, ch: string, n: number): boolean {
  const { line, col } = ed.cursor;
  const text = curLine(ed);
  if (len(text) - col < n) return beep(ed);
  saveCursorLine(ed);
  changeLine(ed, line, slice(text, 0, col) + ch.repeat(n) + slice(text, col + n), col + n - 1);
  ed.cursor = { line, col: col + n - 1 };
  mark(ed, { line, col }, ed.cursor);
  ed.wantOld = true;
  return true;
}

export const stepOn = (ed: Ed): void => {
  if (curChar(ed) !== "") ed.cursor = inc(ed, ed.cursor).pos;
};
