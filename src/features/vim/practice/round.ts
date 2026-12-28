/** Puts a round together: what to do, one after another (docs/VIM.md, "Practice"). Pure. */
import type { VimHint, VimQuestion, VimTask } from "@/content/vim/types";
import { VIM_HABITS } from "@/content/vim/habits";
import type { Rng } from "@/engine/rng";
import { makeEdit, makePredict, makeSay, makeSlow } from "@/engine/vim/generate";
import type { PredictItem, SayItem, SlowItem } from "@/engine/vim/generate.types";
import { endOfDay } from "@/store/db";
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
      return SLOW.keyOf(item.item);
    case "question":
      return item.question.ask + (item.question.text ?? "");
    case "say":
      return SAY.keyOf(item.item);
    case "predict":
      return PREDICT.keyOf(item.item);
  }
}

/** Generated items to choose from, for each one that is wanted. */
const CHOICE = 3;
/** So many more, where making them takes long: two of the same kind never follow each other. */
const SPARE = 4;
/** The makers may find nothing for the few commands of a beginner, or the same again. */
const MOST_TRIES = 6;

interface Reading<T> {
  /** `itemKey` without its wrapping. */
  keyOf(item: T): string;
  /** What the learner is asked. The same on another text is still the same request. */
  sayOf(item: T): string;
}

/**
 * Asks a maker until there are enough items that were not seen and that all ask for something else, or it has no more
 * ideas. Only then the same request comes again, and last what was seen.
 */
function gather<T>(make: () => T | null, { keyOf, sayOf }: Reading<T>, wanted: number, seen: ReadonlySet<string>): T[] {
  const found: T[] = [];
  const again: T[] = [];
  const old: T[] = [];
  const keys = new Set<string>();
  const said = new Set<string>();
  for (let n = 0; n < wanted * MOST_TRIES && found.length < wanted; n++) {
    const item = make();
    if (!item || keys.has(keyOf(item))) continue;
    keys.add(keyOf(item));
    if (seen.has(keyOf(item))) old.push(item);
    else if (said.has(sayOf(item))) again.push(item);
    else {
      said.add(sayOf(item));
      found.push(item);
    }
  }
  return found.length >= ROUND_TASKS ? found : [...found, ...again, ...old].slice(0, wanted);
}

const SAY: Reading<SayItem> = { keyOf: (i) => `${i.say}\n${i.start}`, sayOf: (i) => i.say };
/** Its question is always the same, so the keys tell one from another. */
const PREDICT: Reading<PredictItem> = { keyOf: (i) => `${i.keys}\n${i.start}`, sayOf: (i) => i.keys };
const SLOW: Reading<SlowItem> = { keyOf: (i) => `${i.habit}\n${taskKey(i.task)}`, sayOf: (i) => i.task.say };
const TASK: Reading<VimTask> = { keyOf: taskKey, sayOf: (t) => t.say };

/** Slow ways, by their weight. One that these commands cannot show is not tried again: a beginner has only a few. */
function slowMaker(rng: Rng, met: ReadonlySet<string>, weight: (habit: string) => number): () => SlowItem | null {
  let open = VIM_HABITS.map((h) => h.id);
  return () => {
    while (open.length > 0) {
      const habit = rng.weighted(open, open.map(weight));
      const item = makeSlow(rng, met, habit);
      if (item) return item;
      open = open.filter((id) => id !== habit);
    }
    return null;
  };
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
  const made = <T>(maker: (from: ReadonlySet<string>) => () => T | null, read: Reading<T>, wanted: number) => {
    const items = gather(maker(usable), read, wanted, seen);
    return new Set(items.map(read.sayOf)).size >= SHORTEST_ROUND ? items : gather(maker(wider), read, wanted, seen);
  };
  const until = endOfDay(now);
  const weight = (id: string) => weightOf(notes.skills[id], until);
  /** What is new is asked with the keys one press away, and without a word about help. */
  const hintFor = (task: VimTask): VimHint => (task.skills.every((id) => met.has(id)) ? "unaided" : "prompted");
  const asTask = (task: VimTask): RoundItem => ({ kind: "task", task, hint: hintFor(task) });
  const asQuestion = (question: VimQuestion): RoundItem => ({ kind: "question", question, seed: `${rng.next()}` });
  const input = { tasks: pools.tasks, notes: notes.skills, seen, until, rng };
  const mixed = <T extends { skills: readonly string[] }>(items: readonly T[], { sayOf }: Reading<T>, count: number) => takeMixed(items, { commandOf: (i) => i.skills[0], sayOf, weight, rng, count });

  switch (mode) {
    case "review":
      return pickReviews(due, { ...input, questions: pools.questions }).map((item) => (item.kind === "task" ? asTask(item.task) : asQuestion(item.question)));

    case "edit": {
      const fresh = gather<VimTask>(() => makeEdit(rng, usable), TASK, ROUND_TASKS / 2, seen);
      const own = pickTasks(mode, { ...input, count: ROUND_TASKS - fresh.length });
      return takeMixed([...own, ...fresh], { ...TASK, commandOf: (t) => mixCommand(mode, t), weight, rng, count: ROUND_TASKS }).map(asTask);
    }

    case "say": {
      const items = made((from) => () => makeSay(rng, from), SAY, CHOICE * ROUND_TASKS);
      return mixed(items, SAY, ROUND_TASKS).map((item) => ({ kind: "say", item }));
    }

    case "predict": {
      const items = made((from) => () => makePredict(rng, from), PREDICT, CHOICE * ROUND_TASKS);
      const round: RoundItem[] = mixed(items, PREDICT, ROUND_TASKS).map((item) => ({ kind: "predict", item }));
      const spare = rng.shuffle(pools.questions.filter((q) => q.runs && q.skills.every((id) => usable.has(id))));
      return [...round, ...spare.slice(0, ROUND_TASKS - round.length).map(asQuestion)];
    }

    case "slow": {
      const own = (id: string) => habitWeight(notes.habits[id]);
      const items = made((from) => slowMaker(rng, from, own), SLOW, SPARE + ROUND_TASKS);
      return takeMixed(items, { ...SLOW, commandOf: (i) => i.habit, weight: own, rng, count: ROUND_TASKS }).map((item) => ({ kind: "slow", item, hint: hintFor(item.task) }));
    }

    default:
      return pickTasks(mode, input).map(asTask);
  }
}
