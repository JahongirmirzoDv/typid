/** One key: which mode takes it, what is played after it, and the events that tell of it. */
import { readCommand, type Command } from "./command";
import { runLine } from "./ex";
import { insertKey, resumeInsert } from "./insert";
import { isTextKey } from "./keys";
import { selectedEnds } from "./motions";
import { execute, leaveSelection, type Told } from "./normal";
import { canRead, keysOf, readRegister } from "./registers";
import { showCursor } from "./scroll";
import { END, TooMuch, fixCursor, isVisual, newRun, refuse, settleJump, type Ed, type Open } from "./state";
import { MAX_REPLAYED, type CommandEvent, type Pressed, type VimKey, type VimState } from "./types";
import { closeStep } from "./undo";

const TOO_MUCH = "That would never end, so it was stopped.";

const isTyping = (ed: Ed): boolean => ed.mode === "insert" || ed.mode === "replace";
const isAsking = (ed: Ed): boolean => ed.mode === "command" || ed.mode === "search";

/** Characters that are keys with a name. */
const AS_KEYS: Readonly<Record<string, VimKey>> = { "\t": "<Tab>", "\n": "<CR>", "\r": "<CR>", "\b": "<BS>", "\u001b": "<Esc>" };

/** Text typed, as against keys that command. Backspace takes typed text back, so it goes with it. */
const isTyped = (key: VimKey): boolean => isTextKey(key) || key === "<CR>" || key === "<Tab>" || key === "<BS>" || key === "<Del>";

/** Takes a state and one key and gives the next state. The state given is never changed. */
export function press(state: VimState, typed: VimKey): Pressed {
  const key = AS_KEYS[typed] ?? typed;
  const ed = { ...(state as unknown as Ed), message: "", output: [], run: newRun(feed, play) };
  try {
    if (ed.recording !== null) ed.recorded = [...ed.recorded, key];
    feed(ed, key);
    ed.run.typed = false;
    const { macro } = ed.run;
    pump(ed);
    if (macro) endMacro(ed, macro);
  } catch (e) {
    if (!(e instanceof TooMuch)) throw e;
    return tooMuch(state as unknown as Ed, key);
  }
  if (state.mode !== ed.mode) ed.run.events.push({ type: "mode", from: state.mode, to: ed.mode });
  const { events } = ed.run;
  return { state: settle(ed), events };
}

/** Fills in what a page reads and the machine itself does not need. */
function settle(ed: Ed): VimState {
  const { run: _run, ...rest } = ed;
  void _run;
  const visual = isVisual(ed.mode);
  rest.pending = ed.session?.asks || ed.asking?.wait ? "<C-r>" : ed.buf.join("").replace(/\d<Del>/g, "");
  rest.blockToEnd = ed.mode === "visual-block" && !ed.wantOld && ed.want === END;
  if (!visual) rest.anchor = null;
  rest.modified = ed.lines !== ed.disk && !sameLines(ed.lines, ed.disk);
  if (ed.selected) {
    const { from, to } = selectedEnds(ed.selected);
    const { marks } = ed;
    if (marks["<"]?.line !== from.line || marks["<"].col !== from.col || marks[">"]?.line !== to.line || marks[">"].col !== to.col) rest.marks = { ...marks, "<": from, ">": to };
  }
  return rest as unknown as VimState;
}

const sameLines = (a: readonly string[], b: readonly string[]): boolean => a === b || (a.length === b.length && a.every((line, i) => line === b[i]));

/** The press did too much: all is as before it, but for the command that was half typed. */
function tooMuch(state: Ed, key: VimKey): Pressed {
  const next: Ed = { ...state, message: TOO_MUCH, output: [], buf: [], pending: "", open: null };
  const events: Pressed["events"] = [];
  if (isTyping(state)) {
    // The next Esc has to work, so the count is gone.
    next.open = state.open;
    if (state.session) next.session = { ...state.session, count: 1, asks: "" };
  } else {
    if (isAsking(state)) {
      next.mode = state.asking?.back ?? "normal";
      next.anchor = state.asking?.anchor ?? null;
      next.asking = null;
      next.prompt = "";
      next.commandLine = "";
    }
    const { open } = state;
    const cmd = state.asking?.command ?? readCommand([...state.buf, key], { visual: isVisual(state.mode), recording: state.recording !== null, playing: false });
    events.push({
      type: "command", keys: [...(open?.keys ?? []), key], typed: 0, mode: open?.mode ?? state.mode, register: cmd?.register ?? null, count: cmd?.count ?? null, operator: cmd?.operator ?? null,
      name: cmd?.name ?? key, arg: isAsking(state) ? state.commandLine : (cmd?.arg ?? null), failed: true, unknown: false, changed: false, from: state.cursor, to: state.cursor, replayed: false,
    });
    if (next.mode !== state.mode) events.push({ type: "mode", from: state.mode, to: next.mode });
  }
  return { state: next as unknown as VimState, events };
}

/** Plays what is left of the macros, the innermost first. */
function pump(ed: Ed): void {
  const { run } = ed;
  while (run.frames.length > 0) {
    const frame = run.frames[run.frames.length - 1];
    const key = frame.keys[frame.at];
    frame.at += 1;
    if (frame.at >= frame.keys.length) {
      frame.at = 0;
      frame.left -= 1;
      // Gone before its last key runs, so a macro that calls itself at its end piles up nothing.
      if (frame.left <= 0) run.frames.pop();
    }
    feed(ed, key);
  }
}

/** Plays keys for :norm. What they leave half done is dropped, and what fails in them stays in there. */
function play(ed: Ed, keys: readonly VimKey[]): void {
  const { run, open, buf } = ed;
  const { frames, typed, failed, unknown } = run;
  run.frames = [{ keys, at: 0, left: 1 }];
  run.typed = false;
  run.nested += 1;
  ed.open = null;
  ed.buf = [];
  pump(ed);
  for (let i = 0; i < 4 && (ed.buf.length > 0 || isTyping(ed) || isAsking(ed)); i++) feed(ed, "<Esc>");
  run.nested -= 1;
  run.typed = typed;
  run.frames = frames;
  run.failed = failed;
  run.unknown = unknown;
  ed.open = open;
  ed.buf = buf;
}

/** Gives one key to the mode that is on. */
function feed(ed: Ed, key: VimKey): void {
  const { run } = ed;
  if (!run.typed) {
    run.steps += 1;
    if (run.steps > MAX_REPLAYED) throw new TooMuch();
  } else if ((!isTyping(ed) && !isAsking(ed)) || ed.session?.moved) {
    // Each command typed is undone on its own; all of a macro at once.
    if (run.dots === 0) closeStep(ed);
  }
  if (!ed.open) {
    run.failed = false;
    run.unknown = false;
    ed.open = { keys: [], typed: 0, mode: ed.mode, from: ed.cursor, lines: ed.lines, replayed: !run.typed, event: null };
  }
  ed.open = { ...ed.open, keys: [...ed.open.keys, key], typed: ed.open.typed + (isTyping(ed) && !ed.session?.asks && isTyped(key) ? 1 : 0) };
  if (isTyping(ed)) typing(ed, key);
  else if (isAsking(ed)) asking(ed, key);
  else command(ed, key);
}

function typing(ed: Ed, key: VimKey): void {
  insertKey(ed, key);
  // After Ctrl-o one command comes first; it brings the typing back.
  if (ed.session === null && !(ed.aside && ed.mode === "insert-normal")) finish(ed);
  if (ed.run.dots === 0) showCursor(ed);
}

function command(ed: Ed, key: VimKey): void {
  ed.buf = [...ed.buf, key];
  const cmd = readCommand(ed.buf, { visual: isVisual(ed.mode), recording: ed.recording !== null, playing: !ed.run.typed && ed.run.nested === 0 && ed.run.dots === 0 });
  if (!cmd) return;
  ed.buf = [];
  if (cmd.bad === "" && (cmd.name === ":" || cmd.name === "/" || cmd.name === "?")) {
    ask(ed, cmd);
    return;
  }
  run(ed, cmd, () => execute(ed, cmd));
}

/** Runs a command and tells of it, at once or, when it opened Insert mode, at the Esc. */
function run(ed: Ed, cmd: Command, act: () => Told): void {
  const open = ed.open as Open;
  const { aside } = ed;
  ed.run.failed = false;
  ed.run.unknown = false;
  const told = act();
  const event: Partial<CommandEvent> = {
    register: cmd.register, count: cmd.count, operator: cmd.operator, name: cmd.name, arg: cmd.arg, ...told, failed: told.failed ?? ed.run.failed, unknown: ed.run.unknown,
  };
  ed.open = { ...open, event };
  if (isTyping(ed)) {
    // Typing begun by the command itself takes the place of the typing that Ctrl-o left.
    if (aside && ed.run.dots === 0) ed.aside = null;
    // The command is not over, but its line has to be in sight before the first letter: o on the last line shown.
    if (ed.run.dots === 0) showCursor(ed);
    return;
  }
  const isMacro = cmd.name === "@" && cmd.bad === "" && ed.run.typed && ed.run.dots === 0 && ed.run.frames.length > 0;
  if (isMacro) {
    ed.run.macro = ed.open;
    ed.open = null;
    settleCommand(ed);
  } else finish(ed);
}

/** The command is over: its event, and the cursor and window put right. */
function finish(ed: Ed): void {
  const { open } = ed;
  if (open && ed.run.dots === 0) tell(ed, open);
  ed.open = null;
  settleCommand(ed);
}

function settleCommand(ed: Ed): void {
  settleJump(ed);
  fixCursor(ed);
  if (ed.run.dots > 0) return;
  showCursor(ed);
  if (ed.aside && !isVisual(ed.mode) && !isAsking(ed)) resumeInsert(ed);
}

function tell(ed: Ed, open: Open): void {
  const event: CommandEvent = {
    type: "command", keys: open.keys, typed: open.typed, mode: open.mode, register: null, count: null, operator: null, name: "", arg: null, failed: false, unknown: false, ...open.event,
    changed: !sameLines(ed.lines, open.lines), from: open.from, to: ed.cursor, replayed: open.replayed,
  };
  if (open.replayed && !event.failed) ed.run.worked += 1;
  ed.run.events.push(event);
}

/** The event of a macro comes after those of its keys. */
function endMacro(ed: Ed, open: Open): void {
  tell(ed, { ...open, event: { ...open.event, failed: ed.run.failed && ed.run.worked === 0 } });
}

// ---------------------------------------------------------------- the line after : / ?

function ask(ed: Ed, cmd: Command): void {
  let given = "";
  let back = ed.mode;
  let { anchor } = ed;
  if (cmd.name === ":") {
    if (isVisual(ed.mode)) {
      leaveSelection(ed, cmd);
      given = "'<,'>";
      back = ed.mode;
      anchor = null;
    } else if (cmd.count !== null) given = cmd.count > 1 ? `.,.+${cmd.count - 1}` : ".";
  }
  ed.asking = { command: cmd, back, anchor, wait: false };
  ed.commandLine = given;
  ed.prompt = cmd.name as ":" | "/" | "?";
  ed.mode = cmd.name === ":" ? "command" : "search";
}

function asking(ed: Ed, key: VimKey): void {
  const waiting = ed.asking as NonNullable<Ed["asking"]>;
  if (waiting.wait) {
    ed.asking = { ...waiting, wait: false };
    const slot = canRead(key) ? readRegister(ed, key) : null;
    if (slot) ed.commandLine += keysOf(slot.text).map((k) => (k === "<CR>" ? "\r" : isTextKey(k) ? k : "")).join("");
    return;
  }
  if (isTextKey(key)) {
    ed.commandLine += key;
    return;
  }
  switch (key) {
    case "<CR>":
    case "<C-j>":
      return enter(ed);
    case "<Esc>":
    case "<C-c>":
      return dropLine(ed);
    case "<BS>":
      if (ed.commandLine === "") return dropLine(ed);
      ed.commandLine = [...ed.commandLine].slice(0, -1).join("");
      return;
    case "<C-u>":
      ed.commandLine = "";
      return;
    case "<C-w>":
      ed.commandLine = ed.commandLine.replace(/(?:[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]+)?\s*$/u, "");
      return;
    case "<C-r>":
      ed.asking = { ...waiting, wait: true };
      return;
    default:
      refuse(ed);
  }
}

function closeLine(ed: Ed): NonNullable<Ed["asking"]> {
  const waiting = ed.asking as NonNullable<Ed["asking"]>;
  ed.mode = waiting.back;
  ed.anchor = waiting.anchor;
  ed.asking = null;
  ed.prompt = "";
  ed.commandLine = "";
  return waiting;
}

function dropLine(ed: Ed): void {
  const { command: cmd } = closeLine(ed);
  run(ed, { ...cmd, operator: null, name: "<Esc>", arg: null }, () => ({}));
}

function enter(ed: Ed): void {
  const line = ed.commandLine;
  const { command: cmd } = closeLine(ed);
  if (cmd.name !== ":") {
    const whole = { ...cmd, arg: line };
    run(ed, whole, () => execute(ed, whole));
    return;
  }
  run(ed, { ...cmd, arg: line }, () => {
    const name = runLine(ed, line);
    if (line !== "") ed.registers = { ...ed.registers, ":": { text: line, kind: "char" } };
    return { name };
  });
}
