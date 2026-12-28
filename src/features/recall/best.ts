/**
 * What the Recall section stores besides key knowledge: the best round of each
 * exercise (per keyboard layout) and the "All keys" choice. Both live in the
 * key-value table of the browser database, so they travel with a backup.
 */
import { storeOf } from "@/content/layouts";
import { getValue, setValue, updateValue } from "@/store/db";
import { EXERCISE_IDS, type ExerciseId } from "./exercises";
import { isBetter, type BestScore } from "./score";

/** Where the best score of an exercise is stored. */
export function bestKey(layout: string, id: ExerciseId): string {
  return `recall.best.${storeOf(layout)}.${id}`;
}

const ALL_KEYS = "recall.allKeys";

/** Stored data may come from an old version or an edited backup: accept only the right shape. */
function asBest(value: unknown): BestScore | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  if (!num(v.correct) || !num(v.total) || !num(v.at) || v.total <= 0) return undefined;
  if (v.avgMs !== null && !num(v.avgMs)) return undefined;
  return { correct: v.correct, total: v.total, avgMs: v.avgMs, at: v.at };
}

/** The best round of one exercise on a layout, if it was ever played. */
export async function getBest(layout: string, id: ExerciseId): Promise<BestScore | undefined> {
  return asBest(await getValue(bestKey(layout, id)));
}

/** The best rounds of every exercise played on a layout. */
export async function getBests(layout: string): Promise<Partial<Record<ExerciseId, BestScore>>> {
  const out: Partial<Record<ExerciseId, BestScore>> = {};
  const found = await Promise.all(EXERCISE_IDS.map((id) => getBest(layout, id)));
  EXERCISE_IDS.forEach((id, i) => {
    const best = found[i];
    if (best) out[id] = best;
  });
  return out;
}

/**
 * Stores a finished round as the best one if it beats the best that is stored
 * at that moment, which may have come from another tab or device since it was
 * last shown. Returns the best after saving, the one before, and whether it
 * changed.
 */
export async function saveBest(
  layout: string,
  id: ExerciseId,
  score: Pick<BestScore, "correct" | "total" | "avgMs">,
  at: number,
): Promise<{ best: BestScore | undefined; previous: BestScore | undefined; isNew: boolean }> {
  const mine: BestScore = { correct: score.correct, total: score.total, avgMs: score.avgMs, at };
  let previous: BestScore | undefined;
  await updateValue<BestScore>(
    bestKey(layout, id),
    (old) => {
      previous = asBest(old);
      return isBetter(mine, previous) ? mine : undefined;
    },
    at,
  );
  const isNew = isBetter(mine, previous);
  return { best: isNew ? mine : previous, previous, isNew };
}

/** Whether the learner asked for every letter instead of only the keys taught so far. */
export async function getAllKeysPref(): Promise<boolean> {
  return (await getValue<unknown>(ALL_KEYS)) === true;
}

export async function setAllKeysPref(on: boolean, at: number): Promise<void> {
  await setValue(ALL_KEYS, on, at);
}
