/** Everything the practice box says: plain, short and kind. Pure. */
import type { VimTask } from "@/content/vim/types";
import { VIM_SKILLS } from "@/content/vim/skills";
import { unitOfSkill, vimUnit } from "@/content/vim/units";
import { press } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { parseMarked } from "@/engine/vim/marked";
import { isResting, sameLines, samePlace, startTask, type Missing } from "@/engine/vim/task";
import type { CommandEvent, Mode, Pos, VimEvent, VimKey, VimState } from "@/engine/vim/types";
import { capsOf, describeCaps, keyLabel, keyName } from "./caps";
import { spacesApart, type SpaceGap } from "./compare";
import type { KeyNote } from "./readKey";

export interface Note {
  /** error: it did not work. info: what happened. next: what to do. done: the goal is reached. */
  tone: "error" | "info" | "next" | "done";
  text: string;
  /** Vim's own words, shown small beside ours. */
  vim?: string;
}

const MODES: Readonly<Record<Mode, readonly [name: string, now: string]>> = {
  normal: ["Normal mode", ""],
  "insert-normal": ["Normal mode", "for one command"],
  insert: ["Insert mode", "you are typing"],
  replace: ["Replace mode", "you type over the text"],
  visual: ["Visual mode", "selecting"],
  "visual-line": ["Visual mode", "selecting lines"],
  "visual-block": ["Visual mode", "selecting a box"],
  command: ["Command line", "Enter runs it"],
  search: ["Search", "Enter finds it"],
};

export const modeName = (mode: Mode): string => MODES[mode][0];

/** Letters go into the text. */
export const isTyping = (mode: Mode): boolean => mode === "insert" || mode === "replace";

export function modeWords(mode: Mode): string {
  const [name, now] = MODES[mode];
  return now ? `${name}: ${now}` : name;
}

const quote = (text: string) => `“${text}”`;
const count = (n: string | number, one: string, more = `${one}s`) => `${n} ${Number(n) === 1 ? one : more}`;

/** What Vim says, and how we say it. */
const PLAIN: readonly (readonly [RegExp, (...found: string[]) => string])[] = [
  [/^E486: Pattern not found: (.*)$/, (what) => `Not found: ${what}`],
  [/^E38[45]: .*without match for: (.*)$/, (what) => `Not found: ${what}`],
  [/^search hit BOTTOM/, () => "That was the end of the text. The search went on from the top."],
  [/^search hit TOP/, () => "That was the start of the text. The search went on from the bottom."],
  [/^E37:/, () => "The text is not saved. :w saves it, :q! leaves without saving."],
  [/^E492: Not an editor command: (.*)$/, (what) => `Vim does not know this command: ${what}`],
  [/^E(?:35|33):/, () => "There is nothing to do again yet."],
  [/^E20:/, () => "There is no mark with that name yet."],
  // The slot of a plain p has no name for the learner until slots are taught.
  [/^E353: Nothing in register (.*)$/, (slot) => (slot === '"' ? "There is nothing to paste yet." : `Slot ${slot} is empty.`)],
  [/^E354:/, () => "There is no slot with that name."],
  [/^E748:/, () => "Nothing was played yet, so there is nothing to play again."],
  [/^E16:/, () => "Those lines are not in the text."],
  [/^E493:/, () => "The smaller line number must come first."],
  [/^E488: Trailing characters: (.*)$/, (what) => `This part is too much: ${what}`],
  [/^E34[89]:/, () => "There is no word here."],
  [/^E471:/, () => "Something is missing at the end of the line."],
  [/^E(?:662|663|664):/, () => "There is no other change to go to."],
  [/^E29:/, () => "Nothing was typed yet."],
  [/^E30:/, () => "There is no line to run again yet."],
  [/^Already at oldest change/, () => "There is nothing more to undo."],
  [/^Already at newest change/, () => "There is nothing more to redo."],
  [/^--No lines in buffer--/, () => "The text is empty now."],
  [/^(\d+) (?:fewer lines|lines? less)/, (n) => `${count(n, "line is", "lines are")} gone.`],
  [/^(\d+) (?:more lines?|lines? more)/, (n) => `${count(n, "new line")}.`],
  [/^(?:block of )?(\d+) lines? yanked/, (n) => `${count(n, "line")} copied.`],
  [/^(\d+) substitutions? on (\d+) lines?/, (n, lines) => `${count(n, "place")} changed on ${count(lines, "line")}.`],
  [/^(\d+) lines? moved/, (n) => `${count(n, "line")} moved.`],
  [/^(\d+) lines? [<>]ed/, (n) => `${count(n, "line")} moved to the side.`],
  [/ written$/, () => "Saved."],
];

export function plainMessage(message: string): Note | null {
  if (message === "") return null;
  const error = /^E\d+: */.test(message);
  for (const [pattern, say] of PLAIN) {
    const found = pattern.exec(message);
    if (!found) continue;
    const text = say(...found.slice(1));
    return error ? { tone: "error", text, vim: message } : { tone: "info", text };
  }
  return error ? { tone: "error", text: message.replace(/^E\d+: */, ""), vim: message } : { tone: "info", text: message };
}

/** Keys that a unit explains without teaching them: those people press by accident, and those that other editors have. */
const EXPLAINED: Readonly<Record<string, string>> = {
  "q:": "vim-rescue",
  "q/": "vim-rescue",
  "q?": "vim-rescue",
  "<C-z>": "vim-rescue",
  gc: "vim-at-work",
  gd: "vim-at-work",
  gD: "vim-at-work",
};

/** The answer to a command of real Vim that the box does not do. */
export function refusal({ name, operator }: Pick<CommandEvent, "name" | "operator">): string {
  const skill = VIM_SKILLS.find((s) => s.refused?.some((r) => r === name || r === operator));
  const about = EXPLAINED[name] ?? EXPLAINED[operator ?? ""];
  const unit = about ? vimUnit(about) : skill && unitOfSkill(skill.id);
  return unit ? `This box does not do that. You read about it in “${unit.title}”.` : "This practice box does not know that command yet.";
}

export const KEYBOARD_NOTES: Readonly<Record<KeyNote, Note>> = {
  dead: { tone: "next", text: "Your keyboard waits for one more key. Press Space." },
  alphabet: { tone: "info", text: "Your keyboard types another alphabet. We read the keys as English letters here." },
  place: { tone: "info", text: "That key types another letter. We read it as on an English keyboard here." },
  method: { tone: "next", text: "Switch your keyboard to English letters, then press the key again." },
  paste: { tone: "info", text: "Pasting works in Insert mode. In Normal mode it would run as commands." },
};

/** Vim only beeps when a command finds nothing. A learner needs to hear why. */
function beepNote({ name, operator, arg }: CommandEvent): string | null {
  if ("fFtT".includes(name) && arg) return `There is no ${quote(arg)} ${name === "f" || name === "t" ? "after" : "before"} the cursor on this line.`;
  if (operator !== null && /^[ia]./.test(name) && name[1] !== "w") return "The cursor is not inside one of those here.";
  return null;
}

const TIMES = ["", "once", "twice", "three times", "four times", "five times", "six times", "seven times", "eight times", "nine times", "ten times"];

/** A number before a key that types: Vim writes the text that often, and does it only at the Esc. */
function manyTimes({ name, operator, count: n, typed }: CommandEvent, writes: string): string | null {
  if (operator !== null || n === null || n < 2 || typed === 0 || !"iaIAoO".includes(name)) return null;
  return `The ${n} before the ${name} ${writes} it ${TIMES[n] ?? `${n} times`}.`;
}

/** Vim counts lines after an undo ("1 change", "3 fewer lines"). What matters is that something was taken back. */
function turnedBack({ name, operator, count: n, changed }: CommandEvent, message: string): string | null {
  if (!changed || operator !== null || (name !== "u" && name !== "<C-r>") || !/^\d+ (?:change|more line|line less|fewer lines)/.test(message)) return null;
  return `${n === null || n === 1 ? "One change" : `${n} changes`} ${name === "u" ? "taken" : "brought"} back.`;
}

/** What Vim has to say after a key: a refusal, an error, or news. */
export function vimNote(state: VimState, events: readonly VimEvent[]): Note | null {
  const last = events.findLast((e): e is CommandEvent => e.type === "command" && !e.replayed);
  if (last?.unknown) return { tone: "error", text: refusal(last) };
  // Whoever ends a recording with itself has emptied the slot first.
  if (last?.name === "@" && last.arg !== null && last.arg === state.recording && state.registers[last.arg]?.text !== "")
    return { tone: "error", text: `You are still recording. Press q first, then @${last.arg}.` };
  const turned = last && turnedBack(last, state.message);
  if (turned) return { tone: "info", text: turned };
  const said = plainMessage(state.message);
  if (said || !last) return said;
  const many = manyTimes(last, "wrote");
  const text = last.failed ? beepNote(last) : many && `${many} u takes it back.`;
  return text ? { tone: "info", text } : null;
}

export const CAME_BACK: Note = { tone: "info", text: "You left Vim. No problem: here is your text again." };

/**
 * The same in a task that ends by leaving: what was wrong with the way it was done. `right`: the text was that of the goal.
 * Nobody is told to save one that is not.
 */
export function cameBack(task: VimTask, how: "saved" | "unsaved", { right, nothingToSave }: { right: boolean; nothingToSave: boolean }): Note {
  if (!task.quit) return CAME_BACK;
  if (task.quit === "unsaved") return { tone: "info", text: "This time, leave without saving. Here is your text again." };
  if (nothingToSave) return { tone: "info", text: "The text had a change in it. Here it is as it was. Now leave." };
  if (task.quit === how || !right) return { tone: "info", text: "You left before the text was right. Here it is again." };
  return { tone: "info", text: "That did not save the text. Here it is again: save it and leave." };
}

// ------------------------------------------------------------- modes that come later

const MODE_SKILL: Partial<Record<Mode, string>> = {
  insert: "insert",
  replace: "replace-mode",
  visual: "visual",
  "visual-line": "visual-lines",
  "visual-block": "block",
  command: "save-quit",
  search: "search",
};
/** The modes that commands of these kinds take the learner into. */
const NEEDS: readonly (readonly [test: (id: string, kind: string) => boolean, modes: readonly string[]])[] = [
  [(_, kind) => kind === "visual", ["visual", "visual-lines", "block"]],
  [(_, kind) => kind === "ex", ["save-quit"]],
  [(_, kind) => kind === "search", ["search"]],
  [(_, kind) => kind === "macro", ["record"]],
];

/**
 * What the learner has met, together with the commands of the task in front of them and every mode that an answer to it goes
 * through: nobody is told to leave the mode they need.
 */
export function metModes(met: ReadonlySet<string> | undefined, task: Pick<VimTask, "start" | "before" | "best" | "also" | "skills">): ReadonlySet<string> | undefined {
  if (!met) return undefined;
  const all = new Set([...met, ...task.skills]);
  for (const id of task.skills) {
    const kind = VIM_SKILLS.find((s) => s.id === id)?.kind ?? "";
    for (const [test, modes] of NEEDS) if (test(id, kind)) for (const mode of modes) all.add(mode);
  }
  for (const keys of [task.best, ...(task.also ?? [])]) {
    let state = startTask(task);
    for (const key of ["", ...parseKeys(keys)]) {
      if (key) state = press(state, key).state;
      const skill = MODE_SKILL[state.mode];
      if (skill) all.add(skill);
      if (state.recording !== null) all.add("record");
    }
  }
  return all;
}

export function unmetNote({ mode, recording }: VimState, met: ReadonlySet<string> | undefined): string | null {
  if (!met) return null;
  const skill = MODE_SKILL[mode];
  if (skill && !met.has(skill)) return `${modeName(mode)}. You learn this later. Press Esc.`;
  if (recording !== null && !met.has("record")) return "Vim records your keys. You learn this later. Press q to stop.";
  return null;
}

// ------------------------------------------------------------- the task

/** A copied text in a sentence. */
function sample(text: string): string {
  const lines = text.split("\n");
  return lines.length === 1 ? quote(text) : `${lines.length} lines, from ${quote(lines[0].trim())} to ${quote(lines[lines.length - 1].trim())}`;
}

/** How a task ends, when a text beside the box cannot show it. */
export function endOf(task: VimTask): string | null {
  if (task.quit === "unsaved") return "At the end Vim is closed and nothing is saved.";
  if (task.quit) {
    const nothingToSave = !task.before && parseMarked(task.start).lines.join("\n") === parseMarked(task.goal).lines.join("\n");
    return nothingToSave ? "At the end Vim is closed." : "At the end the text is saved and Vim is closed.";
  }
  if (task.saved) return "At the end the text is saved and Vim is still open.";
  if (task.mode?.startsWith("visual")) return "Keep it selected at the end.";
  if (task.mode === "insert") return "Stay in Insert mode at the end.";
  if (task.top !== undefined) return `At the end line ${task.top} is the first line in the box.`;
  const held = Object.entries(task.registers ?? {}).map(([name, text]) => (name === '"' ? `you have copied ${sample(text)}` : `slot ${name} holds ${sample(text)}`));
  const last = held.pop();
  return last ? `At the end ${held.length > 0 ? `${held.join(", ")} and ${last}` : last}.` : null;
}

/** Something that went wrong, with the way out of it. */
export interface Slip {
  say: string;
}

/** The most presses of u that are worth it. */
const MOST_UNDO = 3;

/**
 * Letters of the wanted text were pressed in Normal mode. `now` is what they made of `from`, `first` is the first of them, and
 * `begin` is what begins the text: `i`, or the name of a mode.
 */
export function lettersWords(now: VimState, from: VimState, first: VimKey, begin: string): string {
  const what = /^\d$/.test(first) ? "numbers" : "letters";
  const why = isResting(now) ? `You are in Normal mode, so ${what} are commands.` : `In Normal mode ${what} are commands.`;
  let state = now;
  const back: string[] = [];
  if (!isResting(now)) {
    back.push("Esc");
    state = press(state, "<Esc>").state;
  }
  let undone = 0;
  while (undone < MOST_UNDO && !sameLines(state.lines, from.lines)) {
    undone++;
    state = press(state, "u").state;
  }
  if (!sameLines(state.lines, from.lines)) return `${why} Press Start again.`;
  if (undone > 0) back.push(["u", "u twice", `u ${undone} times`][undone - 1]);

  if (begin !== "i") return back.length > 0 ? `${why} Press ${back.join(", then ")}. Then go to ${begin} and type.` : `${why} Go to ${begin} first, then type.`;
  if (samePlace(state.cursor, from.cursor)) return `${why} Press ${[...back, "i"].join(", then ")}, then type.`;
  // One thing after the other: what comes next is said when the text is back.
  return back.length > 0 ? `${why} Press ${back.join(", then ")}.` : `${why} Put the cursor back with the arrow keys, press i, then type.`;
}

/** Where spaces are wrong, once nothing else is. Not in a task that is about spaces from the start. */
export function spacesLeft(task: VimTask, lines: readonly string[]): readonly SpaceGap[] {
  const goal = parseMarked(task.goal).lines;
  const gaps = spacesApart(goal, lines);
  return gaps?.length && spacesApart(goal, startTask(task).lines) === null ? gaps : [];
}

/** "1", "1 and 2", "1, 2 and 3" */
const listed = (numbers: readonly number[]) => (numbers.length > 1 ? `${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}` : `${numbers[0]}`);

/** The first place, with the lines that have the same at the same end. Spaces cannot be seen, so it says where. */
function spaceWords(gaps: readonly SpaceGap[], lines: readonly string[]): string {
  const [{ line, col, n, at }] = gaps;
  const what = n === 1 ? "There is one space too many" : n > 1 ? `There are ${n} spaces too many` : n === -1 ? "A space is missing" : `${-n} spaces are missing`;
  const on = lines.length > 1 ? ` on line ${line + 1}` : "";
  if (lines[line].trim() === "") return `${what}${on}.`;
  if (at === "middle") {
    const word = /^(?:[\p{L}\p{N}_]+|.)/u.exec([...lines[line]].slice(col).join("").trimStart())?.[0] ?? "";
    return `${what} before ${quote(word)}${on}.`;
  }
  const same = gaps.filter((gap) => gap.at === at && gap.n === n).map((gap) => gap.line + 1);
  const where = lines.length === 1 ? "the line" : same.length === 1 ? `line ${same[0]}` : same.length <= 3 ? `lines ${listed(same)}` : `${same.length} lines`;
  return `${what} at the ${at} of ${where}.`;
}

/** Text in a message under the box, where there is room for two short rows. */
const SHORT = 24;
const short = (text: string) => quote([...text].length > SHORT ? `${[...text].slice(0, SHORT - 1).join("").trimEnd()}…` : text);

/** What is wrong with a copied text. What it should be stands above the box. */
function heldWords(name: string, held: string, wanted: string): string {
  // A delete goes there too, so it may be a text that the learner did not copy.
  const has = name === '"' ? "Your copy now has" : `Slot ${name} has`;
  const n = held.split("\n").length;
  const lines = wanted.split("\n");
  if (n > 1 || lines.length > 1) {
    if (n < lines.length && held.split("\n").every((line) => lines.includes(line))) return `${has} ${n} of the ${lines.length} lines.`;
    if (n !== lines.length) return `${has} ${count(n, "line")}. It should have ${lines.length}.`;
    return `${has} ${n} lines, but not the right ones.`;
  }
  if (held.trim() === wanted.trim()) return `${has} ${short(held.trim())} ${held.length > wanted.length ? "with a space too many" : "without its space"}.`;
  if (held.includes(wanted)) return `${has} too much: ${short(held)}.`;
  return wanted.includes(held) ? `${has} only a part: ${short(held)}.` : `${has} ${short(held)}. That is not the right text.`;
}

/** The text is right, but this is what Esc still makes of it. Null when it stays as it is. */
function atEsc(state: VimState): string | null {
  const { state: after, events } = press(state, "<Esc>");
  if (sameLines(after.lines, state.lines)) return null;
  const last = events.findLast((e): e is CommandEvent => e.type === "command" && !e.replayed);
  return `${(last && manyTimes(last, "writes")) ?? "Esc will change more lines."} Press Esc, then u.`;
}

/** The one thing to do when the text is right already, or the way out of a slip. `changed`: the text was not right from the start. */
export function whatIsLeft(missing: Missing | Slip, task: VimTask, state: VimState, changed: boolean): string | null {
  if (typeof missing === "object") return missing.say;
  const right = changed ? "The text is right. " : "";
  const spaces = () => {
    const gaps = isResting(state) ? spacesLeft(task, state.lines) : [];
    return gaps.length > 0 ? spaceWords(gaps, state.lines) : null;
  };
  switch (missing) {
    case "text":
      return spaces();
    case "mode": {
      const wanted = task.mode ?? "normal";
      if (wanted === "normal") return changed ? (atEsc(state) ?? `${right}Press Esc to finish.`) : "Press Esc to go back to Normal mode.";
      return changed ? `${right}Now ${wanted === "insert" ? "go to Insert mode" : "select the marked part"}.` : null;
    }
    case "recording":
      return "Still recording. Press q.";
    case "cursor":
      return changed ? `${right}Now put the cursor on the ring.` : null;
    case "selection":
      return "One end is right. The other end is not there yet.";
    case "registers": {
      const wrong = Object.entries(task.registers ?? {}).find(([name, text]) => (state.registers[name]?.text ?? "") !== text);
      const held = wrong && state.registers[wrong[0]]?.text;
      if (!wrong || !held) return changed ? `${right}Now copy what the task asks for.` : null;
      return heldWords(wrong[0], held, wrong[1]);
    }
    case "top":
      return `Line ${state.top + 1} is at the top now. It should be line ${task.top}.`;
    case "saved":
      return changed ? `${right}Now save it.` : "Now save it.";
    case "quit": {
      // This is missing from the first key on, so the text has to be looked at too.
      if (!changed || task.quit !== "saved") return null;
      if (!sameLines(state.lines, parseMarked(task.goal).lines)) return spaces();
      return state.modified === false ? "It is saved. Now leave Vim." : `${right}Now save it and leave Vim.`;
    }
    default:
      return null;
  }
}

/** How many keys it took, beside the short way. `slip`: a change that was taken back is not in the number. */
export function successWords(keys: number, short: number, slip = false): string {
  const took = `${count(keys, "key")}${slip ? ", without the change you took back" : ""}.`;
  if (keys < short) return `${took} That is even shorter than our way, which has ${short}.`;
  if (keys === short) return `${took} That is the short way.`;
  return `${took} The short way has ${short}.`;
}

/** What to say when the learner has left the answer that is shown. */
export function asideWords(key: VimKey | null, n: number, back: readonly VimKey[] | null): string {
  const way = back ? `Press ${pressWords(back)} to ${back.includes("u") || back[0] === "<BS>" ? "take it back" : "go back"}` : "Press Start again to follow the keys";
  if (key === null) return `You are on your own way. That is fine. ${way}, or go on.`;
  if (n > 1) return `Your own way is fine too. ${way}, or go on.`;
  return `That was ${keyLabel(key)}. ${way}, or go your own way.`;
}

/** "u", "Backspace 3 times", "Esc and then u". */
function pressWords(keys: readonly VimKey[]): string {
  const [first] = keys;
  if (keys.length > 1 && keys.every((k) => k === first)) return `${keyLabel(first)} ${keys.length === 2 ? "twice" : `${keys.length} times`}`;
  return keys.map(keyLabel).join(" and then ");
}

// ------------------------------------------------------------- for a screen reader

const LETTER = /[\p{L}\p{N}_]/u;

export function describePlace(lines: readonly string[], at: Pos): string {
  if (lines.length === 1 && lines[0] === "") return "The text is empty.";
  const place = placeName(lines, at);
  return `The cursor is ${place.startsWith("the end") ? "at" : "on"} ${place}.`;
}

/** The whole word around a letter. */
function wordAt(chars: readonly string[], at: number): string {
  let from = at;
  let to = at;
  while (from > 0 && LETTER.test(chars[from - 1])) from--;
  while (to < chars.length && LETTER.test(chars[to])) to++;
  return chars.slice(from, to).join("");
}

/** "u in “under”", for the middle of a sentence. */
function charName(line: string, col: number): string {
  const chars = [...line];
  if (col >= chars.length) return "the end of the line";
  if (LETTER.test(chars[col])) return `${keyName(chars[col])} in ${quote(wordAt(chars, col))}`;
  if (chars[col] !== " ") return keyName(chars[col]);
  return col > 0 && LETTER.test(chars[col - 1]) ? `the space after ${quote(wordAt(chars, col - 1))}` : "a space";
}

/** The same with its line: "line 2, u in “under”". */
export function placeName(lines: readonly string[], { line, col }: Pos): string {
  const text = lines[line] ?? "";
  if (text === "") return `line ${line + 1}, which is empty`;
  return `${lines.length > 1 ? `line ${line + 1}, ` : ""}${charName(text, col)}`;
}

function describeLine(lines: readonly string[], i: number): string {
  const line = lines[i] ?? "";
  if (lines.length === 1) return line === "" ? "The text is empty." : line;
  return `Line ${i + 1}: ${line === "" ? "empty" : line}`;
}

export function describeLines(lines: readonly string[]): string[] {
  return lines.map((_, i) => describeLine(lines, i));
}

/** The end of a selection, for a task that keeps one. */
export function describeMarked(text: string): string[] {
  const { lines, cursor, marked, anchor } = parseMarked(text);
  const out = describeLines(lines);
  if (anchor) out.push(`Selected from ${placeName(lines, anchor)}, to ${placeName(lines, cursor)}.`);
  else if (marked) out.push(describePlace(lines, cursor));
  return out;
}

/** Where a move has led to: a word at its start, and otherwise the character. */
function landedOn(line: string, col: number, steps: number): string {
  const chars = [...line];
  const ch = chars[col] ?? "";
  if (LETTER.test(ch) && !LETTER.test(chars[col - 1] ?? "")) return wordAt(chars, col);
  if (steps > 1 || ch === "") return charName(line, col);
  return ch === " " ? "space" : keyName(ch);
}

/** What a key has done, for somebody who cannot see it. */
function whatIsNew(before: VimState, after: VimState, events: readonly VimEvent[]): string {
  // The learner knows what they type.
  if (isTyping(after.mode) || after.prompt !== "") return "";
  const { line, col } = after.cursor;
  const text = after.lines[line] ?? "";
  const whole = describeLine(after.lines, line);
  if (events.some((e) => e.type === "command" && e.changed)) return whole;
  // Esc steps back from the end of what was typed. That is no move.
  if (isTyping(before.mode)) return "";
  const steps = Math.abs(col - before.cursor.col);
  if (line === before.cursor.line) return steps === 0 ? "" : landedOn(text, col, steps);
  return steps === 0 || col <= text.search(/\S|$/) ? whole : `${landedOn(text, col, steps)}. ${whole}`;
}

/**
 * What to say aloud after a key: a new mode, `news` that also stands under the text, and then the text itself: the line after a
 * change or on another line, else the word or the character. Empty for nothing.
 */
export function announcement(before: VimState, after: VimState, events: readonly VimEvent[], news = ""): string {
  const mode = modeName(before.mode) === modeName(after.mode) ? "" : `${modeName(after.mode)}.`;
  const sentence = /\w$/.test(news) ? `${news}.` : news;
  return [news.startsWith(mode) ? "" : mode, sentence, whatIsNew(before, after, events)].filter(Boolean).join(" ");
}

/** Says a note once, for as long as it stands under the text. */
export class Voice {
  private note = "";

  after(before: VimState, after: VimState, events: readonly VimEvent[], note: Note | null): string {
    const text = note?.text ?? "";
    const news = text === this.note ? "" : text;
    this.note = text;
    return announcement(before, after, events, news);
  }

  forget(): void {
    this.note = "";
  }
}

/** The keys that are still to press, one after the other. `from` is the mode in which the first of all is pressed. */
export function restOfKeys(keys: string | readonly VimKey[], at = 0, from?: Mode): string {
  const left = capsOf(keys, from).filter((cap) => cap.to > at);
  // Of a text that is half typed, the letters that are missing.
  return describeCaps(left.map((cap) => (cap.kind === "text" && cap.from < at ? { ...cap, name: `type “${[...cap.label].slice(at - cap.from).join("")}”` } : cap)));
}
