/** Insert and Replace mode: typing, the keys that delete or move while typing, and what Esc does. */
import { cellsAt, charAt, charClass, chars, indentLen, isBlank, isEmptyOrBlank, isWordChar, len, slice, spaces, width } from "./text";
import { finishBlockInsert } from "./blockInsert";
import { cutChars, joinPlain, withIndent } from "./edits";
import { isTextKey } from "./keys";
import { canRead, codeOf, keysOf, readRegister } from "./registers";
import { showCursor } from "./scroll";
import {
  END, addLines, changeLine, curChar, curLine, cursorCells, emit, lastLine, lineAt, mayGrow, noteChange, putLine, refuse, remember, setMark, shiftMarks, toCell, wanted, type Dot, type Ed, type Session,
} from "./state";
import type { VimKey } from "./types";
import { closeStep, forgetU, save, saveCursorLine } from "./undo";

const TAB_STOP = 2;

export function startInsert(ed: Ed, opened: string, lead: Dot, how: { count?: number; replace?: boolean; indented?: boolean; block?: Session["block"]; want?: number | null } = {}): void {
  const { count = 1, replace = false, indented = false, block = null, want = null } = how;
  // A line opened with o or O is new from its first column on, autoindent or not.
  const start = opened === "o" || opened === "O" ? { line: ed.cursor.line, col: 0 } : ed.cursor;
  ed.mode = replace ? "replace" : "insert";
  ed.anchor = null;
  // $i and then an arrow up: the column is that of the cursor, not the end of the line.
  ed.wantOld = true;
  ed.spaced = false;
  // A change has told the dot of itself already.
  if (opened !== "c") remember(ed, lead);
  ed.session = {
    lead, opened, count, replace, block, indented, start, origin: start, moveOrigin: true, moved: false, unsaved: true, typed: [], over: [], ended: null, asks: "", want,
  };
}

/** Back to typing after the one command that Ctrl-o allowed. */
export function resumeInsert(ed: Ed): void {
  const { aside } = ed;
  if (!aside) return;
  const size = len(curLine(ed));
  const further = wanted(ed) > cursorCells(ed);
  const { dot, dotBefore } = ed;
  ed.aside = null;
  startInsert(ed, "i", { register: null, count: 0, keys: ["i"], shape: null }, { replace: aside.replace });
  ed.session = { ...(ed.session as Session), moved: true };
  // At the end of the line again when it was there before, or when a move wanted to go further.
  if ((aside.atEnd === ed.cursor.line || further) && ed.cursor.col === size - 1) ed.cursor = { line: ed.cursor.line, col: size };
  ed.dot = dot;
  ed.dotBefore = dotBefore;
  ed.open = aside.open;
}

const now = (ed: Ed): Session => ed.session as Session;
const set = (ed: Ed, change: Partial<Session>): void => {
  ed.session = { ...now(ed), ...change };
};
const note = (ed: Ed, key: VimKey): void => set(ed, { typed: [...now(ed).typed, key] });

/** Called before anything is typed: keeps the line for undo, and begins a new insertion after an arrow key. */
function ready(ed: Ed): void {
  const s = now(ed);
  if (s.moved) {
    save(ed, ed.cursor.line, 1);
    remember(ed, { register: null, count: 1, keys: ["i"], shape: null });
    set(ed, {
      start: ed.cursor, moveOrigin: s.moveOrigin && !(ed.cursor.col > s.origin.col && !s.unsaved), moved: false, unsaved: false, count: 1, want: null, typed: [], over: [],
      lead: { register: null, count: 1, keys: ["i"], shape: null }, opened: "i",
    });
  } else if (s.unsaved) {
    saveCursorLine(ed);
    set(ed, { unsaved: false });
  }
}

/** One key in Insert or Replace mode. */
export function insertKey(ed: Ed, key: VimKey): void {
  let s = now(ed);
  if (s.moveOrigin && s.origin !== s.start) set(ed, { origin: s.start });
  s = now(ed);
  if (s.asks) {
    if (key === "<C-r>" && s.asks === "name") {
      set(ed, { asks: "as it is" });
      return;
    }
    set(ed, { asks: "" });
    if (key === "<Esc>" || key === "<C-c>") return;
    event(ed, "<C-r>", key);
    insertRegister(ed, key, s.asks === "as it is");
    return;
  }
  if (isTextKey(key)) {
    ready(ed);
    insertPiece(ed, key);
    note(ed, key);
    if (key === " ") ed.spaced = true;
    return;
  }
  if (key === "<C-r>") {
    set(ed, { asks: "name" });
    return;
  }
  const canonical = key === "<C-j>" ? "<CR>" : key;
  switch (canonical) {
    case "<Esc>":
    case "<C-c>":
    case "<C-o>":
      event(ed, key);
      endInsert(ed, canonical);
      return;
    case "<CR>":
      ed.spaced = false;
      event(ed, canonical);
      ready(ed);
      if (now(ed).replace) set(ed, { over: [...now(ed).over, "\n"] });
      openLine(ed, true, true);
      note(ed, "<CR>");
      return;
    case "<Tab>":
    case "<C-i>": {
      event(ed, "<Tab>");
      ready(ed);
      const cell = cellsAt(curLine(ed), ed.cursor.col).start;
      const n = TAB_STOP - (cell % TAB_STOP);
      insertPiece(ed, " ");
      for (let i = 1; i < n; i++) insertPiece(ed, " ", true);
      note(ed, "<Tab>");
      ed.spaced = false;
      return;
    }
    case "<BS>":
    case "<C-w>":
    case "<C-u>":
      event(ed, canonical);
      // Vim's defaults let Ctrl-u be undone on its own.
      if (canonical === "<C-u>" && ed.run.dots === 0) {
        closeStep(ed);
        set(ed, { unsaved: true, moveOrigin: false, start: ed.cursor });
      }
      if (backspace(ed, canonical)) note(ed, canonical);
      if (canonical === "<C-u>") ed.spaced = false;
      return;
    case "<Del>":
      event(ed, canonical);
      deleteUnder(ed);
      return;
    case "<C-t>":
    case "<C-d>":
      event(ed, canonical);
      ed.spaced = false;
      indentBy(ed, canonical);
      return;
    case "<Left>":
    case "<Right>":
    case "<Up>":
    case "<Down>":
    case "<Home>":
    case "<End>":
      event(ed, canonical);
      arrow(ed, canonical);
      return;
    default:
      ed.run.unknown = true;
      refuse(ed);
      if (ed.run.dots === 0) {
        ed.run.events.push({
          type: "command", keys: [key], typed: 0, mode: ed.mode, register: null, count: null, operator: null, name: key, arg: null, failed: true, unknown: true, changed: false,
          from: ed.cursor, to: ed.cursor, replayed: !ed.run.typed,
        });
      }
  }
}

function event(ed: Ed, key: VimKey, arg: string | null = null): void {
  emit(ed, { type: "insert-key", key, arg, replayed: !ed.run.typed });
}

/** Puts one character in, or over the one that is there. `beside`: in Replace mode too, beside it. */
function insertPiece(ed: Ed, ch: string, beside = false): void {
  const s = now(ed);
  const { line, col } = ed.cursor;
  const text = curLine(ed);
  const old = s.replace && !beside ? charAt(text, col) : "";
  changeLine(ed, line, slice(text, 0, col) + ch + slice(text, col + (old === "" ? 0 : 1)), col);
  ed.cursor = { line, col: col + 1 };
  ed.wantOld = true;
  if (s.replace) set(ed, { over: [...s.over, old], indented: s.indented && beside });
  else if (s.indented && !beside) set(ed, { indented: false });
}

/** Opens a line below or above. While typing, what stands behind the cursor goes along. */
export function openLine(ed: Ed, forward: boolean, typing: boolean): boolean {
  const { line, col } = ed.cursor;
  const text = curLine(ed);
  const { autoindent } = ed.options;
  forgetU(ed);
  const head = typing ? slice(text, 0, col) : text;
  let tail = typing ? slice(text, col) : "";
  const lead = autoindent ? spaces(width(head.slice(0, indentLen(head)))) : "";
  if (autoindent) {
    const blanks = tail.slice(0, indentLen(tail));
    tail = tail.slice(blanks.length);
    const s = ed.session;
    if (typing && s?.replace) {
      const over = [...s.over];
      over[over.length - 1] += blanks;
      set(ed, { over: [...over, ...Array.from(lead, () => "")] });
    }
  }
  const at = forward ? line + 1 : line;
  addLines(ed, at, [lead + tail]);
  shiftMarks(ed, at, Infinity, 1, 0);
  if (typing) {
    putLine(ed, line, ed.session?.indented ? head.replace(/[ \t]+$/, "") : head);
    noteChange(ed, line, col);
  } else noteChange(ed, at, 0);
  ed.cursor = { line: at, col: lead.length };
  if (typing) set(ed, { indented: autoindent });
  ed.wantOld = true;
  return autoindent;
}

// ---------------------------------------------------------------- deleting while typing

/** Backspace, Ctrl-w and Ctrl-u. False when there was nothing to delete. */
function backspace(ed: Ed, key: "<BS>" | "<C-w>" | "<C-u>"): boolean {
  if ((ed.lines.length === 1 && ed.lines[0] === "") || (ed.cursor.line === 0 && ed.cursor.col === 0)) return false;
  ready(ed);
  if (ed.cursor.col === 0) joinBack(ed);
  else {
    const line = curLine(ed);
    const c = chars(line);
    const least = key === "<C-u>" && ed.options.autoindent && indentLen(line) < ed.cursor.col ? indentLen(line) : 0;
    const last = c[ed.cursor.col - 1];
    if (key === "<BS>" && (last === "\t" || (last === " " && !ed.spaced))) backToStop(ed);
    else backOver(ed, key, least);
  }
  const s = now(ed);
  const change: Partial<Session> = {};
  if (ed.cursor.col <= 1) change.indented = false;
  if (ed.cursor.line === s.origin.line && ed.cursor.col < s.origin.col) change.origin = { line: s.origin.line, col: ed.cursor.col };
  set(ed, change);
  ed.wantOld = true;
  return true;
}

/** Backspace among blanks goes back to the last tab stop. */
function backToStop(ed: Ed): void {
  ed.spaced = false;
  const cellNow = () => cellsAt(curLine(ed), ed.cursor.col).start;
  const goal = Math.floor((cellNow() - 1) / TAB_STOP) * TAB_STOP;
  while (cellNow() > goal && ed.cursor.col > 0 && isBlank(charAt(curLine(ed), ed.cursor.col - 1))) {
    ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
    const s = now(ed);
    if (!s.replace) cutChars(ed, ed.cursor.col, 1, false);
    else if (ed.cursor.line !== s.start.line || ed.cursor.col >= s.start.col) putBack(ed);
  }
  while (cellNow() < goal) insertPiece(ed, " ", true);
}

function backOver(ed: Ed, key: "<BS>" | "<C-w>" | "<C-u>", least: number): void {
  let inWord: boolean | null = null;
  let kind = charClass(curChar(ed));
  do {
    ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
    const ch = curChar(ed);
    const was = kind;
    kind = charClass(ch);
    if (key === "<C-w>") {
      if (inWord === null) {
        if (!isBlank(ch)) inWord = isWordChar(ch);
      } else if (isBlank(ch) || isWordChar(ch) !== inWord || was !== kind) {
        ed.cursor = { line: ed.cursor.line, col: ed.cursor.col + 1 };
        return;
      }
    }
    if (now(ed).replace) putBack(ed);
    else cutChars(ed, ed.cursor.col, 1, false);
    if (key === "<BS>") return;
  } while (ed.cursor.col > least && !(ed.cursor.line === now(ed).origin.line && ed.cursor.col === now(ed).origin.col));
}

/** In Replace mode Backspace brings back what was there. */
function putBack(ed: Ed): void {
  const s = now(ed);
  if (s.over.length === 0) return;
  const old = s.over[s.over.length - 1];
  set(ed, { over: s.over.slice(0, -1) });
  const { line, col } = ed.cursor;
  const text = curLine(ed);
  changeLine(ed, line, slice(text, 0, col) + old + slice(text, col + 1), col);
}

/** Backspace at the start of a line joins it to the one above. */
function joinBack(ed: Ed): void {
  const s = now(ed);
  const { line } = ed.cursor;
  const start = s.start.line;
  if (line === start) {
    save(ed, line - 1, 2);
    set(ed, { start: { line: line - 1, col: len(lineAt(ed, line - 1)) } });
  }
  const above = len(lineAt(ed, line - 1));
  let old: string | null = null;
  if (s.replace && s.over.length > 0) {
    old = s.over[s.over.length - 1];
    set(ed, { over: s.over.slice(0, -1) });
  }
  if (!s.replace || line > start) {
    joinPlain(ed, line - 1);
    if (old && old.length > 1) {
      const text = lineAt(ed, line - 1);
      putLine(ed, line - 1, slice(text, 0, above) + old.slice(1) + slice(text, above));
    }
  }
  ed.cursor = { line: line - 1, col: above };
  set(ed, { indented: false });
}

function deleteUnder(ed: Ed): void {
  ready(ed);
  const { line, col } = ed.cursor;
  if (curChar(ed) !== "") cutChars(ed, col, 1, false);
  else if (line < lastLine(ed)) {
    save(ed, line, 2);
    joinPlain(ed, line);
  }
  ed.cursor = { line, col };
  ed.wantOld = true;
  set(ed, { indented: false });
  note(ed, "<Del>");
}

/** In Replace mode Backspace has to know of the blanks that Ctrl-t put in front of the cursor, or Ctrl-d took away. */
function overIndent(ed: Ed, more: number): void {
  const over = [...now(ed).over];
  for (let i = 0; i < more; i++) over.push("");
  for (let i = more; i < 0 && over.length > 0; i++) {
    const old = over.pop() as string;
    if (over.length > 0) over[over.length - 1] += old;
  }
  set(ed, { over });
}

/** Ctrl-t and Ctrl-d: one step of indent more or less, with the cursor kept on its character. */
function indentBy(ed: Ed, key: "<C-t>" | "<C-d>"): void {
  ready(ed);
  const s = now(ed);
  const last = s.typed[s.typed.length - 1];
  const { line } = ed.cursor;
  const step = ed.options.shiftwidth;
  let none = false;
  if (key === "<C-d>" && (last === "0" || last === "^") && ed.cursor.col > 0) {
    ed.cursor = { line, col: ed.cursor.col - 1 };
    cutChars(ed, ed.cursor.col, 1, false);
    none = true;
  }
  note(ed, key);
  const text = curLine(ed);
  const blanks = indentLen(text);
  const wide = width(text.slice(0, blanks));
  const steps = Math.floor(wide / step);
  const goal = none ? 0 : key === "<C-t>" ? (steps + 1) * step : Math.max(0, wide % step === 0 ? steps - 1 : steps) * step;
  const next = withIndent(text, goal);
  const less = blanks - goal;
  const inText = ed.cursor.col >= blanks;
  const col = inText ? ed.cursor.col - less : Math.max(0, goal - (wide - cellsAt(text, ed.cursor.col).start));
  if (next !== text) changeLine(ed, line, next, 0);
  if (s.start.line === line && s.start.col !== 0) {
    const gone = ed.cursor.col > blanks ? less : Infinity;
    set(ed, { start: { line, col: s.start.col <= gone ? 0 : s.start.col - gone } });
  }
  if (s.replace && ed.cursor.col <= blanks) overIndent(ed, col - ed.cursor.col);
  ed.cursor = { line, col };
  ed.wantOld = true;
  if (s.indented && !isEmptyOrBlank(next)) set(ed, { indented: false });
}

// ---------------------------------------------------------------- registers and arrows

/** Plays keys as if they were typed, without events. Gives how many of them there was a use for. */
function stuff(ed: Ed, keys: readonly VimKey[]): number {
  let used = 0;
  ed.run.dots += 1;
  while (used < keys.length && ed.session !== null) {
    insertKey(ed, keys[used]);
    used += 1;
    showCursor(ed);
  }
  ed.run.dots -= 1;
  return used;
}

/** `asItIs`: codes in the text are characters too, and do nothing (Ctrl-r Ctrl-r). */
function insertRegister(ed: Ed, name: string, asItIs: boolean): void {
  if (name === "=" || /^<C-/.test(name)) {
    refuse(ed);
    return;
  }
  const slot = canRead(name) ? readRegister(ed, name) : null;
  if (!slot) return;
  mayGrow(ed, slot.text.length);
  ed.spaced = false;
  if (name === "-" && slot.kind === "char") {
    ready(ed);
    const { line, col } = ed.cursor;
    const text = curLine(ed);
    changeLine(ed, line, slice(text, 0, col) + slot.text + slice(text, col + (now(ed).replace ? len(slot.text) : 0)), col);
    ed.cursor = { line, col: col + len(slot.text) };
    ed.wantOld = true;
    set(ed, { typed: [...now(ed).typed, "<C-r>", "-"] });
    return;
  }
  const text = slot.text + (slot.kind === "line" ? "\n" : "");
  const keys = asItIs ? [...text].map((ch) => (ch === "\n" ? "<CR>" : ch)) : keysOf(text);
  const rest = keys.slice(stuff(ed, keys));
  // An Esc in the text ends the typing, and what stands behind it are commands.
  if (rest.length > 0 && ed.run.dots === 0) ed.run.frames.push({ keys: rest, at: 0, left: 1 });
}

function arrow(ed: Ed, key: string): void {
  const { line, col } = ed.cursor;
  const size = len(curLine(ed));
  const end = ed.cursor;
  if (key === "<Left>") {
    if (col === 0) return;
    ed.cursor = { line, col: col - 1 };
    ed.wantOld = true;
  } else if (key === "<Right>") {
    if (col >= size) return;
    ed.cursor = { line, col: col + 1 };
    ed.wantOld = true;
  } else if (key === "<Home>") {
    ed.cursor = { line, col: 0 };
    ed.want = 0;
    ed.wantOld = false;
  } else if (key === "<End>") {
    ed.cursor = { line, col: size };
    ed.want = END;
    ed.wantOld = false;
  } else {
    const to = line + (key === "<Up>" ? -1 : 1);
    if (to < 0 || to > lastLine(ed)) return;
    // With a count, Vim still goes by the column from before the command.
    if (!now(ed).moved && now(ed).want !== null) {
      ed.want = now(ed).want as number;
      ed.wantOld = false;
    }
    toCell(ed, to, wanted(ed));
  }
  if (!now(ed).moved) stop(ed, end, false);
  set(ed, { moved: true });
  ed.spaced = false;
}

/** Ends one insertion: the dot, the `.` register and the marks learn of it, and an unused indent goes away. */
function stop(ed: Ed, end: Ed["cursor"], esc: boolean): void {
  const s = now(ed);
  ed.dot = { ...s.lead, keys: [...s.lead.keys, ...s.typed, "<Esc>"] };
  const text = s.typed.map((key) => (key === "<CR>" ? "\n" : codeOf(key))).join("");
  ed.registers = { ...ed.registers, ".": { text, kind: "char" } };
  if (s.indented && (esc || ed.cursor.line !== end.line) && end.line <= lastLine(ed)) {
    const line = lineAt(ed, end.line);
    const c = chars(line);
    let to = Math.min(end.col, c.length);
    if (to >= c.length) {
      while (to > 0 && isBlank(c[to - 1])) to -= 1;
      if (to < c.length) {
        changeLine(ed, end.line, slice(line, 0, to), to);
        if (ed.cursor.line === end.line) ed.cursor = { line: end.line, col: to };
      }
    }
  }
  setMark(ed, "[", s.start);
  setMark(ed, "]", end);
  set(ed, { indented: false, over: [], ended: { start: s.start, origin: s.origin, end } });
}

/** Esc, Ctrl-c, and Ctrl-o for one Normal command. */
function endInsert(ed: Ed, key: "<Esc>" | "<C-c>" | "<C-o>"): void {
  const aside = key === "<C-o>";
  const { moved } = now(ed);
  if (aside) {
    if (!moved) ed.wantOld = true;
    wanted(ed);
  }
  const atEnd = curChar(ed) === "" ? ed.cursor.line : null;
  let { col } = ed.cursor;
  let cell = 0;
  if (!moved) {
    const { count, typed, opened } = now(ed);
    if (count > 1 && !aside && key !== "<C-c>") {
      const keys: readonly VimKey[] = opened === "o" || opened === "O" ? ["<CR>", ...typed] : typed;
      mayGrow(ed, (count - 1) * keys.length);
      for (let i = 1; i < count && ed.session; i++) stuff(ed, keys);
      set(ed, { typed });
    }
    col = ed.cursor.col;
    cell = cellsAt(curLine(ed), col).start;
    stop(ed, ed.cursor, true);
  }
  const s = now(ed);
  const same = col === ed.cursor.col;
  if (!aside && !same) {
    // The indent went away, but j and k still go by the column behind it.
    ed.want = cell;
    ed.wantOld = false;
  } else if (!aside) ed.wantOld = true;
  setMark(ed, "^", ed.cursor);
  if (ed.cursor.col !== 0 && (!aside || curChar(ed) === "")) ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
  const { open } = ed;
  ed.mode = aside ? "insert-normal" : "normal";
  ed.session = null;
  if (s.block && key !== "<C-c>") finishBlockInsert(ed, s);
  if (aside) {
    if (!moved && s.count > 1) ed.wantOld = true;
    ed.aside = { open, replace: s.replace, atEnd, moved };
    ed.open = null;
  }
}
