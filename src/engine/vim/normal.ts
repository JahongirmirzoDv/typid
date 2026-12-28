/** What each command of Normal and Visual mode does. */
import { cellsAt, len } from "./text";
import { REFUSED_OPERATORS, type Command } from "./command";
import { cutChars, join, replaceChars, stepOn, swapCase } from "./edits";
import { runLine } from "./ex";
import { openLine, startInsert } from "./insert";
import { argChar, down, move } from "./motions";
import { breakLine, countUnder, dotFor, operate, putCommand, regionOfSelection } from "./operate";
import { canRead, canWrite, codeOf, keysOf, readRegister } from "./registers";
import { changePlace, fullPage, halfPage, jump, placeLine, scrollLines } from "./scroll";
import {
  END, beep, curLine, fixCursor, isVisual, lastLine, lineAt, refuse, remember, setMark, toCell, toFirstText, wanted, type Dot, type Ed, type VisualMode,
} from "./state";
import type { CommandEvent, Pos, VimKey } from "./types";
import { save, undoLine, undoSteps } from "./undo";

export type Told = Partial<Pick<CommandEvent, "name" | "operator" | "arg" | "failed">>;

/** x and its like are short for an operator and a move. */
const SHORT: Readonly<Record<string, readonly [op: string, move: string]>> = {
  x: ["d", "l"], "<Del>": ["d", "l"], X: ["d", "h"], D: ["d", "$"], C: ["c", "$"], s: ["c", "l"], S: ["c", "line"], Y: ["y", "line"],
};
/** The same keys on a selection, and the others that act on one. */
const ON_SELECTION: Readonly<Record<string, string>> = {
  d: "d", x: "d", X: "d", D: "d", "<Del>": "d", c: "c", s: "c", C: "c", S: "c", R: "c", y: "y", Y: "y", u: "gu", U: "gU", "~": "g~", gu: "gu", gU: "gU", "g~": "g~", r: "r", J: "J", gJ: "gJ",
  ">": ">", "<": "<", I: "I", A: "A", "<C-a>": "<C-a>", "<C-x>": "<C-x>", "g<C-a>": "g<C-a>", "g<C-x>": "g<C-x>",
};
const PUTS = new Set(["p", "P", "gp", "gP", "]p", "[p", "]P", "[P"]);
/** Commands that Vim does not take while something is selected. */
const NOT_VISUAL = new Set(["&", ".", "<C-r>", "<C-o>", "<C-i>", "ZZ", "ZQ", "g;", "g,", "g&"]);

export function endVisual(ed: Ed, keepWant = false): void {
  ed.selected = { mode: ed.mode as VisualMode, start: ed.anchor ?? ed.cursor, end: ed.cursor, want: wanted(ed) };
  ed.mode = "normal";
  ed.anchor = null;
  if (ed.cursor.col > 0 && ed.cursor.col >= len(curLine(ed)) && ed.aside === null) ed.cursor = { line: ed.cursor.line, col: ed.cursor.col - 1 };
  if (!keepWant) ed.wantOld = true;
}

function overMove(ed: Ed, op: string, cmd: Command): void {
  const span = move(ed, cmd);
  if (span) operate(ed, op, cmd, span);
}

/** Does the command. What it gives back changes the event. */
export function execute(ed: Ed, cmd: Command): Told {
  // d`a without a mark a: Vim then files the next small delete under "1 too. <Del> clears that first, x does not.
  if (cmd.name === "<Del>") ed.markFailed = false;
  const odd = ed.markFailed;
  const told = perform(ed, cmd);
  if (odd) ed.markFailed = false;
  return told;
}

function perform(ed: Ed, cmd: Command): Told {
  const { name } = cmd;
  const selecting = isVisual(ed.mode);
  if (cmd.bad === "cancel") {
    if (cmd.arg !== null && "fFtT".includes(cmd.arg)) ed.find = { ch: "<Esc>", forward: cmd.arg === "f" || cmd.arg === "t", till: cmd.arg === "t" || cmd.arg === "T" };
    if (selecting && cmd.arg === null) endVisual(ed);
    return { arg: null, operator: null };
  }
  if (cmd.bad === "unknown") {
    refuse(ed);
    return {};
  }
  if (cmd.bad === "beep") {
    beep(ed);
    // "dgI" deletes nothing, but the cursor has gone there.
    if (name === "gI") ed.cursor = { line: ed.cursor.line, col: 0 };
    if (name === "gi") ed.cursor = lastTyped(ed) ?? ed.cursor;
    if (name === "gI" || name === "gi") ed.wantOld = true;
    // "da2": there is no such object, but Vim has looked for it.
    if (/^[ia]./.test(name)) ed.wantOld = true;
    return {};
  }
  if (name === "<Esc>") {
    if (selecting) endVisual(ed);
    // Only a beep: a macro goes on after it.
    else ed.run.failed = true;
    return {};
  }
  if (cmd.operator !== null) {
    if (REFUSED_OPERATORS.has(cmd.operator)) {
      refuse(ed);
      return {};
    }
    overMove(ed, cmd.operator, cmd);
    return {};
  }
  if (selecting) {
    if (NOT_VISUAL.has(name)) {
      beep(ed);
      return {};
    }
    const op = ON_SELECTION[name];
    if (op) {
      onSelection(ed, op, cmd);
      return { name: "selection", operator: op };
    }
    if (PUTS.has(name)) {
      putCommand(ed, cmd);
      return { name: "selection", operator: name };
    }
    if (name === "gI" || name === "gi") {
      // On a selection they take the cursor there and beep.
      ed.cursor = name === "gI" ? { line: ed.cursor.line, col: 0 } : lastTyped(ed) ?? ed.cursor;
      ed.wantOld = true;
      beep(ed);
      return {};
    }
    if (name === "o" || name === "O") {
      swapEnds(ed, name === "O");
      return {};
    }
  }
  return plain(ed, cmd) ?? {};
}

/** Keys that stand for no character: r cannot put them in the text. */
const NO_CHARACTER = /^<(?:BS|Del|Up|Down|Left|Right|Home|End)>$/;

function onSelection(ed: Ed, op: string, cmd: Command): void {
  if (op === "r" && NO_CHARACTER.test(cmd.arg ?? "")) beep(ed);
  else operate(ed, op, cmd, null);
}

function swapEnds(ed: Ed, across: boolean): void {
  const anchor = ed.anchor ?? ed.cursor;
  const old = ed.cursor;
  if (!across || ed.mode !== "visual-block") {
    ed.anchor = old;
    ed.cursor = anchor;
    ed.wantOld = true;
    return;
  }
  const a = cellsAt(lineAt(ed, old.line), old.col);
  const b = cellsAt(lineAt(ed, anchor.line), anchor.col);
  const left = Math.min(a.start, b.start);
  const right = Math.max(a.end, b.end);
  const put = (anchorCell: number, cursorCell: number) => {
    toCell(ed, anchor.line, anchorCell);
    ed.anchor = ed.cursor;
    toCell(ed, old.line, cursorCell);
    ed.want = cursorCell;
    ed.wantOld = false;
  };
  put(left, right);
  if (ed.cursor.col === old.col) put(right, left);
}

function plain(ed: Ed, cmd: Command): Told | void {
  const { name } = cmd;
  const n = cmd.count ?? 1;
  const short = SHORT[name];
  if (short) {
    // Vim forgets the register in front of <Del>.
    overMove(ed, short[0], { ...cmd, register: name === "<Del>" ? null : cmd.register, operator: short[0], name: short[1] });
    return;
  }
  if (PUTS.has(name)) return void putCommand(ed, cmd);
  switch (name) {
    case "i":
    case "a":
    case "I":
    case "A":
    case "gI":
    case "gi":
      return insert(ed, cmd);
    case "R":
      return startInsert(ed, "R", dotFor(cmd), { count: n, replace: true, want: n > 1 ? wanted(ed) : null });
    case "o":
    case "O": {
      const want = n > 1 ? wanted(ed) : null;
      save(ed, ed.cursor.line + (name === "o" ? 1 : 0), 0);
      const indented = openLine(ed, name === "o", false);
      return startInsert(ed, name, dotFor(cmd), { count: n, indented, want });
    }
    case "r":
      return replace(ed, cmd);
    case "~":
      if (curLine(ed) !== "") remember(ed, dotFor(cmd));
      swapCase(ed, n);
      return;
    case "J":
    case "gJ": {
      let lines = Math.max(2, n);
      if (ed.cursor.line + lines - 1 > lastLine(ed)) {
        if (lines <= 2) return void beep(ed);
        lines = lastLine(ed) - ed.cursor.line + 1;
      }
      remember(ed, dotFor({ ...cmd, count: lines }));
      join(ed, lines, name === "J");
      return;
    }
    case "<C-a>":
    case "<C-x>":
      countUnder(ed, cmd);
      return;
    case "u":
    case "<C-r>":
      ed.wantOld = true;
      undoSteps(ed, n, name === "u");
      return;
    case "U":
      ed.wantOld = true;
      undoLine(ed);
      return;
    case ".":
      repeat(ed, cmd.count, cmd.register);
      return;
    // Neither of the two is for the dot, in Vim either.
    case "&":
      runLine(ed, cmd.count === null ? "s" : n > 1 ? `.,.+${n - 1}s` : ".s");
      return;
    case "g&":
      runLine(ed, "%s//~/&");
      return;
    case "v":
    case "V":
    case "<C-v>":
      startVisual(ed, name === "v" ? "visual" : name === "V" ? "visual-line" : "visual-block", cmd.count);
      return;
    case "gv":
      reselect(ed);
      return;
    case "m":
      return mark(ed, cmd.arg ?? "");
    case "q":
      return record(ed, cmd.arg);
    case "@":
      return play(ed, cmd.arg ?? "", n);
    case "ZZ":
    case "ZQ":
      runLine(ed, name === "ZZ" ? "x" : "q!");
      return;
    case "<C-d>":
    case "<C-u>":
      halfPage(ed, name === "<C-d>", cmd.count);
      return;
    case "<C-f>":
    case "<C-b>":
      fullPage(ed, name === "<C-f>", n);
      return;
    case "<C-e>":
    case "<C-y>":
      scrollLines(ed, name === "<C-e>" ? n : -n);
      return;
    case "zz":
    case "zt":
    case "zb":
    case "z<CR>":
    case "z.":
    case "z-":
      placeLine(ed, name, cmd.count);
      return;
    case "<C-g>":
      if (isVisual(ed.mode)) return void refuse(ed);
      ed.message = `${ed.modified ? "[Modified] " : ""}line ${ed.cursor.line + 1} of ${ed.lines.length} --${Math.floor(((ed.cursor.line + 1) * 100) / ed.lines.length)}%-- col ${ed.cursor.col + 1}`;
      return;
    case "<C-o>":
    case "<C-i>":
      jump(ed, name === "<C-o>" ? -n : n);
      return;
    case "g;":
    case "g,":
      changePlace(ed, name === "g;" ? -n : n);
      return;
    default:
      move(ed, cmd);
  }
}

function insert(ed: Ed, cmd: Command): void {
  const { line } = ed.cursor;
  const size = len(curLine(ed));
  const n = cmd.count ?? 1;
  const want = n > 1 ? wanted(ed) : null;
  let lead: Dot = dotFor(cmd);
  switch (cmd.name) {
    case "a":
      stepOn(ed);
      ed.wantOld = true;
      break;
    case "A":
      ed.cursor = { line, col: size };
      ed.wantOld = true;
      break;
    case "I":
      toFirstText(ed, line, false);
      break;
    case "gI":
      ed.cursor = { line, col: 0 };
      ed.wantOld = true;
      break;
    case "gi": {
      const place = lastTyped(ed);
      if (place) {
        ed.cursor = place;
        ed.wantOld = true;
      }
      lead = { ...lead, keys: ["i"] };
    }
  }
  startInsert(ed, cmd.name, lead, { count: n, want });
}

/** Where Insert mode was left last. */
function lastTyped(ed: Ed): Pos | null {
  const place = ed.marks["^"];
  if (!place) return null;
  const line = Math.min(place.line, lastLine(ed));
  return { line, col: Math.min(place.col, len(lineAt(ed, line))) };
}

function replace(ed: Ed, cmd: Command): void {
  const n = cmd.count ?? 1;
  const arg = cmd.arg ?? "";
  if (NO_CHARACTER.test(arg)) return void beep(ed);
  if (len(curLine(ed)) - ed.cursor.col < n) return void beep(ed);
  const lead = dotFor({ ...cmd, count: n });
  if (arg === "<CR>" || arg === "<C-j>") {
    breakLine(ed, cmd, (count) => cutChars(ed, ed.cursor.col, count, false));
    startInsert(ed, "r", lead, { indented: ed.options.autoindent });
    ed.run.dots += 1;
    ed.run.feed(ed, "<Esc>");
    ed.run.dots -= 1;
    ed.dot = lead;
    return;
  }
  if (arg === "<C-e>" || arg === "<C-y>") return void refuse(ed);
  if (arg === "<Tab>") {
    // Vim types it over: the blanks up to the next stop.
    startInsert(ed, "R", lead, { count: n, replace: true });
    ed.run.dots += 1;
    ed.run.feed(ed, "<Tab>");
    ed.run.feed(ed, "<Esc>");
    ed.run.dots -= 1;
    return;
  }
  remember(ed, lead);
  replaceChars(ed, argChar(arg), n);
  ed.registers = { ...ed.registers, ".": { text: argChar(arg), kind: "char" } };
}

function startVisual(ed: Ed, mode: VisualMode, count: number | null): void {
  if (isVisual(ed.mode)) {
    if (ed.mode === mode) endVisual(ed, true);
    else ed.mode = mode;
    return;
  }
  const { shape } = ed;
  const anchor = ed.cursor;
  wanted(ed);
  ed.anchor = anchor;
  ed.mode = mode;
  if (count === null) return;
  if (!shape) {
    // Without an earlier selection a count takes that many characters or lines.
    if (count > 1) {
      if (mode === "visual-line") down(ed, count - 1);
      else move(ed, { register: null, count: count - 1, operator: null, force: "", name: "l", arg: null, bad: "" });
    }
    return;
  }
  if (shape.mode !== "visual" || shape.lines > 1) {
    ed.cursor = { line: Math.min(lastLine(ed), anchor.line + shape.lines * count - 1), col: anchor.col };
    fixCursor(ed);
  }
  ed.mode = shape.mode;
  const here = cellsAt(lineAt(ed, anchor.line), anchor.col).start;
  if (shape.mode === "visual") {
    ed.want = shape.lines <= 1 ? here + shape.cells * count - 1 : shape.cells;
    ed.wantOld = false;
    toCell(ed, ed.cursor.line, ed.want);
  }
  if (shape.cells === END) {
    ed.want = END;
    ed.wantOld = false;
    toCell(ed, ed.cursor.line, END);
  } else if (shape.mode === "visual-block") {
    ed.want = here + shape.cells * count - 1;
    ed.wantOld = false;
    toCell(ed, ed.cursor.line, ed.want);
  } else ed.wantOld = true;
}

/** gv. In Visual mode it changes places with the selection before. */
function reselect(ed: Ed): void {
  const old = ed.selected;
  if (!old || old.start.line > lastLine(ed)) return void beep(ed);
  if (isVisual(ed.mode)) ed.selected = { mode: ed.mode, start: ed.anchor ?? ed.cursor, end: ed.cursor, want: wanted(ed) };
  ed.mode = old.mode;
  const fit = (pos: Ed["cursor"]) => {
    const line = Math.min(pos.line, lastLine(ed));
    return { line, col: Math.max(0, Math.min(pos.col, len(lineAt(ed, line)))) };
  };
  ed.anchor = fit(old.start);
  ed.cursor = fit(old.end);
  ed.want = old.want;
  ed.wantOld = false;
}

function mark(ed: Ed, name: string): void {
  if (/^[A-Z<>]$/.test(name)) return void refuse(ed);
  if (!/^[a-z'`[\]]$/.test(name)) return void beep(ed);
  if (name === "'" || name === "`") {
    ed.before = null;
    setMark(ed, "`", ed.cursor);
  } else setMark(ed, name, ed.cursor);
}

/** q: starts and stops a recording. */
function record(ed: Ed, name: string | null): void {
  if (ed.recording !== null) {
    const text = ed.recorded.slice(0, -1).map(codeOf).join("");
    const to = ed.recording === '"' ? "0" : ed.recording.toLowerCase();
    const old = ed.registers[to];
    const adds = /[A-Z]/.test(ed.recording) && old !== undefined;
    ed.registers = { ...ed.registers, [to]: adds ? { ...old, text: old.text + text } : { text, kind: "char" } };
    if (ed.unnamed === to) ed.registers = { ...ed.registers, '"': ed.registers[to] };
    ed.recording = null;
    ed.recorded = [];
    return;
  }
  // While a recording plays, q does nothing.
  if (name === null) return;
  if (!/^[a-zA-Z0-9"]$/.test(name)) return void beep(ed);
  ed.recording = name;
  ed.recorded = [];
}

/** @: plays a register, `count` times. */
function play(ed: Ed, name: string, count: number): void {
  const from = name === "@" ? ed.lastMacro : name === "*" ? "+" : name;
  if (from === null || !canRead(from)) return void beep(ed, name === "@" ? "E748: No previously used register" : undefined);
  const slot = readRegister(ed, from);
  if (from === ":") {
    if (!slot) return void beep(ed, "E30: No previous command line");
  } else if (canWrite(from) || from === ".") ed.lastMacro = from.toLowerCase();
  if (from === ":") ed.lastMacro = ":";
  if (from === "_") return;
  if (!slot) return void beep(ed);
  const keys: VimKey[] = from === ":" ? [":", ...slot.text, "<CR>"] : keysOf(slot.text + (slot.kind === "line" ? "\n" : ""));
  if (keys.length > 0) ed.run.frames.push({ keys, at: 0, left: count });
}

/** The dot. */
function repeat(ed: Ed, count: number | null, named: string | null): void {
  const dot = ed.aside && !ed.aside.moved ? ed.dotBefore : ed.dot;
  if (!dot) return void beep(ed);
  const { open, buf, run, aside } = ed;
  const { frames } = run;
  const register = dot.register === null ? named : /^[1-8]$/.test(dot.register) ? String(Number(dot.register) + 1) : dot.register;
  const n = count ?? dot.count;
  const keys: VimKey[] = [...(register === null ? [] : ['"', register]), ...(n > 0 ? String(n) : ""), ...dot.keys];
  if (dot.shape) {
    ed.mode = dot.shape.mode;
    ed.anchor = ed.cursor;
    run.again = dot.shape;
  }
  ed.open = null;
  ed.buf = [];
  run.frames = [];
  run.dots += 1;
  let failed = false;
  for (const key of keys) {
    run.feed(ed, key);
    failed = run.failed;
    if (failed) break;
  }
  run.dots -= 1;
  run.again = null;
  run.frames = failed ? [] : frames;
  if (failed) frames.length = 0;
  run.failed = failed;
  ed.open = open;
  ed.buf = buf;
  ed.aside = aside;
}

/** ":" on a selection: Visual mode ends, and the cursor goes to its start. */
export function leaveSelection(ed: Ed, cmd: Command): void {
  regionOfSelection(ed, ":", cmd);
  fixCursor(ed);
  ed.wantOld = true;
}
