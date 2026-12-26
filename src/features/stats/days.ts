/**
 * Arithmetic on calendar days written "YYYY-MM-DD" (the learner's local days,
 * as the activity table stores them). Done in UTC, so clock changes cannot
 * bend it. Pure.
 */

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** A day as a count of days since 1970-01-01, or NaN when it is not a real date. */
export function dayNumber(day: string): number {
  const m = DAY_PATTERN.exec(day);
  if (!m) return Number.NaN;
  const [year, month, date] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(year, month - 1, date);
  const d = new Date(ms);
  // Date.UTC rolls 30 February over into March; a real date comes back unchanged.
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== date) return Number.NaN;
  return ms / MS_PER_DAY;
}

/** The day that is `n` days after 1970-01-01. */
export function dayOfNumber(n: number): string {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

/** The day `delta` days after `day` (before it when negative). */
export function addDays(day: string, delta: number): string {
  return dayOfNumber(dayNumber(day) + delta);
}

/** 0 for Monday up to 6 for Sunday. */
export function weekdayIndex(day: string): number {
  // 1970-01-01 was a Thursday, which is index 3 when the week starts on Monday.
  return (((dayNumber(day) + 3) % 7) + 7) % 7;
}

/** The Monday of the week `day` is in. */
export function startOfWeek(day: string): string {
  return addDays(day, -weekdayIndex(day));
}

/** The first day of the month `day` is in. */
export function startOfMonth(day: string): string {
  return `${day.slice(0, 8)}01`;
}
