/**
 * What the practice Vim remembers between two keys, and the few ways its text may
 * change. Everything in an `Ed` that is older than the current press is shared with
 * the states a page still holds, so it is replaced and never written into.
 */
import { cellsAt, charAt, colAtCell, indentLen, isBlank, len } from "./text";
import type { Piece, Region } from "./block";
import type { Command } from "./command";
import { DEFAULT_OPTIONS, MAX_CHARS, type CommandEvent, type InsertKeyEvent, type Mode, type Pos, type Register, type VimEvent, type VimKey, type VimOptions, type VimState } from "./types";

/** "Up to the end of the line, however long it is": the wanted column after `$`. */
export const END = Infinity;

export type VisualMode = "visual" | "visual-line" | "visual-block";

/** A register. One that holds a block also knows how many cells wide the block was. */
export interface Slot extends Register {
  width?: number;
}

/** The size of a selection, for the dot and for `1v`. `cells` is END after `$`. */
export interface Shape {
  mode: VisualMode;
  lines: number;
  cells: number;
  count: number;
}

/** The last selection: `gv`, `'<` and `'>`. */
export interface Selected {
  mode: VisualMode;
  start: Pos;
  end: Pos;
  want: number;
}

/** The last change as keys, for the dot. */
export interface Dot {
  register: string | null;
  count: number;
  keys: readonly VimKey[];
  shape: Shape | null;
}

/** Lines that were in one place before a change, linked from the newest to the oldest. */
export interface Saved {
  /** Lines above and below the place. */
  top: number;
  below: number;
  lines: readonly string[];
  /** How many lines came in their place, once that is settled. */
  now: number;
  next: Saved | null;
}

/** One step of undo. */
export interface Step {
  saved: Saved | null;
  cursor: Pos;
  marks: Readonly<Record<string, Pos>>;
  selected: Selected | null;
  /** The text had no line at all before this step, not even an empty one. */
  noLines: boolean;
  next: Step | null;
}

export interface Undo {
  done: Step | null;
  undone: Step | null;
  /** The newest step is finished: the next change starts another one. */
  closed: boolean;
  /** For U: the last changed line as it was. */
  line: { at: number; text: string; col: number } | null;
}

/** Typing in front of a block, behind it or in its place: the other lines get the text at the Esc. */
export interface BlockInsert {
  region: Region;
  piece: Piece;
  /** Characters behind the place before the typing: for `c` those of the whole line. */
  behind: number;
  /** Blanks the first line began with, in characters and in cells. */
  indent: number;
  indentCells: number;
  /** Where the cursor was when the typing began. */
  from: Pos;
}

/** One stay in Insert or Replace mode. */
export interface Session {
  /** The command that opened it, as the dot repeats it. The keys typed follow. */
  lead: Dot;
  /** i a I A o O R and the like, or c. */
  opened: string;
  count: number;
  replace: boolean;
  /** Where the typing began, now and at first: Ctrl-w and Ctrl-u stop there. */
  start: Pos;
  origin: Pos;
  /** False once the origin no longer follows the start. */
  moveOrigin: boolean;
  /** An arrow key was the last thing pressed: the next letter starts a new insertion. */
  moved: boolean;
  /** Nothing was changed yet, so the line still has to be kept for undo. */
  unsaved: boolean;
  /** Blanks put in by autoindent and not typed over yet: Esc takes them out again. */
  indented: boolean;
  /** The keys typed so far, for a count and for the dot. */
  typed: readonly VimKey[];
  /** What Replace mode typed over, for Backspace: "" where a character was new, "\n…" for a line break. */
  over: readonly string[];
  /** The last insertion that ended, by an arrow key or Esc. */
  ended: { start: Pos; origin: Pos; end: Pos } | null;
  block: BlockInsert | null;
  /** Waiting for the name after Ctrl-r. */
  asks: "" | "name" | "as it is";
  /** With a count: the wanted column from before the command. */
  want: number | null;
}

/** The command whose keys are being pressed: what its event will say. */
export interface Open {
  keys: readonly VimKey[];
  typed: number;
  mode: Mode;
  from: Pos;
  lines: readonly string[];
  replayed: boolean;
  /** Filled in when the command runs; Insert mode shows it at the Esc. */
  event: Partial<CommandEvent> | null;
}

export interface Offset {
  /** Where to land: a line below or above, or a character from the start or the end of the match. */
  kind: "" | "line" | "start" | "end";
  by: number;
}

/** Keys being played, from the last one started: each entry is a recording with the times still to go. */
export interface Frame {
  keys: readonly VimKey[];
  at: number;
  left: number;
}

/** What lives only for one press. */
export interface Run {
  events: VimEvent[];
  frames: Frame[];
  steps: number;
  /** The key being handled was pressed by a finger. */
  typed: boolean;
  /** Above 0 while a dot plays its keys: they give no events and are not remembered. */
  dots: number;
  /** Above 0 inside :norm, :g and macros called from them. */
  nested: number;
  /** Inside :g, where nothing is a jump. */
  global: boolean;
  /** Lines that :g still has to visit; they move with the text. */
  followed: number[];
  /** The size of the selection that a dot acts on. */
  again: Shape | null;
  /** The @ that was typed: its event comes after those of the keys it plays. */
  macro: Open | null;
  /** Commands of a macro that did something. */
  worked: number;
  failed: boolean;
  unknown: boolean;
  /** The list of lines made in this press, which may be written into. */
  own: string[] | null;
  chars: number;
  /** Handles one key, and plays keys as :norm does. Set by press.ts, so that the others need not know it. */
  feed: (ed: Ed, key: VimKey) => void;
  play: (ed: Ed, keys: readonly VimKey[]) => void;
}

type Writable<T> = { -readonly [K in keyof T]: T[K] };

export interface Ed extends Writable<Omit<VimState, "registers">> {
  registers: Readonly<Record<string, Slot>>;
  want: number;
  /** The wanted column has to be read from the cursor again. */
  wantOld: boolean;
  /** Keys of a half-typed command. */
  buf: readonly VimKey[];
  open: Open | null;
  /** The Insert command that a Ctrl-o command interrupts. `atEnd`: the line on whose end the cursor was. */
  aside: { open: Open | null; replace: boolean; atEnd: number | null; moved: boolean } | null;
  session: Session | null;
  /** The / ? or : command whose line is being typed, and the mode to go back to. `wait`: for the name after Ctrl-r. */
  asking: { command: Command; back: Mode; anchor: Pos | null; wait: boolean } | null;
  undo: Undo;
  dot: Dot | null;
  /** The change before the last one: what Ctrl-o . repeats. */
  dotBefore: Dot | null;
  find: { ch: string; forward: boolean; till: boolean } | null;
  /** The last pattern of / and of :s, and which of the two was used last. */
  patterns: { search: string | null; sub: string | null; last: "search" | "sub"; anyCase: boolean };
  way: { forward: boolean; offset: Offset };
  /** The last :s: its replacement as typed, the same with ~ filled in, and its flags. */
  swap: { typed: string; to: string; flags: string } | null;
  lastMacro: string | null;
  /** The register that `"` stands for. */
  unnamed: string;
  jumps: readonly Pos[];
  jumpAt: number;
  /** The place of the ` mark before the current command moved it. */
  before: Pos | null;
  changes: readonly Pos[];
  changeAt: number;
  freshChange: boolean;
  selected: Selected | null;
  shape: Shape | null;
  /** The text as it was last saved. */
  disk: readonly string[];
  halfPage: number;
  /** The last blank typed was a space of its own, so Backspace takes one and not a whole indent. */
  spaced: boolean;
  /** The first and last cell of the last selection used. Vim only sets them when it has to, and A on a selection goes by them. */
  cells: { start: number; end: number } | null;
  /** An operator was dropped because its ` found no mark. Oddly, Vim then puts a small delete right after it in "1 too. */
  markFailed: boolean;
  /** Every line was deleted. There is still an empty one to stand on, but nothing more to delete. */
  noLines: boolean;
  recorded: readonly VimKey[];
  run: Run;
}

export class TooMuch extends Error {}

export function newRun(feed: Run["feed"], play: Run["play"]): Run {
  return { events: [], frames: [], steps: 0, typed: true, dots: 0, nested: 0, global: false, followed: [], again: null, macro: null, worked: 0, failed: false, unknown: false, own: null, chars: 0, feed, play };
}

export function newEd(lines: readonly string[], cursor: Pos, options: Partial<VimOptions>): Omit<Ed, "run"> {
  const all = lines.length > 0 ? [...lines] : [""];
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const line = Math.max(0, Math.min(cursor.line, all.length - 1));
  const at = { line, col: Math.max(0, Math.min(cursor.col, len(all[line]) - 1)) };
  return {
    lines: all, cursor: at, mode: "normal", anchor: null, blockToEnd: false, pending: "", commandLine: "", prompt: "",
    registers: {}, marks: { "`": at }, recording: null, searchShown: null, top: 0, message: "", output: [], quit: null, modified: false,
    options: opts, want: 0, wantOld: true, buf: [], open: null, aside: null, session: null, asking: null,
    undo: { done: null, undone: null, closed: true, line: null }, dot: null, dotBefore: null, find: null,
    patterns: { search: null, sub: null, last: "search", anyCase: false }, way: { forward: true, offset: { kind: "", by: 0 } }, swap: null,
    lastMacro: null, unnamed: "0", jumps: [], jumpAt: 0, before: null, changes: [], changeAt: 0, freshChange: true,
    selected: null, shape: null, disk: all, halfPage: Math.max(1, Math.floor(opts.height / 2)), spaced: false, noLines: false, cells: null, markFailed: false, recorded: [],
  };
}

// ---------------------------------------------------------------- saying things

/** Vim's beep: the command failed, and what is left of a macro is dropped. */
export function beep(ed: Ed, message?: string): false {
  ed.run.failed = true;
  ed.run.frames.length = 0;
  if (message !== undefined) ed.message = message;
  return false;
}

/** A command of real Vim that is not built here. */
export function refuse(ed: Ed, message = "This practice box does not know that command yet."): false {
  ed.run.unknown = true;
  return beep(ed, message);
}

export function emit(ed: Ed, event: CommandEvent | InsertKeyEvent): void {
  if (ed.run.dots === 0) ed.run.events.push(event);
}

// ---------------------------------------------------------------- the cursor

export const isVisual = (mode: Mode): mode is VisualMode => mode === "visual" || mode === "visual-line" || mode === "visual-block";
export const lineAt = (ed: Ed, line: number): string => ed.lines[line] ?? "";
export const curLine = (ed: Ed): string => ed.lines[ed.cursor.line] ?? "";
export const curChar = (ed: Ed): string => charAt(curLine(ed), ed.cursor.col);
export const lastLine = (ed: Ed): number => ed.lines.length - 1;
/** The whole text is one empty line: for Vim that is no line at all. */
export const isEmptyText = (ed: Ed): boolean => ed.lines.length === 1 && ed.lines[0] === "";

/** Whether the cursor may stand behind the last character. */
export function mayPassEnd(ed: Ed): boolean {
  return ed.mode === "insert" || ed.mode === "replace" || ed.aside !== null || isVisual(ed.mode);
}

/** Puts the cursor back on a place that exists. */
export function fixCursor(ed: Ed): void {
  const line = Math.max(0, Math.min(ed.cursor.line, lastLine(ed)));
  const size = len(lineAt(ed, line));
  const col = Math.max(0, Math.min(ed.cursor.col, mayPassEnd(ed) ? size : size - 1));
  if (line !== ed.cursor.line || col !== ed.cursor.col) ed.cursor = { line, col };
}

/** The cell the cursor stands in, as j and k remember it. */
export function cursorCells(ed: Ed): number {
  const line = curLine(ed);
  const { start, end } = cellsAt(line, ed.cursor.col);
  if (charAt(line, ed.cursor.col) !== "\t" || ed.mode === "insert" || ed.mode === "replace") return start;
  const back = isVisual(ed.mode) && ed.anchor !== null && (ed.cursor.line < ed.anchor.line || (ed.cursor.line === ed.anchor.line && ed.cursor.col <= ed.anchor.col));
  return back ? start : end;
}

export function wanted(ed: Ed): number {
  if (ed.wantOld) {
    ed.want = cursorCells(ed);
    ed.wantOld = false;
  }
  return ed.want;
}

/** Moves to a cell of a line, or as near to it as the line reaches. */
export function toCell(ed: Ed, line: number, cell: number): void {
  const text = lineAt(ed, line);
  const size = len(text);
  const col = cell === END ? size : colAtCell(text, cell);
  ed.cursor = { line, col: Math.max(0, Math.min(col, mayPassEnd(ed) ? size : size - 1)) };
}

/** To the first character that is not a blank. With `stay`, a line of blanks keeps the cursor on its last one. */
export function toFirstText(ed: Ed, line = ed.cursor.line, stay = true): void {
  const text = lineAt(ed, line);
  const size = len(text);
  const indent = indentLen(text);
  ed.cursor = { line, col: stay && indent === size ? Math.max(0, size - 1) : indent };
  ed.wantOld = true;
}

// ---------------------------------------------------------------- marks and jumps

export function setMark(ed: Ed, name: string, pos: Pos | null): void {
  if (pos) {
    ed.marks = { ...ed.marks, [name]: pos };
  } else if (name in ed.marks) {
    const rest = { ...ed.marks };
    delete rest[name];
    ed.marks = rest;
  }
}

const JUMPS = 100;

/** Remembers this place before a jump, for `` and Ctrl-o. */
export function markJump(ed: Ed): void {
  if (ed.run.global) return;
  ed.before = ed.marks["`"] ?? null;
  setMark(ed, "`", ed.cursor);
  ed.jumps = [...ed.jumps, ed.cursor].slice(-JUMPS);
  ed.jumpAt = ed.jumps.length;
}

/** A jump that did not move does not count as one. */
export function settleJump(ed: Ed): void {
  const mark = ed.marks["`"];
  if (ed.before && (!mark || (mark.line === ed.cursor.line && mark.col === ed.cursor.col))) setMark(ed, "`", ed.before);
  ed.before = null;
}

/** Moves every kept place when lines from `first` to `last` move by `by`, or go away (`by` null), and those after them by `after`. */
export function shiftMarks(ed: Ed, first: number, last: number, by: number | null, after: number): void {
  const move = (pos: Pos, keep: boolean): Pos | null => {
    if (pos.line >= first && pos.line <= last) {
      if (by === null) return keep ? { line: Math.max(0, first - 1), col: pos.col } : null;
      return by === 0 ? pos : { line: pos.line + by, col: pos.col };
    }
    return after !== 0 && pos.line > last ? { line: pos.line + after, col: pos.col } : pos;
  };
  const kept = (pos: Pos) => move(pos, true) as Pos;
  let marks: Record<string, Pos> | null = null;
  for (const [name, pos] of Object.entries(ed.marks)) {
    if (name === "[" || name === "]" || name === "<" || name === ">") continue;
    const next = move(pos, name === ".");
    if (next === pos) continue;
    marks ??= { ...ed.marks };
    if (next) marks[name] = next;
    else delete marks[name];
  }
  if (marks) ed.marks = marks;
  if (ed.run.followed.length > 0) ed.run.followed = ed.run.followed.map((line) => move({ line, col: 0 }, false)?.line ?? -1).filter((line) => line >= 0);
  if (ed.before) ed.before = move(ed.before, false);
  // A jump, a change or an end of the last selection that is deleted goes to the line that comes in its place.
  const end = (pos: Pos) => (by === null && pos.line >= first && pos.line <= last ? { line: first, col: pos.col } : kept(pos));
  ed.jumps = ed.jumps.map(end);
  ed.changes = ed.changes.map(end);
  if (ed.selected) ed.selected = { ...ed.selected, start: end(ed.selected.start), end: end(ed.selected.end) };
}

/** Moves the places on one line from a column on, when text of it goes to another line or column. */
export function shiftMarksOnLine(ed: Ed, line: number, from: number, lineBy: number, colBy: number, removed = 0): void {
  const move = (pos: Pos): Pos => {
    if (pos.line !== line || pos.col < from) return pos;
    const col = colBy < 0 && pos.col <= -colBy ? 0 : pos.col < removed ? colBy + removed : pos.col + colBy;
    return { line: line + lineBy, col };
  };
  const marks: Record<string, Pos> = {};
  for (const [name, pos] of Object.entries(ed.marks)) marks[name] = "[]<>".includes(name) ? pos : move(pos);
  ed.marks = marks;
  if (ed.before) ed.before = move(ed.before);
  ed.changes = ed.changes.map(move);
  ed.jumps = ed.jumps.map(move);
  if (ed.selected) ed.selected = { ...ed.selected, start: move(ed.selected.start), end: move(ed.selected.end) };
}

// ---------------------------------------------------------------- changing the text

/** Remembers the place of a change, for `. and g; */
export function noteChange(ed: Ed, line: number, col: number): void {
  const pos = { line, col };
  setMark(ed, ".", pos);
  const last = ed.changes[ed.changes.length - 1];
  // Changes near each other on one line are one place, until a new undo step begins further away.
  const isNew = !last || (ed.freshChange && (last.line !== line || Math.abs(last.col - col) > 79));
  if (isNew) ed.freshChange = false;
  ed.changes = (isNew ? [...ed.changes, pos] : [...ed.changes.slice(0, -1), pos]).slice(-JUMPS);
  ed.changeAt = ed.changes.length;
}

function writable(ed: Ed): string[] {
  if (ed.run.own !== ed.lines) {
    ed.run.own = ed.lines.slice();
    ed.lines = ed.run.own;
  }
  return ed.run.own as string[];
}

function count(ed: Ed, added: number): void {
  if (ed.run.chars === 0) for (const l of ed.lines) ed.run.chars += l.length + 1;
  ed.run.chars += added;
  if (ed.run.chars > MAX_CHARS) throw new TooMuch();
}

/** Stops a text before it is made when it would be too long. */
export function mayGrow(ed: Ed, added: number): void {
  if (added > MAX_CHARS) throw new TooMuch();
  count(ed, 0);
  if (ed.run.chars + added > MAX_CHARS) throw new TooMuch();
}

/** Writes a line, without telling anybody. */
export function putLine(ed: Ed, line: number, text: string): void {
  const lines = writable(ed);
  if (text.length > lines[line].length) count(ed, text.length - lines[line].length);
  lines[line] = text;
  ed.noLines = false;
}

/** Puts lines in front of line `at`, without moving marks. */
export function addLines(ed: Ed, at: number, added: readonly string[]): void {
  count(ed, added.reduce((n, l) => n + l.length + 1, 0));
  ed.noLines = false;
  if (added.length < 1000) writable(ed).splice(at, 0, ...added);
  else ed.lines = ed.run.own = [...ed.lines.slice(0, at), ...added, ...ed.lines.slice(at)];
}

/** Takes lines out, without moving marks. A text keeps at least one line. */
export function dropLines(ed: Ed, at: number, n: number): void {
  const lines = writable(ed);
  lines.splice(at, n);
  if (lines.length > 0) return;
  lines.push("");
  ed.noLines = true;
}

/** Puts other lines in the place of `n` lines, without moving marks. */
export function swapLines(ed: Ed, at: number, n: number, lines: readonly string[]): void {
  if (n === lines.length) lines.forEach((l, i) => putLine(ed, at + i, l));
  else {
    count(ed, lines.reduce((sum, l) => sum + l.length + 1, 0));
    const next = [...ed.lines.slice(0, at), ...lines, ...ed.lines.slice(at + n)];
    ed.lines = ed.run.own = next.length > 0 ? next : [""];
    ed.noLines = next.length === 0;
  }
}

/** Writes a line and notes the change at a column. */
export function changeLine(ed: Ed, line: number, text: string, col: number): void {
  putLine(ed, line, text);
  noteChange(ed, line, col);
}

/** New lines in front of line `at`, with marks moved and the change noted. */
export function insertLines(ed: Ed, at: number, added: readonly string[]): void {
  addLines(ed, at, added);
  shiftMarks(ed, at, Infinity, added.length, 0);
  noteChange(ed, at, 0);
}

/** Takes out whole lines, with marks moved and the change noted. The cursor stays on a line that exists. */
export function deleteLines(ed: Ed, at: number, n: number): void {
  const gone = Math.min(n, ed.lines.length - at);
  if (gone <= 0) return;
  dropLines(ed, at, gone);
  shiftMarks(ed, at, at + gone - 1, null, -gone);
  noteChange(ed, at, 0);
}

/** A new last change for the dot. */
export function remember(ed: Ed, dot: Dot): void {
  ed.dotBefore = ed.dot;
  ed.dot = dot;
}

export const startsBlank = (line: string, col: number): boolean => {
  // True when only blanks stand before the column.
  for (let i = 0; i < col; i++) if (!isBlank(line[i] ?? "")) return false;
  return true;
};
