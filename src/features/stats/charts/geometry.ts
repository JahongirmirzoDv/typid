/**
 * The geometry of the stats charts, worked out as plain numbers so it can be
 * tested without a browser. The chart components only draw what this returns.
 *
 * Speed and accuracy are different measures, so each gets its own panel and
 * its own scale; they share one x axis (one position per test) instead of two
 * scales laid over one plot.
 */
import type { TrendPoint } from "../series";

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Range {
  lo: number;
  hi: number;
  step: number;
  ticks: number[];
}

const EPS = 1e-9;

/** The smallest of 1, 2, 5 times a power of ten that is at least `raw`, and never under `minStep`. */
function niceStep(raw: number, minStep: number): number {
  const base = Math.max(raw, minStep, EPS);
  const power = 10 ** Math.floor(Math.log10(base) + EPS);
  const fraction = base / power;
  const nice = fraction <= 1 + EPS ? 1 : fraction <= 2 + EPS ? 2 : fraction <= 5 + EPS ? 5 : 10;
  return Math.max(minStep, nice * power);
}

/**
 * A clean axis around the data: the ends are rounded outwards to whole steps,
 * never below zero and never above `max`. A flat series still gets one step
 * of room.
 */
export function niceRange(
  min: number,
  max: number,
  { intervals = 4, minStep = 1, max: cap = Infinity }: { intervals?: number; minStep?: number; max?: number } = {},
): Range {
  const step = niceStep((max - min) / Math.max(1, intervals), minStep);
  let lo = Math.max(0, Math.floor(min / step + EPS) * step);
  let hi = Math.min(cap, Math.ceil(max / step - EPS) * step);
  if (hi - lo < step - EPS) {
    if (lo + step <= cap) hi = lo + step;
    else lo = Math.max(0, hi - step);
  }
  const ticks: number[] = [];
  for (let v = lo; v <= hi + EPS; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo, hi, step, ticks };
}

/** Which of `count` points get an axis label when there is room for `room` labels: evenly spread, both ends included. */
export function tickIndexes(count: number, room: number): number[] {
  if (count <= 0) return [];
  const labels = Math.max(1, Math.min(count, Math.floor(room)));
  if (labels === 1) return count === 1 ? [0] : [0, count - 1];
  const out = new Set<number>();
  for (let k = 0; k < labels; k++) out.add(Math.round((k * (count - 1)) / (labels - 1)));
  return [...out];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** An SVG path through the points, joined by straight segments. */
export function linePath(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${round2(p.x)},${round2(p.y)}`).join("");
}

/** The index of the position closest to `x`, or -1 for an empty list. */
export function nearestIndex(xs: readonly number[], x: number): number {
  let best = -1;
  let distance = Infinity;
  xs.forEach((sx, i) => {
    const d = Math.abs(sx - x);
    if (d < distance) {
      distance = d;
      best = i;
    }
  });
  return best;
}

export interface TrendLayout {
  width: number;
  height: number;
  /** The speed panel. */
  speed: Box;
  /** The accuracy panel, under it. */
  accuracy: Box;
  /** How far the first and last test sit inside the panels' edges. */
  inset: number;
  /** The x position of each test. */
  xs: number[];
  speedRange: Range;
  accuracyRange: Range;
  speedTicks: { value: number; y: number }[];
  accuracyTicks: { value: number; y: number }[];
  /** Which tests get a date under the axis. */
  xTicks: { index: number; x: number }[];
  /** Baseline of the date labels. */
  axisY: number;
  wpmDots: Point[];
  /** `null` for a test that has no accuracy. */
  accDots: (Point | null)[];
  avgWpmPoints: Point[];
  avgAccPoints: (Point | null)[];
  avgWpmPath: string;
  avgAccPath: string;
  /** Radius of a test's dot: smaller when there are many. */
  dotRadius: number;
}

/** Room above each panel for its title, right of it for the end label, and left for the axis. */
const MARGIN = { top: 20, right: 46, left: 36 };
const SPEED_HEIGHT = 168;
const PANEL_GAP = 34;
const ACCURACY_HEIGHT = 64;
/** Room under the last panel for the date labels. */
const AXIS_BAND = 24;
const INSET = 10;
const MIN_PLOT_WIDTH = 60;
/** Roughly how much width one date label needs. */
const X_LABEL_ROOM = 68;
const LABEL_GAP = 8;
const DIGIT_WIDTH = 7;

function dotRadiusFor(count: number): number {
  if (count <= 40) return 3.5;
  return count <= 120 ? 2.5 : 1.75;
}

/** Everything needed to draw tests over time in a space `width` pixels wide. */
export function layoutTrend(points: readonly TrendPoint[], width: number): TrendLayout {
  const n = points.length;
  const speeds = points.flatMap((p) => [p.wpm, p.avgWpm]);
  const accuracies = points.flatMap((p) => [p.accuracy, p.avgAccuracy]).filter((a) => a !== null);
  const speedRange = niceRange(n ? Math.min(...speeds) : 0, n ? Math.max(...speeds) : 0, { minStep: 5 });
  const accuracyRange = niceRange(accuracies.length ? Math.min(...accuracies) : 95, accuracies.length ? Math.max(...accuracies) : 100, {
    intervals: 2,
    minStep: 1,
    max: 100,
  });

  // The axis labels sit left of the panels, so the margin grows with the longest one.
  const longest = Math.max(String(speedRange.hi).length, String(accuracyRange.hi).length);
  const left = Math.max(MARGIN.left, LABEL_GAP + longest * DIGIT_WIDTH + 6);
  const plotWidth = Math.max(MIN_PLOT_WIDTH, width - left - MARGIN.right);

  const speed: Box = { x: left, y: MARGIN.top, w: plotWidth, h: SPEED_HEIGHT };
  const accuracy: Box = { x: left, y: speed.y + speed.h + PANEL_GAP, w: plotWidth, h: ACCURACY_HEIGHT };
  const bottom = accuracy.y + accuracy.h;

  const step = n > 1 ? (plotWidth - 2 * INSET) / (n - 1) : 0;
  const xs = Array.from({ length: n }, (_, i) => (n === 1 ? left + plotWidth / 2 : left + INSET + i * step));

  const yIn = (box: Box, range: Range) => (value: number) =>
    box.y + box.h * (1 - (Math.min(range.hi, Math.max(range.lo, value)) - range.lo) / (range.hi - range.lo));
  const speedY = yIn(speed, speedRange);
  const accuracyY = yIn(accuracy, accuracyRange);

  const avgWpmPoints = points.map((p, i) => ({ x: xs[i], y: speedY(p.avgWpm) }));
  const accuracyAt = (value: number | null, i: number) => (value === null ? null : { x: xs[i], y: accuracyY(value) });
  const avgAccPoints = points.map((p, i) => accuracyAt(p.avgAccuracy, i));

  return {
    width: Math.max(width, left + plotWidth + MARGIN.right),
    height: bottom + AXIS_BAND,
    speed,
    accuracy,
    inset: INSET,
    xs,
    speedRange,
    accuracyRange,
    speedTicks: speedRange.ticks.map((value) => ({ value, y: speedY(value) })),
    accuracyTicks: accuracyRange.ticks.map((value) => ({ value, y: accuracyY(value) })),
    xTicks: tickIndexes(n, Math.max(2, plotWidth / X_LABEL_ROOM)).map((index) => ({ index, x: xs[index] })),
    axisY: bottom + 17,
    wpmDots: points.map((p, i) => ({ x: xs[i], y: speedY(p.wpm) })),
    accDots: points.map((p, i) => accuracyAt(p.accuracy, i)),
    avgWpmPoints,
    avgAccPoints,
    avgWpmPath: linePath(avgWpmPoints),
    avgAccPath: linePath(avgAccPoints.filter((p) => p !== null)),
    dotRadius: dotRadiusFor(n),
  };
}

export interface CalendarLayout {
  /** Side of one day's square, in pixels. */
  cell: number;
  gap: number;
  /** Room for the weekday names. */
  left: number;
  /** Room for the month names. */
  top: number;
  width: number;
  height: number;
  /** Left edge of a week's column. */
  x(week: number): number;
  /** Top edge of a weekday's row (0 is Monday). */
  y(weekday: number): number;
}

const CALENDAR = { left: 30, top: 18, gap: 3, minCell: 10, maxCell: 14 };

/**
 * The calendar's grid for a space `width` pixels wide. Squares shrink to fit
 * but never below 10 pixels: on a phone the calendar is wider than its card
 * and scrolls sideways instead.
 */
export function calendarLayout(width: number, weeks: number): CalendarLayout {
  const { left, top, gap, minCell, maxCell } = CALENDAR;
  const fit = Math.floor((width - left) / Math.max(1, weeks)) - gap;
  const cell = Math.min(maxCell, Math.max(minCell, fit));
  const pitch = cell + gap;
  return {
    cell,
    gap,
    left,
    top,
    width: left + weeks * pitch - gap,
    height: top + 7 * pitch - gap,
    x: (week) => left + week * pitch,
    y: (weekday) => top + weekday * pitch,
  };
}
