/**
 * What keeps a learner coming back: XP and levels, the daily goal, and a
 * streak that forgives one missed day.
 *
 * Pure: every function works only on its arguments. Days are "YYYY-MM-DD"
 * strings chosen by the caller (the learner's local calendar day), and the
 * date arithmetic on them is done in UTC so clock changes cannot bend it.
 */

/** The sections a run can come from. Matches `RunKind` in the store. */
export type XpKind = "test" | "lesson" | "practice" | "recall" | "game" | "vim";

/** XP earned per second of typing at full accuracy. */
export const XP_PER_SECOND = 2;
/** Typing time that counts towards XP in one run: 5 minutes. */
export const XP_MAX_MS = 300_000;
/** At or below this accuracy (percent) a run earns nothing. */
export const XP_MIN_ACCURACY = 70;
/** At or above this accuracy (percent) a run earns its full XP. */
export const XP_FULL_ACCURACY = 97;
/** Lessons and recall rounds earn this much more than other runs. */
export const XP_COURSE_BONUS = 1.2;
/** A failed run keeps this share of its XP. */
export const XP_FAILED_SHARE = 0.5;
/** The first level costs this much XP; each later level costs this much more than the one before. */
export const XP_LEVEL_STEP = 100;
/** The most XP that is counted: more than a lifetime of typing gives (2 XP a second, day and night, for 15 years). */
export const XP_LIMIT = 1e9;

/** Days of streak that earn one freeze. */
export const FREEZE_EVERY_DAYS = 7;
/** The most freezes that can be held at once. */
export const MAX_FREEZES = 2;

export interface XpInput {
  /** Time spent typing, in milliseconds. */
  durationMs: number;
  /** Accuracy in percent, 0 to 100. */
  accuracy: number;
  kind: XpKind;
  /** True when the run ended early because of a mistake. */
  failed: boolean;
}

/**
 * XP for one finished run, a whole number.
 *
 * Time gives about 2 XP a second, up to 5 minutes. Accuracy scales it: nothing
 * at 70% or below, everything at 97% or above, a straight line in between.
 * Lessons and recall rounds earn a fifth more. A failed run earns half.
 */
export function xpForRun({ durationMs, accuracy, kind, failed }: XpInput): number {
  if (!Number.isFinite(durationMs) || !Number.isFinite(accuracy) || durationMs <= 0) return 0;
  const seconds = Math.min(durationMs, XP_MAX_MS) / 1000;
  const share = clamp01((accuracy - XP_MIN_ACCURACY) / (XP_FULL_ACCURACY - XP_MIN_ACCURACY));
  const bonus = kind === "lesson" || kind === "recall" ? XP_COURSE_BONUS : 1;
  return Math.round(seconds * XP_PER_SECOND * share * bonus * (failed ? XP_FAILED_SHARE : 1));
}

export interface LevelInfo {
  /** The learner's level; everyone starts at 1. */
  level: number;
  /** XP earned since this level began. */
  into: number;
  /** XP this level takes from start to finish: 100 × level. */
  needed: number;
}

/** Total XP at which `level` begins: 0, 100, 300, 600, 1000… */
export function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return (XP_LEVEL_STEP * n * (n - 1)) / 2;
}

/**
 * The level reached with `xp` in total, and how far into it the learner is.
 * Level n takes 100 × n XP, so each level costs 100 more than the last.
 * Points above `XP_LIMIT` are not counted: with a number so large that adding
 * 1 to the level changes nothing, the loops below would never end.
 */
export function levelFor(xp: number): LevelInfo {
  const total = Number.isFinite(xp) && xp > 0 ? Math.floor(Math.min(xp, XP_LIMIT)) : 0;
  // Largest n with 50·n·(n − 1) ≤ total, from the quadratic formula; the two
  // loops correct any rounding in the square root.
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (8 * total) / XP_LEVEL_STEP)) / 2));
  while (xpForLevel(level + 1) <= total) level++;
  while (level > 1 && xpForLevel(level) > total) level--;
  return { level, into: total - xpForLevel(level), needed: XP_LEVEL_STEP * level };
}

/** A practice streak. The same shape the progress store saves. */
export interface Streak {
  /** Days in a row, counting the last practice day. */
  current: number;
  /** The longest streak so far. */
  best: number;
  /** The last day with practice, "YYYY-MM-DD"; `null` before the first. */
  lastDay: string | null;
  /** Missed days the streak can still survive, 0 to 2. */
  freezes: number;
}

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** A "YYYY-MM-DD" day as a count of days since 1970, or NaN when it is not a real date. */
function dayNumber(day: string): number {
  const m = DAY_PATTERN.exec(day);
  if (!m) return Number.NaN;
  const [year, month, date] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(year, month - 1, date);
  const d = new Date(ms);
  // Date.UTC rolls 30 February over into March; a real date comes back unchanged.
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== date) return Number.NaN;
  return ms / MS_PER_DAY;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). NaN when either is not a date. */
export function dayDiff(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/**
 * The streak after practising on `day`.
 *
 * - The day after the last practice day adds one.
 * - The same day changes nothing.
 * - Exactly one missed day is forgiven when a freeze is held; the freeze is used up.
 * - Any longer gap starts again at 1. Freezes already earned are kept.
 * - Every 7th day of a streak earns a freeze, and at most 2 are held.
 *
 * A `day` earlier than the last one, or one that is not a date, changes nothing.
 */
export function nextStreak(streak: Streak, day: string): Streak {
  if (Number.isNaN(dayNumber(day))) return streak;

  const gap = streak.lastDay === null ? Number.NaN : dayDiff(streak.lastDay, day);
  if (gap <= 0) return streak;

  let current = 1;
  let freezes = streak.freezes;
  if (streak.current > 0 && gap === 1) {
    current = streak.current + 1;
  } else if (streak.current > 0 && gap === 2 && freezes > 0) {
    current = streak.current + 1;
    freezes -= 1;
  }
  if (current % FREEZE_EVERY_DAYS === 0) freezes += 1;

  return {
    current,
    best: Math.max(streak.best, current),
    lastDay: day,
    freezes: Math.max(0, Math.min(MAX_FREEZES, freezes)),
  };
}

/**
 * The streak as it stands on `today`, before any practice today: the stored
 * number while it can still be continued, 0 once it has been lost.
 */
export function liveStreak(streak: Streak, today: string): number {
  if (streak.lastDay === null || streak.current <= 0) return 0;
  const gap = dayDiff(streak.lastDay, today);
  if (Number.isNaN(gap)) return 0;
  if (gap <= 1) return streak.current;
  return gap === 2 && streak.freezes > 0 ? streak.current : 0;
}

/** How much of the daily goal is done, from 0 to 1. A goal of 0 minutes is never reached. */
export function goalProgress(activeMsToday: number, goalMinutes: number): number {
  if (!Number.isFinite(activeMsToday) || !Number.isFinite(goalMinutes) || goalMinutes <= 0) return 0;
  return clamp01(activeMsToday / (goalMinutes * 60_000));
}

/** On how many of `days` the daily goal was reached. */
export function countGoalDays(days: readonly { activeMs: number }[], goalMinutes: number): number {
  let met = 0;
  for (const d of days) if (goalProgress(d.activeMs, goalMinutes) >= 1) met++;
  return met;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}
