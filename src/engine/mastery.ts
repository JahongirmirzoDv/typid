/**
 * Does the learner really know a key? Three lights per key, plus hint fading.
 *
 * - Place: found the key on a blank keyboard, quickly, on three different days
 *   with no miss between them. Days off in between are fine.
 * - Finger: named its finger correctly on two days.
 * - Fluency: 95% of the last 30 unhinted presses, seen on two days.
 *
 * A key is learned only with all three lit. Everything here is a pure function
 * of its arguments: the caller says which calendar day it is (see `dayKey`),
 * and every `record…` function returns a new `KeyKnowledge`, leaving the one it
 * was given untouched. Parts that did not change are shared between the two, so
 * treat every `KeyKnowledge` as read-only.
 */
import { newReview, type ReviewItem } from "./review";

/** Turns an instant into the "YYYY-MM-DD" `day` argument the record functions take. */
export { dayKey } from "./review";

/**
 * How much help the keyboard gives for a key:
 * 0 key and finger shown, 1 finger only, 2 blank keyboard, 3 keyboard hidden.
 */
export type HintLevel = 0 | 1 | 2 | 3;

/** A placement must be faster than this many milliseconds to count for Place. */
export const PLACE_MAX_MS = 3000;
/** Counted days in a row that light Place. */
export const PLACE_DAYS = 3;
/** Correct days in a row that light Finger. */
export const FINGER_DAYS = 2;
/** How many unhinted presses Fluency looks at. */
export const FLUENCY_WINDOW = 30;
/** Percent correct of a full window that makes a day qualify for Fluency. */
export const FLUENCY_ON_PERCENT = 95;
/** Fluency turns off when a lit key falls below this percent correct. */
export const FLUENCY_OFF_PERCENT = 90;
/** Different qualifying days that light Fluency. */
export const FLUENCY_DAYS = 2;
/** Correct presses in a row that move a key up one hint level. */
export const HINT_UP_AFTER = 8;
/** Misses in a row that move a key down one hint level. */
export const HINT_DOWN_AFTER = 2;

const MAX_HINT: HintLevel = 3;

/** A light earned by succeeding on separate calendar days: Place and Finger. */
export interface StreakLight {
  /** Counted days in a row since the last miss. Keeps growing after the light is lit. */
  streak: number;
  /** The last day that counted, as "YYYY-MM-DD"; a miss leaves it alone. `null` before the first. */
  lastDay: string | null;
  lit: boolean;
}

/** The Fluency light and the presses it is judged on. */
export interface FluencyLight {
  /** The last 30 unhinted presses, `true` for correct, newest last. */
  recent: boolean[];
  /**
   * The first days ("YYYY-MM-DD") on which `recent` was full and at least 95%
   * correct. Each day appears once, and no more are added after `FLUENCY_DAYS`.
   */
  days: string[];
  lit: boolean;
}

/** Everything Typid knows about how well one key is known. Plain data, safe to store. */
export interface KeyKnowledge {
  /** The key: a character ("e", "?"), or a code for special keys ("ShiftLeft"). */
  key: string;
  /** Epoch ms when the key was first taught. */
  introduced: number;
  place: StreakLight;
  finger: StreakLight;
  fluency: FluencyLight;
  /** The hint level practice should use for this key right now. */
  hint: HintLevel;
  /** Correct presses in a row at the current hint level. */
  hintRight: number;
  /** Misses in a row at the current hint level. */
  hintMisses: number;
  /** When the key is next due; update it with `applyReview` from `review.ts`. */
  review: ReviewItem;
}

/** The three lights of one key, for the mastery map. */
export interface Lights {
  place: boolean;
  finger: boolean;
  fluency: boolean;
}

/** How many keys have each light, for "41 of 94 characters learned". */
export interface MasterySummary {
  /** How many keys there are to learn; passed in by the caller. */
  total: number;
  /** Keys with all three lights. */
  learned: number;
  place: number;
  finger: number;
  fluency: number;
}

/** What is known about a key the moment it is introduced: no lights, full hints, first review a day away. */
export function newKnowledge(key: string, now: number): KeyKnowledge {
  return {
    key,
    introduced: now,
    place: { streak: 0, lastDay: null, lit: false },
    finger: { streak: 0, lastDay: null, lit: false },
    fluency: { recent: [], days: [], lit: false },
    hint: 0,
    hintRight: 0,
    hintMisses: 0,
    review: newReview(now),
  };
}

/** True when presses at this hint level count as unhinted (blank or hidden keyboard). */
export function isUnhinted(level: HintLevel): boolean {
  return level >= 2;
}

/**
 * One answer for a light that is earned on separate days. Right counts once per
 * `day`, and `daysNeeded` counted days light it; a miss starts again and turns it off.
 */
export function countDay(light: StreakLight, success: boolean, day: string, daysNeeded: number): StreakLight {
  if (!success) return { streak: 0, lastDay: light.lastDay, lit: false };
  // One count per calendar day, even when a miss came between two successes.
  if (light.lastDay === day) return light;
  const streak = light.streak + 1;
  return { streak, lastDay: day, lit: light.lit || streak >= daysNeeded };
}

/**
 * Records one "click where this key is" on a blank keyboard, for the Place
 * light. It counts when correct and under `PLACE_MAX_MS`, at most once per
 * `day`; three counted days in a row light it (days off in between are fine).
 * A wrong placement sets the streak to 0 and turns the light off. A correct
 * but slow one changes nothing: the key was found, so it is not a miss, and
 * it was not quick, so the day does not count. Check `ms` against
 * `PLACE_MAX_MS` to tell the learner when that happens.
 */
export function recordPlace(k: KeyKnowledge, placement: { correct: boolean; ms: number }, day: string): KeyKnowledge {
  if (placement.correct && placement.ms >= PLACE_MAX_MS) return { ...k };
  return { ...k, place: countDay(k.place, placement.correct, day, PLACE_DAYS) };
}

/**
 * Records one "which finger presses this key?" answer, for the Finger light.
 * A correct answer counts at most once per `day`; two counted days in a row
 * light it. A wrong answer sets the streak to 0 and turns the light off.
 */
export function recordFinger(k: KeyKnowledge, correct: boolean, day: string): KeyKnowledge {
  return { ...k, finger: countDay(k.finger, correct, day, FINGER_DAYS) };
}

function addUnhintedPress(fluency: FluencyLight, correct: boolean, day: string): FluencyLight {
  const recent = [...fluency.recent, correct].slice(-FLUENCY_WINDOW);
  let right = 0;
  for (const wasRight of recent) if (wasRight) right++;

  // Compared as whole numbers so 27 of 30 is exactly 90%, never 89.99…%.
  const qualifies = recent.length === FLUENCY_WINDOW && right * 100 >= FLUENCY_ON_PERCENT * recent.length;
  if (qualifies) {
    const isNewDay = !fluency.days.includes(day) && fluency.days.length < FLUENCY_DAYS;
    const days = isNewDay ? [...fluency.days, day] : fluency.days;
    return { recent, days, lit: fluency.lit || days.length >= FLUENCY_DAYS };
  }

  const tooLow = right * 100 < FLUENCY_OFF_PERCENT * recent.length;
  return { recent, days: fluency.days, lit: fluency.lit && !tooLow };
}

function fadeHint(k: KeyKnowledge, correct: boolean): Pick<KeyKnowledge, "hint" | "hintRight" | "hintMisses"> {
  if (correct) {
    const run = k.hintRight + 1;
    if (run < HINT_UP_AFTER) return { hint: k.hint, hintRight: run, hintMisses: 0 };
    return { hint: Math.min(MAX_HINT, k.hint + 1) as HintLevel, hintRight: 0, hintMisses: 0 };
  }
  const misses = k.hintMisses + 1;
  if (misses < HINT_DOWN_AFTER) return { hint: k.hint, hintRight: 0, hintMisses: misses };
  return { hint: Math.max(0, k.hint - 1) as HintLevel, hintRight: 0, hintMisses: 0 };
}

/**
 * Records one press of the key during typing practice (`correct` is whether
 * the first attempt was right). Does two things:
 *
 * Fluency. A press made with `hinted: false` joins `fluency.recent` (the last
 * 30). When those 30 are at least 95% correct, `day` qualifies; the light
 * turns on at the second different qualifying day. Once on, it turns off when
 * the 30 fall below 90%, and comes back on when they reach 95% again.
 *
 * Hint fading. 8 correct in a row move `hint` up one level, 2 misses in a row
 * move it down one, and either move starts the count again. Hinted and
 * unhinted presses both count, unless the press says `fade: false`.
 *
 * Pass `hinted: !isUnhinted(level)` for the level the key was shown at, or
 * `false` in exercises that always run with hints off.
 *
 * Pass `fade: false` for a press in a drill that sets its own hints (the key
 * always lit, or the keyboard always hidden) instead of showing the key at its
 * own level. Such a press leaves the hint level and both counts alone, so a
 * key only moves through the four levels on practice that used them.
 */
export function recordPress(
  k: KeyKnowledge,
  press: { correct: boolean; hinted: boolean; fade?: boolean },
  day: string,
): KeyKnowledge {
  return {
    ...k,
    fluency: press.hinted ? k.fluency : addUnhintedPress(k.fluency, press.correct, day),
    ...(press.fade === false ? null : fadeHint(k, press.correct)),
  };
}

/** The three lights of a key. */
export function lights(k: KeyKnowledge): Lights {
  return { place: k.place.lit, finger: k.finger.lit, fluency: k.fluency.lit };
}

/** True when the key is learned: Place, Finger and Fluency are all lit. */
export function isLearned(k: KeyKnowledge): boolean {
  return k.place.lit && k.finger.lit && k.fluency.lit;
}

/**
 * Counts the lights across `list` for the mastery map. `total` is how many keys
 * there are to learn (keys never practised have no entry in `list`).
 */
export function summarize(list: readonly KeyKnowledge[], total: number): MasterySummary {
  const summary: MasterySummary = { total, learned: 0, place: 0, finger: 0, fluency: 0 };
  for (const k of list) {
    if (k.place.lit) summary.place++;
    if (k.finger.lit) summary.finger++;
    if (k.fluency.lit) summary.fluency++;
    if (isLearned(k)) summary.learned++;
  }
  return summary;
}
