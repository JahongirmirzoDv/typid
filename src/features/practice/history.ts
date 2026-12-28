/**
 * What a learner's saved results say about their speed: their usual pace (for
 * "slow and steady" and "your own words") and their best in a mode (for "race
 * your best"). Pure; `usePracticeData.ts` reads the rows.
 */
import { resultModeId } from "./catalog";

/** How many recent runs make up "your usual speed". */
export const USUAL_OVER = 10;

/** The result ids of writing with no text to copy. Such a run has a speed, but no accuracy: nobody knows what was meant. */
const FREE_WRITING: ReadonlySet<string> = new Set(["zen", resultModeId("your-words")]);

export function isFreeWriting(mode: string): boolean {
  return FREE_WRITING.has(mode);
}

interface Row {
  wpm: number;
  kind?: string;
  /** The id the result is stored under. */
  mode?: string;
  failed?: boolean;
  info?: Readonly<Record<string, string | number | boolean>>;
}

/**
 * The learner's usual speed when they copy a text: the middle value (median)
 * of their latest finished tests and practice runs, up to ten, so one freak
 * run does not move it. Free writing is left out: it is slower, because it
 * takes thinking. `rows` are newest first. `null` before the first such run.
 */
export function usualWpm(rows: readonly Row[], over = USUAL_OVER): number | null {
  const speeds = rows
    .filter((r) => !r.failed && (r.kind === "test" || r.kind === "practice") && r.wpm > 0 && !isFreeWriting(r.mode ?? ""))
    .slice(0, over)
    .map((r) => r.wpm)
    .sort((a, b) => a - b);
  if (speeds.length === 0) return null;
  const mid = Math.floor(speeds.length / 2);
  return speeds.length % 2 === 1 ? speeds[mid] : (speeds[mid - 1] + speeds[mid]) / 2;
}

/**
 * The best finished speed among a mode's results. With `match`, only results
 * that stored the same values in `info` count: a 25-word race is not compared
 * with a 100-word one.
 */
export function bestWpm(rows: readonly Row[], match: Readonly<Record<string, string | number | boolean>> = {}): number | null {
  let best: number | null = null;
  for (const r of rows) {
    if (r.failed) continue;
    if (!Object.entries(match).every(([key, value]) => r.info?.[key] === value)) continue;
    if (best === null || r.wpm > best) best = r.wpm;
  }
  return best;
}
