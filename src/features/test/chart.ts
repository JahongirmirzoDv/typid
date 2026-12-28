/**
 * The geometry of the run chart: scales, tick positions and line paths, worked
 * out as plain numbers so they can be tested without a browser. `RunChart.tsx`
 * only draws what this module returns.
 *
 * The chart has one speed axis. Mistakes are a different measure, so they get
 * their own thin strip under the plot (sharing the seconds axis) instead of a
 * second scale laid over the speed lines.
 */
import type { SecondSample } from "@/engine/types";

/** Per-second numbers of one run. The same shape as a stored result's `seconds`. */
export interface RunSeries {
  /** Net speed from the start up to the end of each second. */
  wpm: readonly number[];
  /** Raw speed during each second alone. */
  burst: readonly number[];
  /** Mistakes during each second; `null` when nobody can know them (see `withoutMistakes`). */
  errors: readonly number[] | null;
}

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

export interface ErrorBar extends Box {
  /** Which second (0-based) the bar belongs to. */
  index: number;
  count: number;
}

export interface ChartLayout {
  width: number;
  height: number;
  /** The speed plot. */
  plot: Box;
  /** The mistakes strip, or `null` for a run with no mistakes, or none that are known. */
  strip: Box | null;
  /** How far the first and last second sit inside the plot's edges. */
  inset: number;
  /** The x position of each second. */
  xs: number[];
  yMax: number;
  yTicks: { value: number; y: number }[];
  xTicks: { second: number; x: number }[];
  /** Baseline of the seconds labels. */
  axisY: number;
  wpmPoints: Point[];
  rawPoints: Point[];
  wpmPath: string;
  rawPath: string;
  /** The top of the mistakes scale: the most mistakes in any one second. */
  errorMax: number;
  errorBars: ErrorBar[];
}

const MARGIN = { top: 10, right: 12, left: 36 };
const PLOT_HEIGHT = 168;
const STRIP_GAP = 16;
const STRIP_HEIGHT = 28;
/** Room under the last panel for the seconds labels. */
const AXIS_BAND = 24;
const INSET = 8;
const MIN_PLOT_WIDTH = 40;
/** Roughly how much width one seconds label needs. */
const X_LABEL_ROOM = 44;
/** The gap between an axis label and the plot, and about how wide one digit is at the label size. */
const LABEL_GAP = 8;
const DIGIT_WIDTH = 7;
const MAX_BAR_WIDTH = 24;
const BAR_GAP = 2;

/** Makes per-second samples from the engine into chart series. */
export function toSeries(samples: readonly SecondSample[]): RunSeries {
  return {
    wpm: samples.map((s) => s.wpm),
    burst: samples.map((s) => s.burst),
    errors: samples.map((s) => s.errors),
  };
}

/**
 * The same run with nothing said about mistakes. For free writing, which has no
 * text to compare with: a count of zero would read as "no mistakes".
 */
export function withoutMistakes(series: RunSeries): RunSeries {
  return { ...series, errors: null };
}

/** The smallest of 1, 2, 5 times a power of ten that is at least `raw`, and never under 1. */
function niceStep(raw: number): number {
  if (!(raw > 1)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/**
 * Clean axis values from zero up to at least `max`, in at most `maxIntervals`
 * steps. With nothing above zero the axis runs to 10.
 */
export function niceTicks(max: number, maxIntervals = 5): number[] {
  const span = max > 0 ? max : 10;
  const step = niceStep(span / Math.max(1, maxIntervals));
  const top = Math.ceil(span / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const SECOND_STEPS = [1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600];

/** Which seconds to label on a run of `count` seconds when there is room for `maxTicks` labels. */
export function secondTicks(count: number, maxTicks: number): number[] {
  if (count <= 0) return [];
  const room = Math.max(1, Math.floor(maxTicks));
  const step = SECOND_STEPS.find((s) => Math.floor(count / s) <= room) ?? SECOND_STEPS[SECOND_STEPS.length - 1];
  const out: number[] = [];
  for (let s = step; s <= count; s += step) out.push(s);
  return out;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** An SVG path through the points, joined by straight segments. */
export function linePath(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${round2(p.x)},${round2(p.y)}`).join("");
}

/** Everything needed to draw a run in a space `width` pixels wide. */
export function layoutChart(series: RunSeries, width: number): ChartLayout {
  const n = series.wpm.length;
  const errors = series.errors ?? [];

  let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, series.wpm[i] ?? 0, series.burst[i] ?? 0);
  const ticks = niceTicks(top);
  const yMax = ticks[ticks.length - 1];

  // The axis labels sit left of the plot, so the margin grows with the longest one.
  const left = Math.max(MARGIN.left, LABEL_GAP + String(yMax).length * DIGIT_WIDTH + 6);
  const plotWidth = Math.max(MIN_PLOT_WIDTH, width - left - MARGIN.right);
  const plot: Box = { x: left, y: MARGIN.top, w: plotWidth, h: PLOT_HEIGHT };

  const errorMax = errors.reduce((m, e) => Math.max(m, e), 0);
  const strip: Box | null =
    errorMax > 0 ? { x: plot.x, y: plot.y + plot.h + STRIP_GAP, w: plot.w, h: STRIP_HEIGHT } : null;
  const bottom = strip ? strip.y + strip.h : plot.y + plot.h;

  const step = n > 1 ? (plot.w - 2 * INSET) / (n - 1) : plot.w;
  const xs = Array.from({ length: n }, (_, i) => (n === 1 ? plot.x + plot.w / 2 : plot.x + INSET + i * step));

  const yOf = (value: number) => plot.y + plot.h * (1 - Math.max(0, value) / yMax);

  const wpmPoints = xs.map((x, i) => ({ x, y: yOf(series.wpm[i] ?? 0) }));
  const rawPoints = xs.map((x, i) => ({ x, y: yOf(series.burst[i] ?? 0) }));

  const errorBars: ErrorBar[] = [];
  if (strip) {
    const barWidth = Math.min(MAX_BAR_WIDTH, Math.max(1.5, step - BAR_GAP));
    for (let i = 0; i < n; i++) {
      const count = errors[i] ?? 0;
      if (count <= 0) continue;
      const h = Math.max(2, (count / errorMax) * strip.h);
      errorBars.push({ index: i, count, x: xs[i] - barWidth / 2, y: strip.y + strip.h - h, w: barWidth, h });
    }
  }

  return {
    width: Math.max(width, plot.x + plot.w + MARGIN.right),
    height: bottom + AXIS_BAND,
    plot,
    strip,
    inset: INSET,
    xs,
    yMax,
    yTicks: ticks.map((value) => ({ value, y: yOf(value) })),
    xTicks: secondTicks(n, Math.max(2, Math.floor(plot.w / X_LABEL_ROOM))).map((second) => ({
      second,
      x: xs[second - 1],
    })),
    axisY: bottom + 17,
    wpmPoints,
    rawPoints,
    wpmPath: linePath(wpmPoints),
    rawPath: linePath(rawPoints),
    errorMax,
    errorBars,
  };
}

/** The second (0-based) closest to a horizontal position, or -1 for an empty chart. */
export function nearestIndex(layout: ChartLayout, x: number): number {
  let best = -1;
  let distance = Infinity;
  layout.xs.forEach((sx, i) => {
    const d = Math.abs(sx - x);
    if (d < distance) {
      distance = d;
      best = i;
    }
  });
  return best;
}

function indexOfMax(xs: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] > xs[best]) best = i;
  return best;
}

function indexOfMin(xs: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < xs.length; i++) if (xs[i] < xs[best]) best = i;
  return best;
}

/** The run in a few sentences, for people who cannot see the chart. */
export function describeRun(series: RunSeries): string {
  const n = series.wpm.length;
  if (n === 0) return "There is nothing to chart for this run.";

  const parts = [`Speed over ${n} ${n === 1 ? "second" : "seconds"}.`, `You finished at ${Math.round(series.wpm[n - 1])} wpm.`];

  if (n > 1) {
    const fast = indexOfMax(series.burst);
    const slow = indexOfMin(series.burst);
    parts.push(
      `Your fastest second was second ${fast + 1} at ${Math.round(series.burst[fast])} wpm, and your slowest was second ${slow + 1} at ${Math.round(series.burst[slow])} wpm.`,
    );
  }

  if (series.errors) {
    const total = series.errors.reduce((sum, e) => sum + e, 0);
    const worst = indexOfMax(series.errors);
    const where = total > 1 && series.errors[worst] * 2 > total ? `, most of them in second ${worst + 1}` : "";
    parts.push(total === 0 ? "You made no mistakes." : `You made ${total} ${total === 1 ? "mistake" : "mistakes"}${where}.`);
  }
  return parts.join(" ");
}
