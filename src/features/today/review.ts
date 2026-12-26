/**
 * The review round of the daily session: which key comes next, what counts as
 * remembering a key, and the short drill typed for it. Pure.
 */
import { locate } from "@/content/keyboard";
import { CLUSTER_KEY_BY_CODE, KEY_BY_CODE } from "@/content/keys";
import { PRINTABLE, type Layout } from "@/content/types";
import { lessonWords } from "@/engine/generate";
import { keySamples } from "@/engine/keystats";
import type { Rng } from "@/engine/rng";
import type { LogEvent, Token } from "@/engine/types";
import type { ReviewProgress } from "./plan";

/** Words in the drill typed for each reviewed key. */
export const DRILL_WORDS = 6;

/**
 * The keys still to show, in order: first every key not yet answered, then the
 * missed ones, once each, so a missed key comes back at the end of the round.
 */
export function reviewQueue(progress: ReviewProgress): string[] {
  const todo = progress.keys.filter((key) => progress.first[key] === undefined);
  const again = progress.keys.filter((key) => progress.first[key] === false && !progress.again.includes(key));
  return [...todo, ...again];
}

/** True when the key was missed earlier in the round and is now being shown again. */
export function isSecondGo(progress: ReviewProgress, key: string): boolean {
  return progress.first[key] === false && !progress.again.includes(key);
}

/**
 * The round after one key has been gone through. The first go at a key is what
 * the day remembers; a second go only takes the key off the queue.
 */
export function answerReview(progress: ReviewProgress, key: string, wasRemembered: boolean): ReviewProgress {
  if (!progress.keys.includes(key)) return progress;
  if (progress.first[key] === undefined) return { ...progress, first: { ...progress.first, [key]: wasRemembered } };
  if (isSecondGo(progress, key)) return { ...progress, again: [...progress.again, key] };
  return progress;
}

export interface ReviewTally {
  /** Keys gone through at least once. */
  reviewed: number;
  /** Keys got right on the first go: place, finger and typing. */
  remembered: number;
  /** Keys missed on the first go, in round order. */
  missed: string[];
}

export function reviewTally(progress: ReviewProgress | null): ReviewTally {
  const tally: ReviewTally = { reviewed: 0, remembered: 0, missed: [] };
  if (!progress) return tally;
  for (const key of progress.keys) {
    const first = progress.first[key];
    if (first === undefined) continue;
    tally.reviewed++;
    if (first) tally.remembered++;
    else tally.missed.push(key);
  }
  return tally;
}

/**
 * A key is remembered when it was found on the blank keyboard, its finger was
 * picked, and it was typed with no slip. `typed` is null for a key that has no
 * drill (Shift, Enter and the like).
 */
export function remembered(answer: { place: boolean; finger: boolean; typed: boolean | null }): boolean {
  return answer.place && answer.finger && answer.typed !== false;
}

/** True for a key that can be typed in a drill: one of the 94 characters. */
export function canDrill(key: string): boolean {
  return key.length === 1 && PRINTABLE.includes(key);
}

/** True when the key can be asked about on this layout: a character it has, or a special key named by its code. */
export function reviewable(layout: Layout, key: string): boolean {
  if (key.length > 1) return KEY_BY_CODE.has(key) || CLUSTER_KEY_BY_CODE.has(key);
  return key.trim() !== "" && locate(layout, key) !== null;
}

/**
 * The drill for one key: a few words that all contain it, made only of keys
 * the learner knows. Real words where there are enough; see `lessonWords`.
 */
export function drillTokens(
  key: string,
  allowed: readonly string[],
  pool: readonly string[],
  rng: Rng,
  count = DRILL_WORDS,
): Token[] {
  const words = lessonWords(pool, new Set(allowed), [key], rng, count);
  return words.map((text, i) => ({ text, sep: i === words.length - 1 ? "" : " " }));
}

/** True when the first try at the key went wrong anywhere in the drill. Slips on other letters do not count. */
export function drillMissed(log: readonly LogEvent[], key: string): boolean {
  return keySamples(log).some((sample) => sample.key === key && !sample.correct);
}
