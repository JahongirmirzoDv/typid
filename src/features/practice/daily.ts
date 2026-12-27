/**
 * The daily challenge's bookkeeping: one counted result per calendar day, and
 * the streak of days played. Pure; the player reads the log with `getValue`
 * and adds to it with `updateValue`, under `DAILY_KEY`.
 */

/** Where the log is kept in the key-value store. */
export const DAILY_KEY = "practice.daily";

/** The counted result of one day. */
export interface DailyResult {
  wpm: number;
  accuracy: number;
  /** Epoch ms when the run ended. */
  at: number;
}

/** Counted results by local day, "YYYY-MM-DD". */
export type DailyLog = Readonly<Record<string, DailyResult>>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A stored log made safe: only well-formed days with numbers are kept. */
export function sanitizeDaily(stored: unknown): DailyLog {
  if (!stored || typeof stored !== "object") return {};
  const out: Record<string, DailyResult> = {};
  for (const [day, value] of Object.entries(stored as Record<string, unknown>)) {
    if (!DAY.test(day) || !value || typeof value !== "object") continue;
    const { wpm, accuracy, at } = value as Record<string, unknown>;
    if (typeof wpm !== "number" || typeof accuracy !== "number" || typeof at !== "number") continue;
    out[day] = { wpm, accuracy, at };
  }
  return out;
}

/** The calendar day before `day` ("YYYY-MM-DD"). */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - 86_400_000).toISOString().slice(0, 10);
}

/**
 * Adds a finished try to the log. Only the first try of a day counts: a later
 * one leaves the log as it was and comes back with `counted: false`.
 */
export function recordDaily(log: DailyLog, day: string, result: DailyResult): { log: DailyLog; counted: boolean } {
  if (log[day]) return { log, counted: false };
  return { log: { ...log, [day]: result }, counted: true };
}

/**
 * Days played in a row, ending today. Until today's text has been typed the
 * streak that ended yesterday still stands; a whole missed day ends it.
 */
export function dailyStreak(log: DailyLog, today: string): number {
  let day = log[today] ? today : dayBefore(today);
  let n = 0;
  while (log[day]) {
    n++;
    day = dayBefore(day);
  }
  return n;
}
