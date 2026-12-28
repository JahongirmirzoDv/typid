/**
 * Timed reviews: when a key the learner has met must come back.
 *
 * Each key sits in a box. A key met today is first due tomorrow. A correct
 * review moves it up a box and schedules the next one further away (1, 2, 4,
 * 7, 14, then 30 days); a miss sends it back to the first box and makes it due
 * again at once, so it returns in the same session. Pure: every time is epoch
 * milliseconds passed in as `now`. The days are those of the learner's calendar.
 */

/** Milliseconds in a day of 24 hours. The two days a year on which the clock changes are not: see `daysAfter`. */
export const DAY_MS = 86_400_000;

/**
 * Days to wait after a correct review, by box: box 0 waits 1 day, the last
 * box waits 30. `ReviewItem.box` is an index into this list.
 */
export const REVIEW_INTERVALS_DAYS = [1, 2, 4, 7, 14, 30] as const;

const LAST_BOX = REVIEW_INTERVALS_DAYS.length - 1;

/** The review schedule of one key. Plain data, safe to store as it is. */
export interface ReviewItem {
  /** Index into `REVIEW_INTERVALS_DAYS`: how far apart reviews have grown. */
  box: number;
  /** Epoch ms from which the key should be reviewed again. */
  due: number;
  /** Epoch ms of the last review answer; `null` before the first one. */
  last: number | null;
}

/**
 * The calendar day of an instant as "YYYY-MM-DD", for the once-per-day rules in
 * `mastery.ts`. `offsetMinutes` shifts the instant into the learner's timezone:
 * pass `-new Date().getTimezoneOffset()`. With no offset the day is the UTC day.
 */
export function dayKey(now: number, offsetMinutes = 0): string {
  const d = new Date(now + offsetMinutes * 60_000);
  const year = String(d.getUTCFullYear()).padStart(4, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const date = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

/**
 * The same time of day, `days` calendar days after `at`. Adding 24 hours for each day would put a review met
 * late in the evening before summer time begins on the wrong day, and one met just after midnight on the day it ends.
 */
function daysAfter(at: number, days: number): number {
  const date = new Date(at);
  return date.setDate(date.getDate() + days);
}

/**
 * The schedule for a key met at `now`: box 0, never answered, and first due
 * one day later (the first interval). A key learned today is not reviewed
 * today; only a miss makes a key due at once (see `applyReview`).
 */
export function newReview(now: number): ReviewItem {
  return { box: 0, due: daysAfter(now, REVIEW_INTERVALS_DAYS[0]), last: null };
}

/**
 * The schedule after one review answer at `now`. Correct: due again
 * `REVIEW_INTERVALS_DAYS[box]` days from `now`, and up one box (the last box
 * stays put). Wrong: back to box 0 and due at `now`. Returns a new item.
 */
export function applyReview(item: ReviewItem, correct: boolean, now: number): ReviewItem {
  if (!correct) return { box: 0, due: now, last: now };
  // Stored data may hold a box from an older list of intervals.
  const box = Math.min(LAST_BOX, Math.max(0, item.box));
  return {
    box: Math.min(LAST_BOX, box + 1),
    due: daysAfter(now, REVIEW_INTERVALS_DAYS[box]),
    last: now,
  };
}

/** True when the key should be reviewed at `now` (its due time has come). */
export function isDue(item: ReviewItem, now: number): boolean {
  return item.due <= now;
}

/**
 * The items due at `now`, most overdue first, for building the review part of
 * a session. `getReview` reads the schedule out of each item. Items due at the
 * same time keep their given order; the input list is left untouched.
 */
export function dueFirst<T>(items: readonly T[], getReview: (item: T) => ReviewItem, now: number): T[] {
  return items
    .filter((item) => isDue(getReview(item), now))
    .sort((a, b) => getReview(a).due - getReview(b).due);
}
