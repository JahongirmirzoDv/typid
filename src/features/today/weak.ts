/**
 * The weak-key drill of the daily session: which key it leans on, why, and the
 * stream of real words chosen for it. Pure: the clock and the dice are passed in.
 */
import { chooseWords, explain, pickFocus, type KeyStat } from "@/engine/adaptive";
import { keyGroups, lessonWords } from "@/engine/generate";
import type { Rng } from "@/engine/rng";
import type { Token, WordSource } from "@/engine/types";

const isLetter = (key: string) => key.length === 1 && key >= "a" && key <= "z";

export interface WeakFocus {
  /** The key the drill leans on; null when every known letter is mastered. */
  key: string | null;
  /** One sentence on why, from the trainer's own `explain`. */
  why: string;
}

/**
 * The key the weak-key drill is about, and why. Only letters are considered:
 * the drill is made of real words, and those are made of letters.
 */
export function weakFocus(
  keys: readonly string[],
  keyStats: Readonly<Record<string, KeyStat>>,
  targetWpm: number,
): WeakFocus {
  const key = pickFocus(keys.filter(isLetter), keyStats, targetWpm);
  if (key === null) return { key, why: "Every key you know is at your target speed. This drill keeps them that way." };
  return { key, why: explain(key, keyStats[key], targetWpm) };
}

/** Words are made this many at a time: enough for each missed key to have its turn. */
const MISSED_BATCH = 30;

/**
 * An endless stream of words that each hold one of the keys missed in today's
 * reviews. Like the words of a lesson, they are real ones as long as the known
 * keys make enough of them.
 */
export function missedSource(opts: { pool: readonly string[]; keys: readonly string[]; missed: readonly string[]; rng: Rng }): WordSource {
  const allowed = new Set(opts.keys);
  const queue: string[] = [];
  return {
    next(count: number): Token[] {
      while (queue.length < count) {
        const words = lessonWords(opts.pool, allowed, opts.missed, opts.rng, MISSED_BATCH);
        if (words.length === 0) break;
        queue.push(...words);
      }
      return queue.splice(0, count).map((text) => ({ text, sep: " " }));
    },
  };
}

export interface WeakSourceOptions {
  /** Real words to choose from. */
  pool: readonly string[];
  /** The characters the learner knows. */
  keys: readonly string[];
  keyStats: Readonly<Record<string, KeyStat>>;
  pairStats: Readonly<Record<string, KeyStat>>;
  focus: string | null;
  targetWpm: number;
  /** Epoch ms. */
  now: number;
  rng: Rng;
}

/**
 * An endless stream of words chosen by the smart trainer (`chooseWords`) from
 * the keys the learner knows. With too few real words to choose from (the
 * first days of the course) it is topped up with groups of the known letters.
 */
export function weakSource(opts: WeakSourceOptions): WordSource {
  const allowed = new Set(opts.keys);
  const letters = opts.keys.filter(isLetter);
  const groupKeys = letters.length >= 2 ? letters : opts.keys.filter((key) => key.trim() !== "");
  let previous: string | null = null;
  return {
    next(count: number): Token[] {
      const words = chooseWords({
        pool: opts.pool,
        allowed,
        count,
        keyStats: opts.keyStats,
        pairStats: opts.pairStats,
        focus: opts.focus,
        targetWpm: opts.targetWpm,
        now: opts.now,
        rng: opts.rng,
        fallback: (n) => keyGroups(groupKeys, opts.rng, Math.max(n, 24)),
        previous,
      });
      if (words.length > 0) previous = words[words.length - 1];
      return words.map((text) => ({ text, sep: " " }));
    },
  };
}
