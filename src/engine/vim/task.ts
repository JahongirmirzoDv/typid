/**
 * Judging a task of the Vim course (docs/VIM.md, "How a try is judged"): is the goal reached, what is still missing,
 * and how many keys did it take. The text decides, never which keys were pressed.
 */
import { skillsUsed } from "@/content/vim/match";
import type { VimTask } from "@/content/vim/types";
import { createVim, press, run } from "./index";
import { isTextKey, parseKeys } from "./keys";
import { parseMarked, type Marked } from "./marked";
import type { Mode, Pos, VimEvent, VimKey, VimState } from "./types";

/** The box as the learner gets it. */
export function startTask(task: Pick<VimTask, "start" | "before">): VimState {
  const state = createVim(task.start);
  return task.before ? run(state, task.before).state : state;
}

/** What still keeps a try from being done, the first thing to say to the learner. */
export type Missing =
  /** A command is half typed, or a line after : / ? is open. */
  | "pending"
  /** Vim was left although the task does not end so, or in the other way. */
  | "quit"
  | "text"
  | "mode"
  | "recording"
  | "cursor"
  | "selection"
  | "registers"
  | "top"
  | "saved"
  | "uses";

const goals = new WeakMap<object, Marked>();

function goalOf(task: Pick<VimTask, "goal">): Marked {
  let goal = goals.get(task);
  if (!goal) goals.set(task, (goal = parseMarked(task.goal)));
  return goal;
}

export const samePlace = (a: Pos, b: Pos): boolean => a.line === b.line && a.col === b.col;
export const sameLines = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((line, i) => line === b[i]);

const SAVES: ReadonlySet<string> = new Set([":w", ":wq", ":x", "ZZ"]);

function wasSaved(events: readonly VimEvent[]): boolean {
  return events.some((e) => e.type === "command" && e.name === ":w" && !e.failed);
}

/** Null when the goal is reached. `events` are those since the learner got the box. */
export function whatIsMissing(task: VimTask, state: VimState, events: readonly VimEvent[]): Missing | null {
  const goal = goalOf(task);
  if (state.pending !== "" || state.prompt !== "") return "pending";
  // Leaving without saving throws the text away, so nothing but the way of leaving counts. Vim may well close as "saved":
  // that is what it calls a text with no change in it.
  if (task.quit === "unsaved") return state.quit === null || events.some((e) => e.type === "command" && !e.failed && SAVES.has(e.name)) ? "quit" : null;
  if (state.quit !== (task.quit ?? null)) return "quit";
  if (!sameLines(state.lines, goal.lines)) return "text";
  if (state.mode !== (task.mode ?? "normal")) return "mode";
  // A Vim that is closed records nothing any more.
  if (state.recording !== null && !task.quit) return "recording";
  if (goal.marked && !samePlace(state.cursor, goal.cursor)) return "cursor";
  if (goal.anchor && !(state.anchor && samePlace(state.anchor, goal.anchor))) return "selection";
  for (const [name, text] of Object.entries(task.registers ?? {})) if ((state.registers[name]?.text ?? "") !== text) return "registers";
  if (task.top !== undefined && state.top + 1 !== task.top) return "top";
  if (task.saved && (state.modified || !wasSaved(events))) return "saved";
  if (task.uses && !skillsUsed(events).has(task.uses)) return "uses";
  return null;
}

export function isReached(task: VimTask, state: VimState, events: readonly VimEvent[]): boolean {
  return whatIsMissing(task, state, events) === null;
}

/** Whether the learner's keys also turn the second text into its goal. True for a task without one. */
export function proves(task: VimTask, keys: readonly VimKey[]): boolean {
  if (!task.proof) return true;
  let state = startTask({ start: task.proof.start, before: task.before });
  for (const key of keys) state = press(state, key).state;
  return state.pending === "" && state.mode === (task.mode ?? "normal") && sameLines(state.lines, parseMarked(task.proof.goal).lines);
}

/** Keys pressed, those that type text apart from those that say what to do. */
export interface KeyCost {
  /** Everything but typed text: Esc, and what stands after : / ? too. */
  command: number;
  /** Text typed in Insert and Replace mode. A letter typed wrong and taken back at once costs nothing. */
  typed: number;
}

const TYPING: ReadonlySet<Mode> = new Set<Mode>(["insert", "replace"]);
const DELETES: ReadonlySet<VimKey> = new Set(["<BS>", "<C-w>", "<C-u>"]);
const size = (state: VimState) => state.lines.reduce((n, line) => n + [...line].length + 1, 0);
const total = (cost: KeyCost) => cost.command + cost.typed;

/** Normal mode, and nothing half typed. */
export const isResting = (state: VimState): boolean => state.mode === "normal" && state.pending === "";

/** The cost, and whether a change that was taken back was left out of it. */
function count(task: Pick<VimTask, "start" | "before">, keys: readonly VimKey[]): { cost: KeyCost; slip: boolean } {
  let state = startTask(task);
  const sum: KeyCost = { command: 0, typed: 0 };
  /** Of the command that is not finished yet. */
  let now: KeyCost = { command: 0, typed: 0 };
  /** Letters typed since the last move, which a Backspace may take back for free. */
  let fresh = 0;
  let lastChange: KeyCost | null = null;
  /** What was left out: a change and its `u`. */
  let slip: KeyCost | null = null;
  /** What the keys of `before` began is a part of the task. Only after it can the learner slip. */
  let own = isResting(state);

  for (const key of keys) {
    const { state: next, events } = press(state, key);
    if (!TYPING.has(state.mode) || state.pending !== "") now.command++;
    else if (DELETES.has(key)) {
      const back = Math.min(fresh, Math.max(0, size(state) - size(next)));
      fresh -= back;
      now.typed -= back;
      if (key !== "<BS>") now.command++;
      else if (back === 0) now.typed++;
    } else if (isTextKey(key) || key === "<CR>" || key === "<Tab>") {
      now.typed++;
      fresh++;
    } else {
      now.command++;
      fresh = 0;
    }
    state = next;

    for (const event of events) {
      if (event.type !== "command" || event.replayed) continue;
      if (event.name === "u" && event.changed && lastChange && !slip) {
        slip = { command: lastChange.command + now.command, typed: lastChange.typed };
        sum.command -= lastChange.command;
        sum.typed -= lastChange.typed;
        lastChange = null;
      } else {
        sum.command += now.command;
        sum.typed += now.typed;
        if (event.changed) lastChange = !own || event.name === "u" || event.name === "<C-r>" ? null : now;
      }
      now = { command: 0, typed: 0 };
      fresh = 0;
    }
    own ||= isResting(state);
  }
  const cost = { command: sum.command + now.command, typed: sum.typed + now.typed };
  // Nothing else was pressed, so this was the way and no slip.
  return slip && total(cost) === 0 ? { cost: slip, slip: false } : { cost, slip: slip !== null };
}

/**
 * What the keys cost. One change that was taken back, and the `u` that did it, are left out: everybody may slip once.
 */
export function keyCost(task: Pick<VimTask, "start" | "before">, keys: readonly VimKey[]): KeyCost {
  return count(task, keys).cost;
}

/** Whether a change that was taken back is left out of `keyCost`: then the number is smaller than what was pressed. */
export function isSlipLeftOut(task: Pick<VimTask, "start" | "before">, keys: readonly VimKey[]): boolean {
  return count(task, keys).slip;
}

const answers = (task: VimTask) => [task.best, ...(task.also ?? [])].map((keys) => keyCost(task, parseKeys(keys)));

/** The cost of a good answer: the longest of `best` and `also`. */
export function parOf(task: VimTask): KeyCost {
  return answers(task).reduce((a, b) => (total(b) > total(a) ? b : a));
}

export type Rating = "par" | "near" | "long";

/** How a try compares with a good answer. */
export function rate(cost: KeyCost, par: KeyCost): Rating {
  const over = total(cost) - total(par);
  if (over <= 0) return "par";
  return over <= Math.max(2, Math.floor(total(par) / 5)) ? "near" : "long";
}

/** Whether a try is short enough to count in a check: a long way round shows that the command was not known. */
export function withinCheck(task: VimTask, cost: KeyCost): boolean {
  const all = answers(task);
  const command = Math.max(...all.map((a) => a.command));
  const typed = Math.max(...all.map((a) => a.typed));
  return cost.command <= Math.floor(1.5 * command + 2) && cost.typed <= Math.floor(1.5 * typed + 5);
}
