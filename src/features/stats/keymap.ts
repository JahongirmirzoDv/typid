/**
 * Per-key statistics turned into what the stats page draws: heatmap tones by
 * physical key, the slowest and least accurate keys, averages per finger and
 * the slowest letter pairs. Pure.
 */
import { SIX_KEY_ALTERNATE_FINGER, keysOf } from "@/content/keys";
import { fingerLabel, locate } from "@/content/keyboard";
import { FINGERS, type Finger, type Layout } from "@/content/types";
import { PAIR_MIN_ATTEMPTS, accuracyScore, keyWpm, strength, type KeyStat } from "@/engine/adaptive";
import type { KeyTone } from "@/features/learn/visual.types";

export type HeatMode = "speed" | "errors";

/** A key needs this many attempts before it is graded or ranked. */
export const MIN_KEY_ATTEMPTS = 5;
/** Strength (speed against the target, times accuracy) at or above which a key reads as strong. */
export const SPEED_GOOD = 0.9;
/** Strength at or above which a key reads as fine; below it the key is weak. */
export const SPEED_OK = 0.65;
/** Error rate at or below which a key reads as accurate: the course's 95% bar. */
export const ERROR_GOOD = 0.05;
/** Error rate at or below which a key reads as fine; above it the key is weak. */
export const ERROR_OK = 0.1;

const EPS = 1e-9;

/** Several records as one, each weighed by its attempts. `null` for none. */
export function mergeStats(stats: readonly KeyStat[]): KeyStat | null {
  let n = 0;
  let timed = 0;
  let ms = 0;
  let err = 0;
  let lastSeen = 0;
  for (const s of stats) {
    n += s.n;
    err += s.n * s.emaErr;
    lastSeen = Math.max(lastSeen, s.lastSeen);
    if (s.emaMs !== null) {
      timed += s.n;
      ms += s.n * s.emaMs;
    }
  }
  if (stats.length === 0 || n === 0) return null;
  return { n, emaMs: timed === 0 ? null : ms / timed, emaErr: err / n, lastSeen };
}

function groupBy(keyStats: Readonly<Record<string, KeyStat>>, groupOf: (ch: string) => string | null) {
  const groups = new Map<string, { chars: string[]; stats: KeyStat[] }>();
  for (const [ch, s] of Object.entries(keyStats)) {
    const id = groupOf(ch);
    if (id === null) continue;
    const group = groups.get(id) ?? { chars: [], stats: [] };
    group.chars.push(ch);
    group.stats.push(s);
    groups.set(id, group);
  }
  return groups;
}

/** Statistics per physical key: the characters of a key (a and A, ; and :) are merged under its code. */
export function statsByCode(layout: Layout, keyStats: Readonly<Record<string, KeyStat>>): Record<string, KeyStat> {
  const out: Record<string, KeyStat> = {};
  for (const [code, group] of groupBy(keyStats, (ch) => locate(layout, ch)?.key.code ?? null)) {
    const merged = mergeStats(group.stats);
    if (merged) out[code] = merged;
  }
  return out;
}

/**
 * How a key is coloured on the heatmap. A key with fewer than five attempts gets no grade. Nor
 * does a key that was never timed get one for speed, unless its mistakes make it weak at any speed.
 */
export function toneFor(stat: KeyStat | undefined, mode: HeatMode, targetWpm: number): KeyTone {
  if (!stat || stat.n < MIN_KEY_ATTEMPTS) return "none";
  if (mode === "errors") {
    if (stat.emaErr <= ERROR_GOOD + EPS) return "good";
    return stat.emaErr <= ERROR_OK + EPS ? "ok" : "weak";
  }
  if (stat.emaMs === null) return accuracyScore(stat) < SPEED_OK - EPS ? "weak" : "none";
  const s = strength(stat, targetWpm);
  if (s >= SPEED_GOOD - EPS) return "good";
  return s >= SPEED_OK - EPS ? "ok" : "weak";
}

/**
 * A tone for every character key and the space bar, by key code. Enter is
 * graded once it has been typed; the other keys are left as they are drawn.
 */
export function heatTones(
  layout: Layout,
  keyStats: Readonly<Record<string, KeyStat>>,
  mode: HeatMode,
  targetWpm: number,
): Record<string, KeyTone> {
  const byCode = statsByCode(layout, keyStats);
  const tones: Record<string, KeyTone> = {};
  for (const key of keysOf(layout)) {
    if (key.kind === "char" || key.kind === "space") tones[key.code] = toneFor(byCode[key.code], mode, targetWpm);
  }
  if (byCode.Enter) tones.Enter = toneFor(byCode.Enter, mode, targetWpm);
  return tones;
}

export interface KeyRank {
  /** The character. */
  key: string;
  /** Attempts so far. */
  n: number;
  /** Speed of the key in WPM; `null` if it was never timed. */
  wpm: number | null;
  /** Share of attempts that were right, 0 to 100. */
  accuracy: number;
}

function rank(key: string, s: KeyStat): KeyRank {
  return { key, n: s.n, wpm: keyWpm(s), accuracy: accuracyScore(s) * 100 };
}

/** The slowest keys with enough attempts, slowest first. Keys that were never timed are left out. */
export function slowestKeys(
  keyStats: Readonly<Record<string, KeyStat>>,
  count = 5,
  minAttempts = MIN_KEY_ATTEMPTS,
): KeyRank[] {
  return Object.entries(keyStats)
    .filter(([, s]) => s.n >= minAttempts && s.emaMs !== null && s.emaMs > 0)
    .sort(([a, sa], [b, sb]) => (sb.emaMs as number) - (sa.emaMs as number) || a.localeCompare(b))
    .slice(0, count)
    .map(([key, s]) => rank(key, s));
}

/** Whether any key has been missed, even one with too few attempts to be ranked. */
export function anyMissed(keyStats: Readonly<Record<string, KeyStat>>): boolean {
  return Object.values(keyStats).some((s) => s.emaErr > EPS);
}

/** The keys with the most mistakes, worst first. Keys that are never wrong are left out. */
export function leastAccurateKeys(
  keyStats: Readonly<Record<string, KeyStat>>,
  count = 5,
  minAttempts = MIN_KEY_ATTEMPTS,
): KeyRank[] {
  return Object.entries(keyStats)
    .filter(([, s]) => s.n >= minAttempts && s.emaErr > EPS)
    .sort(([a, sa], [b, sb]) => sb.emaErr - sa.emaErr || sb.n - sa.n || a.localeCompare(b))
    .slice(0, count)
    .map(([key, s]) => rank(key, s));
}

export interface FingerStat {
  finger: Finger;
  /** Attempts on this finger's keys. */
  n: number;
  /** Average speed of the finger in WPM; `null` with no timed presses. */
  wpm: number | null;
  /** Share of attempts that were right, 0 to 100; `null` with no attempts. */
  accuracy: number | null;
  /** The characters counted, in the order they were stored. */
  keys: string[];
}

/**
 * Speed and accuracy per finger, for all ten fingers in hand order. `sixFinger`
 * says which index finger the learner types 6 with.
 */
export function fingerStats(
  layout: Layout,
  keyStats: Readonly<Record<string, KeyStat>>,
  sixFinger: "left" | "right" = "right",
): FingerStat[] {
  const fingerOf = (ch: string): Finger | null => {
    const loc = locate(layout, ch);
    if (!loc) return null;
    return loc.key.code === "Digit6" && sixFinger === "left" ? SIX_KEY_ALTERNATE_FINGER : loc.key.finger;
  };
  const groups = groupBy(keyStats, fingerOf);
  return FINGERS.map((finger) => {
    const group = groups.get(finger);
    const merged = group ? mergeStats(group.stats) : null;
    if (!group || !merged) return { finger, n: 0, wpm: null, accuracy: null, keys: [] };
    return { finger, n: merged.n, wpm: keyWpm(merged), accuracy: accuracyScore(merged) * 100, keys: group.chars };
  });
}

/** A finger as a row label: "Left pinky", "Right middle". */
export function fingerName(finger: Finger): string {
  const [hand, name] = finger.split("-");
  return `${hand.charAt(0).toUpperCase()}${hand.slice(1)} ${name}`;
}

/** The per-finger numbers in a few sentences, for people who cannot see the chart. */
export function describeFingers(fingers: readonly FingerStat[]): string {
  const timed = fingers.filter((f) => f.wpm !== null && f.accuracy !== null);
  if (timed.length === 0) return "No finger has been timed yet.";
  const wpm = (f: FingerStat) => f.wpm as number;
  const accuracy = (f: FingerStat) => f.accuracy as number;
  const percent = (f: FingerStat) => `${Math.floor(accuracy(f) + EPS)}%`;
  if (timed.length === 1) {
    const only = timed[0];
    return `Only your ${fingerLabel(only.finger)} has been timed so far: ${Math.round(wpm(only))} wpm at ${percent(only)} accuracy.`;
  }
  const plain = (f: FingerStat) => f.finger.replace("-", " ");
  const fastest = timed.reduce((a, b) => (wpm(b) > wpm(a) ? b : a));
  const slowest = timed.reduce((a, b) => (wpm(b) < wpm(a) ? b : a));
  const sloppiest = timed.reduce((a, b) => (accuracy(b) < accuracy(a) ? b : a));
  return [
    `Your fastest finger is the ${plain(fastest)} at ${Math.round(wpm(fastest))} wpm.`,
    `Your slowest is the ${plain(slowest)} at ${Math.round(wpm(slowest))} wpm.`,
    `Your least accurate is the ${plain(sloppiest)} at ${percent(sloppiest)}.`,
  ].join(" ");
}

export interface PairRank {
  pair: string;
  n: number;
  /** Smoothed time from the first letter to the second, in ms. */
  ms: number;
  /** The same as a speed, in WPM. */
  wpm: number;
}

/** The slowest letter pairs with enough attempts, slowest first. */
export function slowestPairs(
  pairStats: Readonly<Record<string, KeyStat>>,
  count = 10,
  minAttempts = PAIR_MIN_ATTEMPTS,
): PairRank[] {
  return Object.entries(pairStats)
    .filter(([, s]) => s.n >= minAttempts && s.emaMs !== null && s.emaMs > 0)
    .sort(([a, sa], [b, sb]) => (sb.emaMs as number) - (sa.emaMs as number) || a.localeCompare(b))
    .slice(0, count)
    .map(([pair, s]) => ({ pair, n: s.n, ms: s.emaMs as number, wpm: keyWpm(s) as number }));
}
