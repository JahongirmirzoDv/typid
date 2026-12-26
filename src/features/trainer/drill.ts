/**
 * The smart trainer's own logic: which keys are in play, how a drill is built
 * from real words, how a key tile is coloured, and what a finished drill
 * changed. Pure: the clock and the seed are passed in. The scoring itself
 * (strength, mastery, focus, word choice) lives in `src/engine/adaptive.ts`.
 */
import { chooseWords, isMastered, pickFocus, strength, type KeyStat } from "@/engine/adaptive";
import { pseudoWords, tokenize } from "@/engine/generate";
import { createRng } from "@/engine/rng";
import type { Token } from "@/engine/types";
import type { KeyTone } from "@/features/learn/visual.types";

/** Words in one drill. */
export const DRILL_WORDS = 30;
/** Under this accuracy (percent) a drill's speed gains are not counted. */
export const ACCURACY_GATE = 90;
/** A key is listed as improved when its strength rose by at least this much (0-1). */
export const MIN_GAIN = 0.01;
/** The most improved keys a summary lists. */
export const MAX_IMPROVED = 6;

const ALPHABET: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz"];
const isLower = (ch: string) => ch.length === 1 && ch >= "a" && ch <= "z";

type Stats = Readonly<Record<string, KeyStat>>;

/**
 * The keys the trainer works on: the letters the course has taught, in the
 * order they were taught, or every letter when `allKeys` is on. Drills are
 * made of real lower-case words, so only letters can be trained here.
 */
export function keysInPlay(knownKeys: readonly string[], allKeys: boolean): string[] {
  if (allKeys) return [...ALPHABET];
  return [...new Set(knownKeys.filter(isLower))];
}

/** A key tile's colour, from never typed, through weak and fair, to strong. */
export function toneOf(stat: KeyStat | undefined, targetWpm: number): KeyTone {
  if (!stat || stat.n === 0) return "none";
  const s = strength(stat, targetWpm);
  if (s < 0.6) return "weak";
  if (s < 0.9) return "ok";
  return "good";
}

export interface DrillInput {
  /** Real words to choose from, most common first. */
  pool: readonly string[];
  /** The keys in play; every word uses only these. */
  keys: readonly string[];
  keyStats: Stats;
  pairStats: Stats;
  /** The key being drilled, or `null`. */
  focus: string | null;
  targetWpm: number;
  /** Epoch ms. */
  now: number;
  /** Decides the words. The same seed and data give the same drill. */
  seed: string;
  /** The last word of the drill before, so this one does not open with it. */
  previous?: string | null;
  /** Words wanted. Default 30. */
  count?: number;
}

export interface Drill {
  words: string[];
  tokens: Token[];
}

/**
 * One drill: about thirty words that lean on the learner's weak keys, with the
 * focus key in at least six of every ten. Real words where enough fit the keys
 * in play; made-up letter groups fill in while only a few keys are known.
 */
export function buildDrill(input: DrillInput): Drill {
  const rng = createRng(`trainer:${input.seed}`);
  const { focus } = input;
  const count = input.count ?? DRILL_WORDS;
  const words = chooseWords({
    pool: input.pool,
    allowed: new Set(input.keys),
    count,
    keyStats: input.keyStats,
    pairStats: input.pairStats,
    focus,
    targetWpm: input.targetWpm,
    now: input.now,
    rng,
    previous: input.previous ?? null,
    fallback: (n) => [
      ...(focus ? pseudoWords(input.keys, rng, n, { mustInclude: focus }) : []),
      ...pseudoWords(input.keys, rng, n),
    ],
  });
  return { words, tokens: tokenize(words.join(" ")) };
}

/**
 * The keys that carry the mastered mark after a drill. A key earns it with 20
 * presses at target speed and 95% accuracy, and keeps it through a small dip
 * (`was` holds the marks from before). When `countGains` is false, because the
 * drill was too inaccurate for its speed to mean anything, no key earns a new
 * mark, though a key can still lose one.
 */
export function nextMastered(
  keys: readonly string[],
  stats: Stats,
  targetWpm: number,
  was: ReadonlySet<string>,
  countGains: boolean,
): string[] {
  return keys.filter((key) => {
    const had = was.has(key);
    if (!had && !countGains) return false;
    return isMastered(stats[key], targetWpm, had);
  });
}

/**
 * The key to drill next: the one the learner chose, while it is in play;
 * otherwise the weakest key that is neither mastered nor skipped for now.
 * `null` when there is no such key.
 */
export function chooseFocus(
  keys: readonly string[],
  stats: Stats,
  targetWpm: number,
  opts: { chosen: string | null; skipped: ReadonlySet<string>; mastered: ReadonlySet<string> },
): string | null {
  if (opts.chosen !== null && keys.includes(opts.chosen)) return opts.chosen;
  const open = keys.filter((key) => !opts.skipped.has(key) && !opts.mastered.has(key));
  return pickFocus(open, stats, targetWpm);
}

/** True when there are keys in play and every one of them is mastered. */
export function allMastered(keys: readonly string[], mastered: ReadonlySet<string>): boolean {
  return keys.length > 0 && keys.every((key) => mastered.has(key));
}

export interface Improved {
  key: string;
  /** Strength before and after the drill, as whole percentages. */
  from: number;
  to: number;
}

export interface DrillSummary {
  accuracy: number;
  wpm: number;
  /** True when accuracy was under the gate: the trainer asks for care and counts no speed gains. */
  slowDown: boolean;
  /** Keys that got stronger, biggest gain first. Empty when `slowDown`. */
  improved: Improved[];
  /** Every key that carries the mastered mark after this drill. */
  mastered: string[];
  /** The ones that earned it in this drill. */
  newlyMastered: string[];
  /** One line for the learner. */
  message: string;
}

/**
 * What a finished drill changed, from the key statistics before and after it.
 * Under 90% accuracy the answer is "Slow down: accuracy first.": fast, sloppy
 * presses make a key look quicker than it is, so no gains are listed and no
 * key earns its mastered mark.
 */
export function summarizeDrill(input: {
  keys: readonly string[];
  before: Stats;
  after: Stats;
  accuracy: number;
  wpm: number;
  targetWpm: number;
  wasMastered: ReadonlySet<string>;
}): DrillSummary {
  const { keys, before, after, targetWpm, wasMastered } = input;
  const slowDown = input.accuracy < ACCURACY_GATE;
  const mastered = nextMastered(keys, after, targetWpm, wasMastered, !slowDown);

  const improved: (Improved & { gain: number })[] = [];
  if (!slowDown) {
    for (const key of keys) {
      const from = strength(before[key], targetWpm);
      const to = strength(after[key], targetWpm);
      if (to - from >= MIN_GAIN) improved.push({ key, from: Math.round(from * 100), to: Math.round(to * 100), gain: to - from });
    }
    improved.sort((a, b) => b.gain - a.gain);
  }
  const listed = improved.slice(0, MAX_IMPROVED).map(({ key, from, to }) => ({ key, from, to }));

  const message = slowDown
    ? "Slow down: accuracy first."
    : improved.length > 0
      ? `${improved.length} ${improved.length === 1 ? "key" : "keys"} got stronger.`
      : "Steady. Keep that pace and the keys will follow.";

  return {
    accuracy: input.accuracy,
    wpm: input.wpm,
    slowDown,
    improved: listed,
    mastered,
    newlyMastered: mastered.filter((key) => !wasMastered.has(key)),
    message,
  };
}
