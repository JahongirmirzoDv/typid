/** What came of a round: the numbers and the few sentences at its end (docs/VIM.md, "Practice"). Pure. */
import { VIM_SKILLS, lightsOf } from "@/content/vim/skills";
import type { VimLight, VimTask } from "@/content/vim/types";
import { run } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import { keyCost, startTask, type Rating } from "@/engine/vim/task";
import type { VimEvent, VimKey } from "@/engine/vim/types";
import { CHOOSE_DAYS, DO_DAYS, KNOW_DAYS, isLearned, type VimKnowledge } from "@/engine/vimSkill";
import type { VimDone } from "../scoring";

/** How one task or question of a round ended. */
export interface Outcome {
  kind: "task" | "question";
  finished: boolean;
  right: boolean;
  ms: number;
  /** The first is what it was about. */
  skills: readonly string[];
  /** Keys pressed, and those of the short way. Null where keys do not count. */
  keys: number | null;
  par: number | null;
  rating: Rating | null;
  helped: boolean;
  /** Id of the slow habit that the coach saw. */
  habit?: string;
  /** For the Dot drill. */
  repeats?: Repeats;
}

/** How many keys a try took. */
export function keysUsed(task: VimTask, keys: readonly VimKey[]): number {
  const cost = keyCost(task, keys);
  return cost.command + cost.typed;
}
/**
 * How many the answer takes that is shown. A longer one of ours is good enough for the stars, but where numbers stand
 * side by side, or a sentence says that nothing is shorter, only this one is true.
 */
export const keysOfPar = (task: VimTask): number => keysUsed(task, parseKeys(task.best));
/** "1 key", "5 keys" */
export const keysText = (n: number): string => `${n} ${n === 1 ? "key" : "keys"}`;

export const doneOf = ({ kind, finished, right, ms }: Outcome): VimDone => ({ kind, finished, right, ms });

export type Why = "skipped" | "helped" | "wrong" | "long";

export interface Summary {
  total: number;
  finished: number;
  right: number;
  /** Of what was reached without help: keys pressed, and what the short way takes. */
  keys: number;
  short: number;
  /** What went well, in one sentence. */
  well: string;
  /** The one thing to train next: a command and what happened with it, or a slow habit that came back. */
  next: { skill: string; why: Why } | { habit: string } | null;
}

const COST: Readonly<Record<Why, number>> = { skipped: 3, helped: 3, wrong: 3, long: 2 };

function troubleOf(o: Outcome): Why | null {
  // An answer that was shown is not finished either, but nobody skipped it.
  if (!o.finished && o.kind === "task") return "skipped";
  if (o.helped) return "helped";
  if (o.kind === "question") return o.right ? null : "wrong";
  return o.rating === "long" ? "long" : null;
}

/** A slow habit seen this often in one round is worth more than any single command. */
const HABIT_AGAIN = 2;

function nextOf(outcomes: readonly Outcome[]): Summary["next"] {
  const habits = outcomes.flatMap((o) => o.habit ?? []);
  const count = (habit: string) => habits.filter((h) => h === habit).length;
  const [habit] = [...new Set(habits)].sort((a, b) => count(b) - count(a));
  if (habit && count(habit) >= HABIT_AGAIN) return { habit };

  const cost = new Map<string, { sum: number; why: Why; worst: number }>();
  for (const o of outcomes) {
    const why = troubleOf(o);
    const skill = o.skills[0];
    if (!why || skill === undefined) continue;
    const was = cost.get(skill) ?? { sum: 0, why, worst: 0 };
    cost.set(skill, { sum: was.sum + COST[why], why: COST[why] > was.worst ? why : was.why, worst: Math.max(was.worst, COST[why]) });
  }
  const [top] = [...cost].sort(([, a], [, b]) => b.sum - a.sum);
  return top ? { skill: top[0], why: top[1].why } : habit ? { habit } : null;
}

function wellOf(outcomes: readonly Outcome[]): string {
  const total = outcomes.length;
  const right = outcomes.filter((o) => o.right).length;
  const finished = outcomes.filter((o) => o.finished).length;
  if (outcomes.every((o) => o.kind === "question")) {
    if (right > 0) return right === total ? `All ${total} right.` : `${right} of ${total} right.`;
    return finished > 0 ? "Every wrong answer showed you something new." : `You looked at ${total} answers. That is a start.`;
  }

  const tasks = outcomes.filter((o) => o.kind === "task");
  const short = tasks.filter((o) => o.finished && !o.helped && o.rating !== null && o.rating !== "long").length;
  if (right === total) return short === tasks.length ? "Every one at the first try, the short way." : "Every one at the first try.";
  if (short * 2 >= tasks.length) return `${short} of ${tasks.length} the short way.`;
  if (right > finished / 2) return `${right} of ${total} at the first try.`;
  return finished > 0 ? `You reached ${finished} of ${total}.` : `You looked at ${total} new tasks. That is a start.`;
}

export function summarize(outcomes: readonly Outcome[]): Summary {
  const own = outcomes.filter((o) => o.finished && !o.helped && o.keys !== null && o.par !== null);
  return {
    total: outcomes.length,
    finished: outcomes.filter((o) => o.finished).length,
    right: outcomes.filter((o) => o.right).length,
    keys: own.reduce((n, o) => n + o.keys!, 0),
    short: own.reduce((n, o) => n + o.par!, 0),
    well: outcomes.length === 0 ? "" : wellOf(outcomes),
    next: nextOf(outcomes),
  };
}

/** Stars for one edit: how near it was to the short way. None without reaching it alone. */
export function starsOf({ finished, helped, rating }: Pick<Outcome, "finished" | "helped" | "rating">): 0 | 1 | 2 | 3 {
  if (!finished || helped || rating === null) return 0;
  return rating === "par" ? 3 : rating === "near" ? 2 : 1;
}

export interface Moved {
  skill: string;
  light: VimLight;
  /** Days it was right on, and the days that turn the light on. */
  days: number;
  of: number;
  lit: boolean;
  learned: boolean;
}

const DAYS: Readonly<Record<VimLight, number>> = { know: KNOW_DAYS, do: DO_DAYS, choose: CHOOSE_DAYS };
type Notes = Readonly<Record<string, VimKnowledge>>;

/** The commands that moved on between two readings of the notes: learned ones first, then new lights, then new days. */
export function movedOn(before: Notes, after: Notes): Moved[] {
  const moved = VIM_SKILLS.flatMap((skill): Moved[] => {
    const now = after[skill.id];
    if (!now) return [];
    const was = before[skill.id];
    const lights = lightsOf(skill);
    // One line for each command: a new light rather than a new day.
    const steps = lights
      .filter((light) => !was?.[light].lit && (now[light].lit || now[light].streak > (was?.[light].streak ?? 0)))
      .map((light) => ({ skill: skill.id, light, days: now[light].streak, of: DAYS[light], lit: now[light].lit, learned: isLearned(now, lights) }));
    return steps.sort((a, b) => Number(b.lit) - Number(a.lit)).slice(0, 1);
  });
  const rank = (m: Moved) => (m.learned ? 2 : m.lit ? 1 : 0);
  return moved.sort((a, b) => rank(b) - rank(a));
}

export interface Repeats {
  /** Made with at most one move and one dot. */
  clean: number;
  /** That a good answer makes so. */
  of: number;
}

/** Places that got the change again with at most one move and one dot. */
function cleanDots(events: readonly VimEvent[]): number {
  let clean = 0;
  let moves = 0;
  let changed = false;
  for (const e of events) {
    if (e.type !== "command" || e.replayed || e.failed) continue;
    if (!e.changed) {
      moves++;
      continue;
    }
    if (changed && e.name === "." && moves <= 1) clean++;
    changed = true;
    moves = 0;
  }
  return clean;
}

/** How the change was repeated in a Dot drill, set beside the good answer: not every place can be reached in one move. */
export function cleanRepeats(task: VimTask, events: readonly VimEvent[]): Repeats {
  const of = cleanDots(run(startTask(task), task.best).events);
  return { clean: Math.min(of, cleanDots(events)), of };
}
