/**
 * The coach: sees the slow ways of `VIM_HABITS` in what somebody pressed, and says at most one thing after a task.
 * It speaks only about commands the learner has met, and only when the try was not already a good one.
 */
import { VIM_HABITS, vimHabit, waysOf } from "@/content/vim/habits";
import { skillsUsed } from "@/content/vim/match";
import type { VimTask } from "@/content/vim/types";
import type { Advice, Habit } from "./coach.types";
import { press } from "./index";
import { parseKeys } from "./keys";
import { keyCost, parOf, rate, startTask } from "./task";
import type { CommandEvent, InsertKeyEvent, VimKey, VimState } from "./types";

/** A command or a special key while typing, as the learner's own fingers did it, with the text it met. */
interface Step {
  event: CommandEvent | InsertKeyEvent;
  before: VimState;
}

function stepsOf(start: VimState, keys: readonly VimKey[]): Step[] {
  const steps: Step[] = [];
  let state = start;
  /** The state in which the command that is being typed began. */
  let before = start;
  for (const key of keys) {
    const pressed = press(state, key);
    for (const event of pressed.events) {
      if (event.type === "mode" || event.replayed) continue;
      steps.push({ event, before });
      if (event.type === "command") before = pressed.state;
    }
    state = pressed.state;
  }
  return steps;
}

type Test = (step: Step | undefined) => boolean;

const command = (step: Step | undefined): CommandEvent | null => (step?.event.type === "command" ? step.event : null);
/** A plain command with one of these names and no count. */
const plain =
  (...names: string[]): Test =>
  (step) => {
    const e = command(step);
    return e !== null && e.operator === null && e.count === null && !e.failed && names.includes(e.name);
  };
const operator =
  (operators: string, ...names: string[]): Test =>
  (step) => {
    const e = command(step);
    return e !== null && e.operator !== null && operators.split(" ").includes(e.operator) && !e.failed && (names.length === 0 || names.includes(e.name));
  };
const typedKey =
  (...keys: VimKey[]): Test =>
  (step) =>
    step?.event.type === "insert-key" && keys.includes(step.event.key);

const keysOf = (steps: readonly Step[]): VimKey[] => steps.flatMap(({ event }) => (event.type === "command" ? event.keys : [event.key]));

/** The longest stretch of steps that all pass one of the tests, when it has at least `n`. */
function runOf(steps: readonly Step[], n: number, ...tests: Test[]): VimKey[] | null {
  let best: VimKey[] | null = null;
  for (const test of tests) {
    let from = 0;
    for (let i = 0; i <= steps.length; i++) {
      if (i < steps.length && test(steps[i])) continue;
      if (i - from >= n && (!best || i - from > best.length)) best = keysOf(steps.slice(from, i));
      from = i + 1;
    }
  }
  return best;
}

/** The first place where these tests pass one after another. */
function inRow(steps: readonly Step[], ...tests: Test[]): VimKey[] | null {
  for (let i = 0; i + tests.length <= steps.length; i++) if (tests.every((t, k) => t(steps[i + k]))) return keysOf(steps.slice(i, i + tests.length));
  return null;
}

/** Commands only: keys pressed while typing stand between two commands and would hide that they are neighbours. */
const commandsOf = (steps: readonly Step[]) => steps.filter((s) => s.event.type === "command");

function wordUnder(state: VimState): string | null {
  const chars = [...state.lines[state.cursor.line]];
  const inWord = (i: number) => i >= 0 && i < chars.length && /[\p{L}\p{N}_]/u.test(chars[i]);
  if (!inWord(state.cursor.col)) return null;
  let from = state.cursor.col;
  let to = from;
  while (inWord(from - 1)) from--;
  while (inWord(to + 1)) to++;
  return chars.slice(from, to + 1).join("");
}

const NAMED_THING = /^(?:i|a)(?:[wWps([{<"'`t])$/;
const COPIES: Test = operator("y");
const REMOVES: Test = (s) => {
  const e = command(s);
  return e !== null && e.changed && e.register === null && (["d", "c"].includes(e.operator ?? "") || ["D", "C", "x", "s", "S"].includes(e.name));
};

/** How each habit shows. Two of the list never show in keys alone, so practice trains them but nobody is told. */
const SIGNS: Readonly<Record<string, (steps: readonly Step[], commands: readonly Step[]) => VimKey[] | null>> = {
  "steps-sideways": (_, c) => runOf(c, 5, plain("l"), plain("h")),
  "steps-down": (_, c) => runOf(c, 5, plain("j"), plain("k")),
  "arrow-keys": (_, c) => runOf(c, 3, plain("<Left>", "<Right>", "<Up>", "<Down>")),
  "arrows-typing": (s) => runOf(s, 3, typedKey("<Left>", "<Right>", "<Up>", "<Down>")),
  "many-words": (_, c) => runOf(c, 4, plain("w"), plain("b"), plain("e"), plain("W"), plain("B"), plain("E")),
  "delete-one-by-one": (_, c) => runOf(c, 4, plain("x"), plain("X")),
  "lines-one-by-one": (_, c) => runOf(c, 3, (s) => operator("d", "line")(s) && command(s)?.count === null),
  "backspace-typing": (s) => runOf(s, 5, typedKey("<BS>")),
  "end-then-append": (_, c) => inRow(c, plain("$"), plain("a")),
  "start-then-insert": (_, c) => inRow(c, plain("^"), plain("i")) ?? inRow(c, (s) => plain("0")(s) && !/^\s/.test(s!.before.lines[s!.before.cursor.line]), plain("i")),
  "end-then-enter": (_, c) => inRow(c, (s) => plain("A")(s) && command(s)?.keys[1] === "<CR>"),
  "up-then-open": (_, c) => inRow(c, plain("k"), plain("o")),
  "delete-then-insert": (_, c) =>
    inRow(c, (s) => operator("d")(s) && command(s)?.name !== "line" && command(s)?.name !== "$", (s) => plain("i")(s) && command(s)!.typed > 0),
  "delete-end-append": (_, c) => inRow(c, (s) => plain("D")(s) || operator("d", "$")(s), plain("a", "A")),
  "back-then-word": (_, c) => inRow(c, plain("b"), operator("c d", "w", "e")),
  "find-same-again": (_, c) => {
    const i = c.findIndex((s, k) => plain("f", "t", "F", "T")(s) && plain(command(s)!.name)(c[k + 1]) && command(c[k + 1])!.arg === command(s)!.arg);
    return i < 0 ? null : keysOf(c.slice(i, i + 2));
  },
  "find-then-back": (_, c) => inRow(c, plain("f"), plain("h")),
  "select-then-act": (_, c) =>
    inRow(c, plain("v"), (s) => command(s)?.operator === null && NAMED_THING.test(command(s)!.name), operator("d c y gu gU g~", "selection")),
  "lines-then-delete": (_, c) => {
    const at = c.findIndex(plain("V"));
    if (at < 0) return null;
    let end = at + 1;
    while (command(c[end])?.operator === null && ["j", "k"].includes(command(c[end])!.name)) end++;
    return end > at + 1 && operator("d y", "selection")(c[end]) ? keysOf(c.slice(at, end + 1)) : null;
  },
  "same-change-again": (_, c) => {
    const changes = c.filter((s) => command(s)?.changed);
    const same = (a: Step, b: Step) => keysOf([a]).length >= 3 && keysOf([a]).join() === keysOf([b]).join();
    const i = changes.findIndex((s, k) => k > 0 && same(changes[k - 1], s));
    return i < 0 ? null : keysOf([changes[i]]);
  },
  "same-change-many": (_, c) => {
    const dots = c.filter(plain(".")).length;
    return dots >= 4 && c.filter(plain("n")).length >= 3 ? keysOf(c.filter(plain(".", "n"))) : null;
  },
  "type-the-search": (_, c) => {
    const s = c.find((x) => plain("/")(x) && command(x)!.arg !== "" && command(x)!.arg === wordUnder(x.before));
    return s ? keysOf([s]) : null;
  },
  "lost-copy": (_, c) => {
    // Copied, then deleted something, then pasted the wrong text and took it back.
    const wanted: Test[] = [COPIES, REMOVES, (s) => plain("p", "P")(s) && command(s)?.register === null, plain("u")];
    let at = 0;
    for (const s of c) if (at < wanted.length && wanted[at](s)) at++;
    return at === wanted.length ? ["p", "u"] : null;
  },
};

/** The ids of the habits that can be seen in somebody's keys. */
export const SEEN_HABITS: readonly string[] = Object.keys(SIGNS);

/** The slow ways in these keys whose better way the learner has met, in the order of `VIM_HABITS`. */
export function findHabits(start: VimState, keys: readonly VimKey[], met: ReadonlySet<string>): Habit[] {
  const steps = stepsOf(start, keys);
  const commands = commandsOf(steps);
  return VIM_HABITS.flatMap((habit) => {
    if (!habit.skills.some((id) => met.has(id))) return [];
    const seen = SIGNS[habit.id]?.(steps, commands);
    return seen ? [{ id: habit.id, keys: seen }] : [];
  });
}

/** The commands of the course in these keys, without the one that had already begun when the box opened. */
function commandsIn(start: VimState, keys: string): ReadonlySet<string> {
  const own = stepsOf(start, parseKeys(keys)).filter(({ event, before }) => event.type !== "command" || event.mode !== "normal" || (before.mode !== "insert" && before.mode !== "replace"));
  return skillsUsed(own.map((s) => s.event));
}

/**
 * What to say about a slow way when these keys are shown as the better one: about a command that is in them and that the
 * learner has met. Null when there is none.
 */
export function betterWay(habitId: string, used: ReadonlySet<string>, met: ReadonlySet<string>): string | null {
  const habit = vimHabit(habitId);
  return (habit && waysOf(habit).find(([id]) => used.has(id) && met.has(id))?.[1]) ?? null;
}

/** One thing to say after a try that reached its goal, or null when it was good. */
export function advise(task: VimTask, keys: readonly VimKey[], met: ReadonlySet<string>): Advice | null {
  const cost = keyCost(task, keys);
  const rating = rate(cost, parOf(task));
  if (rating === "par") return null;

  const start = startTask(task);
  const inBest = new Set(findHabits(start, parseKeys(task.best), met).map((h) => h.id));
  const used = commandsIn(start, task.best);
  const habits = findHabits(start, keys, met)
    .filter((h) => !inBest.has(h.id))
    .sort((a, b) => b.keys.length - a.keys.length);
  for (const { id } of habits) {
    const say = betterWay(id, used, met);
    if (say) return { kind: "habit", habit: id, keys: task.best, say };
  }
  if (rating === "near") return null;
  const best = keyCost(task, parseKeys(task.best));
  return { kind: "shorter", keys: task.best, say: task.why ?? `You used ${cost.command + cost.typed} keys. There is a way with ${best.command + best.typed}.` };
}
