/**
 * What a session's event log says about single keys, letter pairs and words.
 * These samples feed the per-key learning stats (`adaptive.ts`) and the stats pages.
 */
import { readLog } from "./align";
import type { KeySample, LogEvent, PairSample, Stats } from "./types";

/** Gaps shorter than this (ms) are rollovers or key bounce, not a real press time. */
export const MIN_GAP_MS = 40;
/** Gaps longer than this (ms) are pauses, not a slow key. */
export const MAX_GAP_MS = 2000;

/** One row of the "pressed instead of" table. */
export interface Confusion {
  /** The key that was wanted. */
  expected: string;
  /** The key that was pressed instead. */
  typed: string;
  count: number;
}

/** The gap if it is a believable press time (40-2000 ms, both ends included), else `null`. */
function trusted(gap: number): number | null {
  return gap >= MIN_GAP_MS && gap <= MAX_GAP_MS ? gap : null;
}

/**
 * One sample per first attempt at a position: the key that was wanted, whether the
 * first press was right, and how long it took since the keystroke before it.
 * What was typed is lined up with the text first (`align.ts`), so that a slip is
 * held against the key that was missed and not against the letters after it.
 *
 * - A letter left out is a wrong sample with no `typed`: nothing was pressed instead.
 * - Of two letters in the wrong order, the one that came too late is wrong, with no
 *   `typed`; the other is right, with no time.
 * - A letter too many is a wrong sample for the letter that was wanted there. A key
 *   pressed twice says nothing about any other key and gives no sample.
 * - A rejected key (stop-on-error) is a wrong sample for the key that was wanted.
 *   The keys typed on after it without noticing give none.
 * - A separator that submits a word is a right sample for that separator, even
 *   when the word has a typo: the typo belongs to the letter, not to Space.
 * - A separator says nothing about itself, and gives no sample, when it is
 *   pressed well before the end of a word or when stop-on-word refuses it only
 *   because the word is still wrong.
 * - `ms` is `null` for the first keystroke of the session and the first of every
 *   word (that wait is reading ahead, not a slow key), after a deletion, for gaps
 *   outside 40-2000 ms and for every wrong attempt.
 * - Second attempts and characters typed past the end of a word give no sample
 *   either. The next sample is still timed from every keystroke left out.
 */
export function keySamples(log: readonly LogEvent[]): KeySample[] {
  return readLog(log).tries.map((t) => {
    const sample: KeySample = { key: t.key, ms: t.ms === null ? null : trusted(t.ms), correct: t.correct };
    if (t.typed !== undefined) sample.typed = t.typed;
    if (t.meta) sample.meta = t.meta;
    return sample;
  });
}

/**
 * Timed two-letter transitions: two first-attempt, correct letters typed one right
 * after the other at neighbouring positions of the same word. Gaps outside
 * 40-2000 ms are left out.
 */
export function pairSamples(log: readonly LogEvent[]): PairSample[] {
  const out: PairSample[] = [];
  const { tries } = readLog(log);
  for (let i = 1; i < tries.length; i++) {
    const a = tries[i - 1];
    const b = tries[i];
    if (!a.correct || !b.correct || b.ms === null) continue;
    if (a.word !== b.word || b.at !== a.at + 1 || b.press !== a.press + 1) continue;
    if (b.key === " " || b.key === "\n") continue;
    const ms = trusted(b.ms);
    if (ms !== null) out.push({ pair: a.key + b.key, ms });
  }
  return out;
}

/** Each string once, keeping the first place it appeared. */
function unique(xs: readonly string[]): string[] {
  return [...new Set(xs)];
}

/** The words that were submitted wrong, once each, in the order they came up. */
export function missedWords(stats: Stats): string[] {
  return unique(stats.words.filter((w) => !w.correct).map((w) => w.target));
}

/**
 * The slowest `share` (0-1) of the correctly typed words, slowest first, once each.
 * Words with no known speed are skipped. The share is rounded up, so any session
 * with a timed correct word gives at least one.
 */
export function slowWords(stats: Stats, share = 0.2): string[] {
  const timed: { target: string; wpm: number }[] = [];
  for (const w of stats.words) {
    if (w.correct && w.wpm !== null) timed.push({ target: w.target, wpm: w.wpm });
  }
  // The tiny subtraction keeps float noise (0.2 * 15 = 3.0000000000000004) from rounding up.
  const take = Math.min(timed.length, Math.max(0, Math.ceil(timed.length * share - 1e-9)));
  // Array.prototype.sort is stable: equally slow words keep their session order.
  timed.sort((a, b) => a.wpm - b.wpm);
  return unique(timed.slice(0, take).map((w) => w.target));
}

/**
 * Which keys were pressed instead of which, most frequent first (ties keep the
 * order they first happened). Only wrong samples that say what was typed count:
 * a letter that was left out has nothing in its place.
 */
export function confusions(samples: readonly KeySample[]): Confusion[] {
  const byPair = new Map<string, Confusion>();
  for (const s of samples) {
    if (s.correct || s.typed === undefined) continue;
    // Keys can be any character, so join with one that is never typed.
    const id = `${s.key}\u0000${s.typed}`;
    const row = byPair.get(id);
    if (row) row.count++;
    else byPair.set(id, { expected: s.key, typed: s.typed, count: 1 });
  }
  return [...byPair.values()].sort((a, b) => b.count - a.count);
}
