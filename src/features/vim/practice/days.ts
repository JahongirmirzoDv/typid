/** Calendar days as "YYYY-MM-DD", counted without a clock: a day is never lost when the clocks change. Pure. */
import { DAY_MS } from "@/engine/review";

const numberOf = (day: string) => Math.round(Date.parse(day) / DAY_MS);
const dayOf = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** Weeks from Monday to Sunday, the one with `today` at the end. */
export function weeksUntil(today: string, weeks: number): string[][] {
  const n = numberOf(today);
  // 1 January 1970 was a Thursday.
  const monday = n - ((n + 3) % 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => dayOf(monday - 7 * (weeks - 1 - w) + d)));
}

export const dayBefore = (day: string): string => dayOf(numberOf(day) - 1);

/** "Monday, 28 December" */
export function dayWords(day: string): string {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(Date.parse(day));
  return `${part({ weekday: "long" })}, ${part({ day: "numeric", month: "long" })}`;
}
