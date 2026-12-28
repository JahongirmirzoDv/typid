/** Everything the practice box says: plain, short and kind. Pure. */
import type { VimTask } from "@/content/vim/types";
import { VIM_SKILLS } from "@/content/vim/skills";
import { unitOfSkill, vimUnit } from "@/content/vim/units";
import { press } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { parseMarked } from "@/engine/vim/marked";
import { startTask, type Missing } from "@/engine/vim/task";
import type { CommandEvent, Mode, Pos, VimEvent, VimKey, VimState } from "@/engine/vim/types";
import { capsOf, describeCaps, keyLabel, keyName } from "./caps";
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
  [/^E353: Nothing in register (.*)$/, (slot) => `Slot ${slot} is empty.`],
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

/** Keys that `vim-rescue` explains, because people press them by accident. */
const RESCUE: ReadonlySet<string> = new Set(["q:", "q/", "q?", "<C-z>"]);

/** The answer to a command of real Vim that the box does not do. */
export function refusal({ name, operator }: Pick<CommandEvent, "name" | "operator">): string {
  const skill = VIM_SKILLS.find((s) => s.refused?.some((r) => r === name || r === operator));
  const unit = RESCUE.has(name) ? vimUnit("vim-rescue") : skill && unitOfSkill(skill.id);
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

/** What Vim has to say after a key: a refusal, an error, or news. */
export function vimNote(state: VimState, events: readonly VimEvent[]): Note | null {
  const last = events.findLast((e): e is CommandEvent => e.type === "command" && !e.replayed);
  if (last?.unknown) return { tone: "error", text: refusal(last) };
  const said = plainMessage(state.message);
  const beep = !said && last?.failed ? beepNote(last) : null;
  return beep ? { tone: "info", text: beep } : said;
}

export const CAME_BACK: Note = { tone: "info", text: "You left Vim. No problem: here is your text again." };

/** The same in a task that ends by leaving: what was wrong with the way it was done. */
export function cameBack(task: VimTask, how: "saved" | "unsaved"): Note {
  if (!task.quit) return CAME_BACK;
  if (task.quit === how) return { tone: "info", text: "You left before the text was right. Here it is again." };
  if (task.quit === "saved") return { tone: "info", text: "That did not save the text. Here it is again: save it and leave." };
  return { tone: "info", text: "This time, leave without saving. Here is your text again." };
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

const slotName = (name: string) => (name === '"' ? "the plain slot" : `slot ${name}`);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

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
  const [slot] = Object.entries(task.registers ?? {});
  return slot ? `At the end ${slotName(slot[0])} holds ${sample(slot[1])}.` : null;
}

/** The one thing to do when the text is right already. `changed`: it was not right from the start. */
export function whatIsLeft(missing: Missing, task: VimTask, state: VimState, changed: boolean): string | null {
  const right = changed ? "The text is right. " : "";
  switch (missing) {
    case "mode": {
      const wanted = task.mode ?? "normal";
      if (wanted === "normal") return changed ? `${right}Press Esc to finish.` : "Press Esc to go back to Normal mode.";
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
      const [name, text] = wrong;
      return name === '"' ? `You copied ${sample(held)}. It should be ${sample(text)}.` : `${capital(slotName(name))} holds ${sample(held)}. It should hold ${sample(text)}.`;
    }
    case "top":
      return `Line ${state.top + 1} is at the top now. It should be line ${task.top}.`;
    case "saved":
      return changed ? `${right}Now save it.` : "Now save it.";
    case "quit":
      // This is missing from the first key on, so the text has to be looked at too.
      return changed && task.quit === "saved" && state.lines.join("\n") === parseMarked(task.goal).lines.join("\n") ? `${right}Now save it and leave Vim.` : null;
    default:
      return null;
  }
}

/** How many keys it took, beside the short way. */
export function successWords(keys: number, short: number): string {
  if (keys < short) return `${count(keys, "key")}. That is even shorter than our way, which has ${short}.`;
  if (keys === short) return `${count(keys, "key")}. That is the short way.`;
  return `${count(keys, "key")}. The short way has ${short}.`;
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
