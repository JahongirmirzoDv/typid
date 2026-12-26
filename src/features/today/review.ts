/**
 * The review round of the daily session: which keys are due, which key comes
 * next, what is asked about it, what counts as remembering it, and the short
 * drill typed for it. Pure.
 */
import { locate, shiftSideFor } from "@/content/keyboard";
import { CLUSTER_KEY_BY_CODE, KEY_BY_CODE } from "@/content/keys";
import { PRINTABLE, type Layout } from "@/content/types";
import { lessonWords } from "@/engine/generate";
import { keySamples } from "@/engine/keystats";
import type { KeyKnowledge } from "@/engine/mastery";
import { dueFirst } from "@/engine/review";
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
 * True when the daily session reviews this key: the layout has it and the
 * course has taught it. `taught` holds the new keys of the units learned so
 * far. A character that was only met along the way (found in the keyboard
 * tour, typed in a unit opened ahead of the course, pressed in a recall
 * exercise) waits until its own unit is learned. Special keys are named by
 * their code and are no unit's new keys, so they are reviewed once met.
 */
export function inReviews(layout: Layout, taught: ReadonlySet<string>, key: string): boolean {
  return reviewable(layout, key) && (key.length > 1 || taught.has(key));
}

/**
 * The last millisecond of the calendar day `now` falls in, in the device's
 * own time: the same days `localDay` in src/store/db.ts counts.
 */
export function endOfDay(now: number): number {
  return new Date(now).setHours(23, 59, 59, 999);
}

/**
 * The keys a session reviews, most overdue first: every key `inReviews` whose
 * review falls due by `until`. The page passes the end of the learner's day
 * (`endOfDay`), because reviews are spaced in days: a key answered at eight
 * last night is in today's session at any hour, not only after eight.
 */
export function sessionDue(
  list: readonly KeyKnowledge[],
  until: number,
  layout: Layout,
  taught: ReadonlySet<string>,
): string[] {
  return dueFirst(list, (k) => k.review, until)
    .map((k) => k.key)
    .filter((key) => inReviews(layout, taught, key));
}

/** What the review of one key asks for. */
export interface ReviewAsks {
  /** Find the key on a blank keyboard, then pick its finger. */
  quiz: boolean;
  /** Type a short drill with no hints. */
  drill: boolean;
  /** The drill also checks that Shift is held by the hand that is not typing the key. */
  shiftCheck: boolean;
}

/**
 * True for a capital letter that shares its key with the small letter. Where
 * that key is and which finger presses it are the small letter's own review
 * (see `shareKeyLights` in src/features/learn/knowledge.ts); the keycap even
 * reads the same. What a capital adds is the Shift key.
 */
function isCapital(layout: Layout, key: string): boolean {
  const small = key.toLowerCase();
  if (key.length !== 1 || small === key) return false;
  const at = locate(layout, key);
  const plain = locate(layout, small);
  return at !== null && plain !== null && at.shift && !plain.shift && at.key.code === plain.key.code;
}

/**
 * What to ask about a key that is due. A capital is only typed, with the
 * Shift key checked; every other key is found and given its finger first.
 * A key that prints nothing has no drill.
 */
export function reviewAsks(layout: Layout, key: string): ReviewAsks {
  const drill = canDrill(key);
  return {
    quiz: !isCapital(layout, key),
    drill,
    shiftCheck: drill && shiftSideFor(layout, key) !== null,
  };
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

/**
 * True when the drill shows the key is remembered: no first try at it went
 * wrong, and Shift was never held by the wrong hand (`wrongShift` counts the
 * times it was; always 0 for a drill that does not check Shift).
 */
export function drillPassed(log: readonly LogEvent[], key: string, wrongShift = 0): boolean {
  return wrongShift === 0 && !drillMissed(log, key);
}
