/**
 * Tests over time: one point per finished test with a moving average, and the
 * headline numbers of the overview. Pure: the clock comes in as an argument.
 */
import { levelFor, liveStreak, type LevelInfo, type Streak } from "@/engine/motivation";
import type { DayRow, ResultRow } from "@/store/db";
import { isStandardMode } from "./bests";
import { formatDate } from "./format";
import { accuracyIn } from "./history";

export type Range = "week" | "month" | "all";

const DAY_MS = 86_400_000;
const RANGE_DAYS: Readonly<Record<Exclude<Range, "all">, number>> = { week: 7, month: 30 };

/** How many tests the moving average and the overview look back over. */
export const AVERAGE_WINDOW = 10;

/**
 * The mean of each value and the ones before it, over at most `window`
 * values. The first few points average what there is so far.
 */
export function movingAverage(values: readonly number[], window = AVERAGE_WINDOW): number[] {
  const size = Math.max(1, Math.floor(window));
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= size) sum -= values[i - size];
    out.push(sum / Math.min(i + 1, size));
  }
  return out;
}

/** The finished tests among the results, oldest first. A test that ended early (expert, master) is left out. */
export function testRuns<T extends Pick<ResultRow, "kind" | "at" | "failed">>(results: readonly T[]): T[] {
  return results.filter((r) => r.kind === "test" && !r.failed).sort((a, b) => a.at - b.at);
}

const MODE_ORDER = ["time", "words", "quote"];

function modeRank(mode: string): [number, number, string] {
  const [family, size = ""] = mode.split("-");
  const at = MODE_ORDER.indexOf(family);
  const n = Number(size);
  return [at === -1 ? MODE_ORDER.length : at, Number.isFinite(n) ? n : 0, mode];
}

/** The test modes that have at least one finished test: times, then word counts, then quotes, then the rest. */
export function modeOptions(results: readonly Pick<ResultRow, "kind" | "mode" | "at" | "failed">[]): string[] {
  const modes = [...new Set(testRuns(results).map((r) => r.mode))];
  return modes.sort((a, b) => {
    const [fa, na, sa] = modeRank(a);
    const [fb, nb, sb] = modeRank(b);
    return fa - fb || na - nb || sa.localeCompare(sb);
  });
}

export interface TrendPoint {
  id: string;
  at: number;
  mode: string;
  wpm: number;
  /** `null` for free writing, which has no text to check. */
  accuracy: number | null;
  /** Mean speed of this test and up to nine before it. */
  avgWpm: number;
  /** Mean accuracy of this test and up to nine before it, free writing left out; `null` while there is none. */
  avgAccuracy: number | null;
}

export interface TrendOptions {
  /** A stored mode id ("time-30"), or "all". */
  mode: string;
  range: Range;
  /** Current time, epoch ms. */
  now: number;
  window?: number;
}

/**
 * One point per finished test, oldest first. The average is worked out over
 * every test of the chosen mode and the range is cut afterwards, so the first
 * point of "this week" still averages the tests before it.
 */
export function trend(
  results: readonly Pick<ResultRow, "id" | "kind" | "mode" | "at" | "wpm" | "accuracy" | "failed">[],
  { mode, range, now, window = AVERAGE_WINDOW }: TrendOptions,
): TrendPoint[] {
  const tests = testRuns(results).filter((r) => mode === "all" || r.mode === mode);
  const avgWpm = movingAverage(
    tests.map((r) => r.wpm),
    window,
  );
  // Only the tests that have an accuracy are averaged. The others keep the average as it was before them.
  const checked = movingAverage(
    tests.map(accuracyIn).filter((a) => a !== null),
    window,
  );
  let seen = 0;
  const avgAccuracy = tests.map((r) => {
    if (accuracyIn(r) !== null) seen++;
    return seen === 0 ? null : checked[seen - 1];
  });
  const from = range === "all" ? -Infinity : now - RANGE_DAYS[range] * DAY_MS;
  const out: TrendPoint[] = [];
  tests.forEach((r, i) => {
    if (r.at < from) return;
    out.push({
      id: r.id,
      at: r.at,
      mode: r.mode,
      wpm: r.wpm,
      accuracy: accuracyIn(r),
      avgWpm: avgWpm[i],
      avgAccuracy: avgAccuracy[i],
    });
  });
  return out;
}

/** " at 96% accuracy", or nothing where there is no accuracy. */
const atAccuracy = (accuracy: number | null) => (accuracy === null ? "" : ` at ${Math.floor(accuracy)}% accuracy`);

/** The trend in a few sentences, for people who cannot see the chart. */
export function describeTrend(points: readonly TrendPoint[], timeZone?: string): string {
  if (points.length === 0) return "There are no tests in this range yet.";
  const first = points[0];
  const last = points[points.length - 1];
  if (points.length === 1) {
    return `1 test on ${formatDate(first.at, timeZone)}: ${Math.round(first.wpm)} wpm${atAccuracy(first.accuracy)}.`;
  }
  const fastest = points.reduce((best, p) => (p.wpm > best.wpm ? p : best), first);
  return [
    `${points.length} tests from ${formatDate(first.at, timeZone)} to ${formatDate(last.at, timeZone)}.`,
    `Your average is now ${Math.round(last.avgWpm)} wpm${atAccuracy(last.avgAccuracy)}.`,
    `It was ${Math.round(first.avgWpm)} wpm at the start.`,
    `Your fastest test was ${Math.round(fastest.wpm)} wpm.`,
  ].join(" ");
}

export interface OverviewInput {
  results: readonly Pick<ResultRow, "kind" | "mode" | "at" | "wpm" | "accuracy" | "failed">[];
  days: readonly Pick<DayRow, "activeMs">[];
  streak: Streak;
  /** Today's local day, "YYYY-MM-DD". */
  today: string;
  xp: number;
}

export interface Overview {
  /** Finished tests. */
  tests: number;
  /** Typed lesson steps. */
  lessons: number;
  /** Time spent typing, in milliseconds. */
  totalMs: number;
  /** Mean speed of the last ten finished tests; `null` before the first. */
  avgWpm: number | null;
  /** Mean accuracy of those of them that have one. */
  avgAccuracy: number | null;
  /** The fastest finished test in a standard mode (time, words, quotes); `null` before the first. */
  bestWpm: number | null;
  /** The streak as it stands today: 0 once it has been lost. */
  streak: number;
  bestStreak: number;
  xp: number;
  level: LevelInfo;
  /** True when nothing has been typed yet. */
  empty: boolean;
}

function meanOf(values: readonly (number | null)[]): number | null {
  const known = values.filter((v) => v !== null);
  if (known.length === 0) return null;
  return known.reduce((sum, v) => sum + v, 0) / known.length;
}

/** The numbers at the top of the stats page. */
export function overview({ results, days, streak, today, xp }: OverviewInput): Overview {
  const tests = testRuns(results);
  const lastTen = tests.slice(-AVERAGE_WINDOW);
  const standard = tests.filter((r) => isStandardMode(r.mode));
  const totalMs = days.reduce((sum, d) => sum + d.activeMs, 0);
  return {
    tests: tests.length,
    lessons: results.filter((r) => r.kind === "lesson").length,
    totalMs,
    avgWpm: meanOf(lastTen.map((r) => r.wpm)),
    avgAccuracy: meanOf(lastTen.map(accuracyIn)),
    bestWpm: standard.length === 0 ? null : Math.max(...standard.map((r) => r.wpm)),
    streak: liveStreak(streak, today),
    bestStreak: streak.best,
    xp,
    level: levelFor(xp),
    empty: results.length === 0 && totalMs === 0,
  };
}
