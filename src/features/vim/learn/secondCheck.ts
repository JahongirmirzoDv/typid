/**
 * The check after one that was not passed: other tasks for the same commands, in a new order (docs/VIM.md, "How a try is
 * judged"). Pure; the pools are passed in.
 */
import type { VimPool, VimQuestion, VimStageId, VimTask } from "@/content/vim/types";
import { unitOfSkill } from "@/content/vim/units";
import { createRng, type Rng } from "@/engine/rng";
import type { CheckParts } from "./steps";

/** The stages whose pools have tasks for this check. The exam and the big reviews ask for commands from all over the course. */
export function stagesOf(check: CheckParts, own: VimStageId): VimStageId[] {
  const skills = [...check.tasks.map((t) => t.skills[0]), ...(check.questions ?? []).flatMap((q) => (q.about ? [] : q.skills))];
  return [...new Set([own, ...skills.flatMap((id) => unitOfSkill(id)?.stage ?? [])])];
}

/** What stays the same for a task or question that comes back. */
export function itemKey(item: VimTask | VimQuestion): string {
  return "say" in item ? (item.id ?? `${item.say}\n${item.start}`) : `${item.ask}\n${item.text ?? ""}`;
}

export interface SecondCheckInput {
  pools: readonly VimPool[];
  /** The commands taught so far. Nothing else is asked for. */
  allowed: ReadonlySet<string>;
  /** `itemKey`s of what earlier checks have asked. */
  used: ReadonlySet<string>;
  rng: Rng;
}

/** "Fewest keys" is made of these: harder edits, to be tried many times. */
const isGolf = (task: VimTask) => task.id?.includes("-golf-") ?? false;

type Fit<T> = (old: T, candidate: T) => boolean;

/** Finds something else for each of `old`: by the first rule for all of them, then by the next one for those that are left. */
function replace<T extends VimTask | VimQuestion>(old: readonly T[], pool: readonly T[], used: ReadonlySet<string>, rules: readonly Fit<T>[]): T[] {
  const fresh = pool.filter((c) => !used.has(itemKey(c)));
  const found = new Map<T, T>();
  const taken = new Set<T>();
  for (const from of [fresh, pool]) {
    for (const fits of rules) {
      for (const one of old) {
        if (found.has(one)) continue;
        const other = from.find((c) => !taken.has(c) && fits(one, c));
        if (!other) continue;
        found.set(one, other);
        taken.add(other);
      }
    }
  }
  return old.map((one) => found.get(one) ?? one);
}

export function nextCheck({ tasks, questions = [] }: CheckParts, { pools, allowed, used, rng }: SecondCheckInput): Required<CheckParts> {
  const known = (item: VimTask | VimQuestion) => item.skills.every((id) => allowed.has(id));
  const asked = new Set([...tasks, ...questions].flatMap((item) => item.skills));

  const about: Fit<VimTask> = (old, c) => c.skills[0] === old.skills[0];
  const poolTasks = rng.shuffle(pools.flatMap((p) => p.tasks).filter((t) => known(t) && !isGolf(t)));
  const newTasks = replace<VimTask>(tasks, poolTasks, used, [
    (old, c) => about(old, c) && old.skills.every((id) => c.skills.includes(id)),
    about,
    (old, c) => c.skills.includes(old.skills[0]),
    (_, c) => asked.has(c.skills[0]),
  ]);

  const poolQuestions = rng.shuffle(pools.flatMap((p) => p.questions).filter(known));
  /** What only the cards of one unit answer is asked there and nowhere else. */
  const here = (old: VimQuestion, c: VimQuestion) => old.about === c.about;
  const newQuestions = replace<VimQuestion>(questions, poolQuestions, used, [
    (old, c) => here(old, c) && c.skills[0] === old.skills[0],
    (old, c) => here(old, c) && c.skills.some((id) => old.skills.includes(id)),
    (old, c) => here(old, c) && (old.about !== undefined || c.skills.some((id) => asked.has(id))),
  ]);
  return { tasks: rng.shuffle(newTasks), questions: rng.shuffle(newQuestions) };
}

/**
 * The check of a unit after `done` checks were taken: its own one first, then a new one each time. It depends on nothing
 * else, so a check that was left in the middle is the same after a reload.
 */
export function checkAfter(check: CheckParts, done: number, { pools, allowed, seed }: Pick<SecondCheckInput, "pools" | "allowed"> & { seed: string }): CheckParts {
  const used = new Set<string>();
  let now = check;
  for (let n = 1; n <= done; n++) {
    for (const item of [...now.tasks, ...(now.questions ?? [])]) used.add(itemKey(item));
    now = nextCheck(check, { pools, allowed, used, rng: createRng(`${seed} ${n}`) });
  }
  return now;
}
