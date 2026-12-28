/** Puts a round together: what to do, one after another (docs/VIM.md, "Practice"). Pure. */
import type { VimHint, VimQuestion, VimTask } from "@/content/vim/types";
import { VIM_HABITS } from "@/content/vim/habits";
import type { Rng } from "@/engine/rng";
import { makeEdit, makePredict, makeSay, makeSlow } from "@/engine/vim/generate";
import type { PredictItem, SayItem, SlowItem } from "@/engine/vim/generate.types";
import type { VimHabitNote } from "../notes";
import type { VimNotes } from "../read";
import { ROUND_TASKS, type VimModeId } from "./catalog";
import { SHORTEST_ROUND, mixCommand, pickReviews, pickTasks, takeMixed, taskKey, weightOf } from "./pick";
import type { Pools } from "./session";
import { usableSkills } from "./wants";

export type RoundItem =
  | { kind: "task"; task: VimTask; hint: VimHint }
  | { kind: "slow"; item: SlowItem; hint: VimHint }
  /** `seed` decides the order of its choices. */
  | { kind: "question"; question: VimQuestion; seed: string }
  | { kind: "say"; item: SayItem }
  | { kind: "predict"; item: PredictItem };

export interface RoundInput {
  pools: Pools;
  notes: VimNotes;
  /** Today's reviews, first the ones to ask first. */
  due: readonly string[];
  seen: ReadonlySet<string>;
  now: number;
  rng: Rng;
}

/** What tells one item from another, for the memory of this visit. */
export function itemKey(item: RoundItem): string {
  switch (item.kind) {
    case "task":
      return taskKey(item.task);
    case "slow":
      return `${item.item.habit}\n${taskKey(item.item.task)}`;
    case "question":
      return item.question.ask + (item.question.text ?? "");
    case "say":
      return `${item.item.say}\n${item.item.start}`;
    case "predict":
      return `${item.item.keys}\n${item.item.start}`;
  }
}

/** Generated items to choose from, for each one that is wanted. */
const CHOICE = 3;
/** So many more, where making them takes long: two of the same kind never follow each other. */
const SPARE = 4;
/** The makers may find nothing for the few commands of a beginner, or the same again. */
const MOST_TRIES = 6;

/** Asks a maker until there are enough different items that were not seen, or it has no more ideas. */
function gather<T>(make: () => T | null, keyOf: (item: T) => string, wanted: number, seen: ReadonlySet<string>): T[] {
  const found = new Map<string, T>();
  const old = new Map<string, T>();
  for (let n = 0; n < wanted * MOST_TRIES && found.size < wanted; n++) {
    const item = make();
    if (item) (seen.has(keyOf(item)) ? old : found).set(keyOf(item), item);
  }
  return [...found.values(), ...[...old.values()].slice(0, Math.max(0, wanted - found.size))];
}

/** How often a slow way is trained: the learner's own ones first, the more often they were seen the more. */
export function habitWeight(note: VimHabitNote | undefined): number {
  return 1 + 3 * Math.min(4, Math.max(0, (note?.n ?? 0) - (note?.fixed ?? 0)));
}

export function buildRound(mode: VimModeId, { pools, notes, due, seen, now, rng }: RoundInput): RoundItem[] {
  const met = new Set(Object.keys(notes.skills));
  const usable = usableSkills(met);
  /** With too few commands for a round, it asks for a little more than was met. */
  const wider = new Set([...usable, ...usableSkills(new Set())]);
  const made = <T>(make: (from: ReadonlySet<string>) => T | null, keyOf: (item: T) => string, wanted: number) => {
    const items = gather(() => make(usable), keyOf, wanted, seen);
    return items.length >= SHORTEST_ROUND ? items : gather(() => make(wider), keyOf, wanted, seen);
  };
  const weight = (id: string) => weightOf(notes.skills[id], now);
  /** What is new is asked with the keys one press away, and without a word about help. */
  const hintFor = (task: VimTask): VimHint => (task.skills.every((id) => met.has(id)) ? "unaided" : "prompted");
  const asTask = (task: VimTask): RoundItem => ({ kind: "task", task, hint: hintFor(task) });
  const asQuestion = (question: VimQuestion): RoundItem => ({ kind: "question", question, seed: `${rng.next()}` });
  const input = { tasks: pools.tasks, notes: notes.skills, seen, now, rng };
  const mixed = <T extends { skills: readonly string[] }>(items: readonly T[], count: number) => takeMixed(items, { commandOf: (i) => i.skills[0], weight, rng, count });

  switch (mode) {
    case "review":
      return pickReviews(due, { ...input, questions: pools.questions }).map((item) => (item.kind === "task" ? asTask(item.task) : asQuestion(item.question)));

    case "edit": {
      const fresh = gather<VimTask>(() => makeEdit(rng, usable), taskKey, ROUND_TASKS / 2, seen);
      const own = pickTasks(mode, { ...input, count: ROUND_TASKS - fresh.length });
      return takeMixed([...own, ...fresh], { commandOf: (t) => mixCommand(mode, t), weight, rng, count: ROUND_TASKS }).map(asTask);
    }

    case "say": {
      const items = made((from) => makeSay(rng, from), (i) => `${i.say}\n${i.start}`, CHOICE * ROUND_TASKS);
      return mixed(items, ROUND_TASKS).map((item) => ({ kind: "say", item }));
    }

    case "predict": {
      const items = made((from) => makePredict(rng, from), (i) => `${i.keys}\n${i.start}`, CHOICE * ROUND_TASKS);
      const round: RoundItem[] = mixed(items, ROUND_TASKS).map((item) => ({ kind: "predict", item }));
      const spare = rng.shuffle(pools.questions.filter((q) => q.runs && q.skills.every((id) => usable.has(id))));
      return [...round, ...spare.slice(0, ROUND_TASKS - round.length).map(asQuestion)];
    }

    case "slow": {
      const habits = VIM_HABITS.map((h) => h.id);
      const weights = habits.map((id) => habitWeight(notes.habits[id]));
      const items = made((from) => makeSlow(rng, from, rng.weighted(habits, weights)), (i) => `${i.habit}\n${taskKey(i.task)}`, SPARE + ROUND_TASKS);
      return takeMixed(items, { commandOf: (i) => i.habit, weight: (id) => habitWeight(notes.habits[id]), rng, count: ROUND_TASKS }).map((item) => ({ kind: "slow", item, hint: hintFor(item.task) }));
    }

    default:
      return pickTasks(mode, input).map(asTask);
  }
}
