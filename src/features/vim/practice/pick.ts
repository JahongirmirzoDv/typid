/**
 * Which tasks a round takes (docs/VIM.md, "Practice"): only commands that were met, weak and due ones more often,
 * nothing that was seen in this visit, never the same command twice in a row, and no sentence twice while there are
 * others. Pure: chance, time and what was seen are passed in, so the same seed gives the same round.
 */
import { lightsOf, vimSkill } from "@/content/vim/skills";
import type { VimQuestion, VimStageId, VimTask } from "@/content/vim/types";
import { DAY_MS, isDue } from "@/engine/review";
import type { Rng } from "@/engine/rng";
import type { VimKnowledge } from "@/engine/vimSkill";
import { ROUND_TASKS, type VimModeId } from "./catalog";
import { MODE_WANTS, wantedTasks } from "./wants";

/** Fewer tasks than this are no round: then it asks for a little more than was met. */
export const SHORTEST_ROUND = 5;
/** Due commands that one task may review. */
const DUE_IN_ONE = 3;

export interface PickInput {
  tasks: readonly VimTask[];
  /** What is known about each command that was met. */
  notes: Readonly<Record<string, VimKnowledge>>;
  /** Keys (`taskKey`) of what was seen in this visit, the oldest first. */
  seen: ReadonlySet<string>;
  /** The end of the learner's day (`endOfDay`): what falls due this evening is due all day. */
  until: number;
  rng: Rng;
  count?: number;
}

export function taskKey(task: Pick<VimTask, "id" | "say" | "start">): string {
  return task.id ?? `${task.say}\n${task.start}`;
}

/** How much a command needs practice: 1 when it is learned and nothing is due. */
export function weightOf(note: VimKnowledge | undefined, until: number): number {
  if (!note) return 3;
  let weight = 1;
  if (isDue(note.review, until)) weight += 3;
  if (!note.do.lit) weight += 1;
  if (!note.choose.lit) weight += 1;
  if (note.missed > 0 && !(note.do.lit && note.choose.lit)) weight += 1;
  return weight;
}

/** The command that a task counts as when a round is mixed: in a round about the dot, the change that it repeats. */
export function mixCommand(mode: VimModeId, task: VimTask): string {
  const { about } = MODE_WANTS[mode];
  return task.skills.find((id) => id !== about) ?? task.skills[0];
}

/** Puts a list in a random order in which two of a kind stand side by side only when there is no other way. */
export function arrange<T>(items: readonly T[], kindOf: (item: T) => string, rng: Rng): T[] {
  const left = new Map<string, T[]>();
  for (const item of rng.shuffle(items)) left.set(kindOf(item), [...(left.get(kindOf(item)) ?? []), item]);
  const out: T[] = [];
  let last: string | null = null;
  for (let n = items.length; n > 0; n--) {
    const kinds = [...left].filter(([, list]) => list.length > 0);
    const others = kinds.filter(([kind]) => kind !== last);
    const open = others.length > 0 ? others : kinds;
    // A kind that fills half of what is left has to come now, or its last ones end up together.
    const urgent = open.find(([, list]) => 2 * list.length > n);
    const [kind, list] = urgent ?? rng.weighted(open, open.map(([, l]) => l.length));
    out.push(list.pop()!);
    last = kind;
  }
  return out;
}

const unmetIn = ({ skills }: Pick<VimTask, "skills">, notes: PickInput["notes"]) => skills.filter((id) => !notes[id]).length;

/** The tasks a round may use, best choice first where there are too few. */
function candidates(mode: VimModeId, { tasks, notes, count = ROUND_TASKS }: PickInput): VimTask[] {
  const fitting = wantedTasks(mode, tasks);
  if (Object.keys(notes).length === 0 && MODE_WANTS[mode].stages === null) return fitting;
  const own = fitting.filter((t) => unmetIn(t, notes) === 0);
  if (own.length >= SHORTEST_ROUND) return own;
  // The mode is tried before its unit: the pools begin with what is easiest.
  if (own.length === 0) return fitting.slice(0, 2 * count);
  const more = fitting.filter((t) => !own.includes(t)).sort((a, b) => unmetIn(a, notes) - unmetIn(b, notes));
  return [...own, ...more.slice(0, SHORTEST_ROUND - own.length)];
}

/** The tasks of one round. */
export function pickTasks(mode: VimModeId, input: PickInput): VimTask[] {
  const { notes, seen, until, rng, count = ROUND_TASKS } = input;
  const all = candidates(mode, input);
  const wanted = Math.min(count, all.length);
  const commandOf = (task: VimTask) => mixCommand(mode, task);
  const prefers = MODE_WANTS[mode].prefers ?? (() => false);

  const fresh = all.filter((t) => !seen.has(taskKey(t)));
  const order = [...seen];
  const old = all.filter((t) => seen.has(taskKey(t))).sort((a, b) => order.indexOf(taskKey(a)) - order.indexOf(taskKey(b)));
  const open = fresh.length >= wanted ? fresh : [...fresh, ...old.slice(0, wanted - fresh.length)];

  return takeMixed(open, { commandOf, sayOf: (t) => t.say, weight: (id) => weightOf(notes[id], until), chance: (t) => (prefers(t) ? 4 : 1), rng, count: wanted });
}

export interface MixRules<T> {
  commandOf(item: T): string;
  /** What the learner reads. */
  sayOf(item: T): string;
  /** How much a command needs practice. */
  weight(command: string): number;
  /** Among the items of one command. Left out: all alike. */
  chance?(item: T): number;
  rng: Rng;
  count: number;
}

/**
 * Takes items by the weight of their commands, no sentence twice and no command for more than half of them as long as
 * there are others, and puts them in a mixed order.
 */
export function takeMixed<T>(open: readonly T[], { commandOf, sayOf, weight, chance = () => 1, rng, count }: MixRules<T>): T[] {
  const wanted = Math.min(count, open.length);
  /** More than half of a round about one command cannot be mixed. */
  const most = Math.ceil(wanted / 2);
  const round: T[] = [];
  const taken: Record<string, number> = {};
  const said = new Set<string>();
  while (round.length < wanted) {
    const rest = open.filter((t) => !round.includes(t));
    const news = rest.filter((t) => !said.has(sayOf(t)));
    const left = news.length > 0 ? news : rest;
    const mixable = left.filter((t) => (taken[commandOf(t)] ?? 0) < most);
    const groups = new Map<string, T[]>();
    for (const t of mixable.length > 0 ? mixable : left) groups.set(commandOf(t), [...(groups.get(commandOf(t)) ?? []), t]);
    const commands = [...groups.keys()];
    const command = rng.weighted(commands, commands.map((id) => weight(id) / (1 + (taken[id] ?? 0))));
    const group = groups.get(command)!;
    const item = rng.weighted(group, group.map(chance));
    round.push(item);
    said.add(sayOf(item));
    taken[command] = (taken[command] ?? 0) + 1;
  }
  return arrange(round, commandOf, rng);
}

export type ReviewItem =
  /** `due`: the commands it reviews. */
  | { kind: "task"; task: VimTask; due: readonly string[] }
  | { kind: "question"; question: VimQuestion; due: readonly string[] };

const doesOf = (id: string) => lightsOf(vimSkill(id)!).includes("do");

/**
 * Today's reviews. Every due command gets a goal to reach with it, because only that moves its review on; one task may do
 * for three of them. While its Know light is out it gets a question too, as long as the round keeps to ten. A command
 * that can only be known gets the question alone.
 */
export function pickReviews(due: readonly string[], input: PickInput & { questions: readonly VimQuestion[] }): ReviewItem[] {
  const { notes, seen, rng, questions, count = ROUND_TASKS } = input;
  const ids = due.filter((id) => vimSkill(id));
  const tasks = wantedTasks("review", input.tasks);
  const items: ReviewItem[] = [];
  const ask = (id: string) => {
    const having = questions.filter((q) => q.skills.includes(id));
    // A question may name other commands too. One that was not met yet would be a guess, and count against the learner.
    const met = having.filter((q) => unmetIn(q, notes) === 0);
    const about = rng.shuffle(met.length > 0 ? met : having);
    const question = about.find((q) => !seen.has(q.ask + (q.text ?? ""))) ?? about[0];
    if (question) items.push({ kind: "question", question, due: [id] });
  };

  const left = new Set(ids.filter(doesOf));
  for (const id of ids) {
    if (!left.has(id)) continue;
    const having = tasks.filter((t) => t.skills.includes(id));
    // Only what was met. A placement can leave copying met and pasting not: then the task that asks for the least more,
    // because a question alone would never move the review on.
    const least = Math.min(...having.map((t) => unmetIn(t, notes)));
    const mine = having.filter((t) => unmetIn(t, notes) === least);
    // What has not been done yet must be what the task is about. What is only waiting to be chosen may stand in a mix.
    const about = mine.filter((t) => t.skills[0] === id);
    const from = notes[id]?.do.lit === false && about.length > 0 ? about : mine;
    if (from.length === 0) {
      ask(id);
      left.delete(id);
      continue;
    }
    const covers = (t: VimTask) => t.skills.filter((x) => left.has(x)).length;
    const score = (t: VimTask) => Math.min(DUE_IN_ONE, covers(t)) + (seen.has(taskKey(t)) ? 0 : 4);
    const best = Math.max(...from.map(score));
    const task = rng.pick(from.filter((t) => score(t) === best));
    const reviewed = [id, ...task.skills.filter((x) => x !== id && left.has(x))].slice(0, DUE_IN_ONE);
    for (const x of reviewed) left.delete(x);
    items.push({ kind: "task", task, due: reviewed });
  }

  for (const id of ids) if (!doesOf(id)) ask(id);
  for (const id of ids) if (doesOf(id) && notes[id]?.know.lit === false && items.length < count) ask(id);
  return arrange(items, (item) => (item.kind === "task" ? item.task.skills[0] : item.question.skills[0]), rng);
}

/** Monday to Sunday: the week begins easy and ends hard. */
const WEEK: readonly VimStageId[] = ["start", "type", "grammar", "aim", "objects", "search", "visual"];
/** Weeks after which Sunday and Saturday look into other stages. */
const HARDER: Partial<Record<VimStageId, readonly VimStageId[]>> = { visual: ["visual", "shape", "ex"] };

/** Days since 1 January 1970, for a day as "YYYY-MM-DD". That day was a Thursday. */
const dayNumber = (day: string) => Math.round(Date.parse(day) / DAY_MS);

/** The stage whose pool holds the Edit of the day, so that only one has to be loaded. */
export function dailyStage(day: string): VimStageId {
  const n = dayNumber(day);
  const stage = WEEK[(n + 3) % 7];
  const turn = HARDER[stage];
  return turn ? turn[weekOf(n) % turn.length] : stage;
}
const weekOf = (n: number) => Math.floor((n + 3) / 7);

/** The same task for everybody on this day, and no task again until all of its stage had their turn. */
export function dailyTask(day: string, poolOf: (stage: VimStageId) => readonly VimTask[]): VimTask {
  const stage = dailyStage(day);
  const tasks = wantedTasks("edit", poolOf(stage));
  const turn = Math.floor(weekOf(dayNumber(day)) / (HARDER[WEEK[(dayNumber(day) + 3) % 7]]?.length ?? 1));
  // 7 shares no factor with most lengths, so neighbours in the pool, which are alike, are far apart.
  const step = [7, 11, 13].find((s) => tasks.length % s !== 0) ?? 1;
  return tasks[(turn * step) % tasks.length];
}
