/**
 * The smart trainer's scoring: a small running record per key (and per letter
 * pair), what counts as mastered, which key to focus on next, and which words
 * make the best practice for it.
 *
 * Everything here is pure. The clock (`now`, epoch ms) and randomness (`rng`)
 * are passed in.
 */
import type { Rng } from "./rng";

/** What is remembered about one key or one letter pair. */
export interface KeyStat {
  /** Attempts counted so far, right and wrong. */
  n: number;
  /** Smoothed time of correct presses in ms; `null` until one has been timed. */
  emaMs: number | null;
  /** Smoothed error rate, 0 (never wrong) to 1 (always wrong). */
  emaErr: number;
  /** When it was last practised, epoch ms. */
  lastSeen: number;
}

/** Attempts a key needs before it can count as mastered. */
export const MASTERY_MIN_ATTEMPTS = 20;
/** Accuracy score (0-1) a key needs to become mastered. */
export const MASTERY_ACCURACY = 0.95;
/** A mastered key stays mastered while its speed score is at least this. */
export const MASTERY_KEEP_SPEED = 0.85;
/** A mastered key stays mastered while its accuracy score is at least this. */
export const MASTERY_KEEP_ACCURACY = 0.9;
/** A letter pair needs this many attempts before it can earn words a bonus. */
export const PAIR_MIN_ATTEMPTS = 5;
/** Share of chosen words that must contain the focus key. */
export const FOCUS_SHARE = 0.6;
/** Random candidates weighed up for each chosen word. */
export const CANDIDATES = 20;
/**
 * Below this many usable pool words, `chooseWords` tops the pool up from its fallback.
 * It does the same when no usable word has the focus key.
 */
export const MIN_POOL = 15;

/** The smoothing never gets slower than this, so old habits fade after about ten presses. */
const MIN_ALPHA = 0.1;
const DAY_MS = 86_400_000;
/** Guards whole-number rounding against float noise such as 0.6 * 5 = 3.0000000000000004. */
const EPS = 1e-9;

/**
 * Folds one attempt into a key's record and returns the new record.
 *
 * `n` grows by one and `alpha = max(0.1, 1 / n)`: a plain average for the first
 * ten attempts, then a moving one. The error rate moves towards 1 for a wrong
 * attempt and 0 for a right one. The time moves towards `sample.ms` only for a
 * right attempt with a time; the first such time sets it.
 */
export function updateKeyStat(
  prev: KeyStat | undefined,
  sample: { ms: number | null; correct: boolean },
  now: number,
): KeyStat {
  const n = (prev?.n ?? 0) + 1;
  const alpha = Math.max(MIN_ALPHA, 1 / n);
  const prevErr = prev?.emaErr ?? 0;
  const emaErr = prevErr + alpha * ((sample.correct ? 0 : 1) - prevErr);

  let emaMs = prev?.emaMs ?? null;
  if (sample.correct && sample.ms !== null) {
    emaMs = emaMs === null ? sample.ms : emaMs + alpha * (sample.ms - emaMs);
  }
  return { n, emaMs, emaErr, lastSeen: now };
}

/** Milliseconds per key at a typing speed, at 5 characters per word. */
export function targetMs(targetWpm: number): number {
  return 60000 / (targetWpm * 5);
}

/** The speed a key is typed at, in WPM; `null` until a press has been timed. */
export function keyWpm(stat: KeyStat): number | null {
  if (stat.emaMs === null || stat.emaMs <= 0) return null;
  return 60000 / stat.emaMs / 5;
}

/** Speed against the target: 1 is exactly on target, 0.5 half as fast, 0 when never timed. */
export function speedScore(stat: KeyStat, targetWpm: number): number {
  if (stat.emaMs === null || stat.emaMs <= 0) return 0;
  return targetMs(targetWpm) / stat.emaMs;
}

/** Share of attempts that are right, 0-1. */
export function accuracyScore(stat: KeyStat): number {
  return 1 - stat.emaErr;
}

/**
 * Whether a key counts as mastered. Earning it takes 20 attempts, target speed
 * and 95% accuracy. Pass the stored flag as `wasMastered`: a mastered key keeps
 * the flag until its speed score drops under 0.85 or its accuracy under 0.90,
 * so it does not flicker on and off around the bar.
 */
export function isMastered(stat: KeyStat | undefined, targetWpm: number, wasMastered = false): boolean {
  if (!stat) return false;
  const speed = speedScore(stat, targetWpm);
  const accuracy = accuracyScore(stat);
  if (wasMastered) return speed >= MASTERY_KEEP_SPEED && accuracy >= MASTERY_KEEP_ACCURACY;
  return stat.n >= MASTERY_MIN_ATTEMPTS && speed >= 1 && accuracy >= MASTERY_ACCURACY;
}

/** How well a key is known, 0-1: speed score (capped at 1) times accuracy. 0 for a key never typed. */
export function strength(stat: KeyStat | undefined, targetWpm: number): number {
  if (!stat) return 0;
  return Math.min(speedScore(stat, targetWpm), 1) * accuracyScore(stat);
}

/**
 * How much a key deserves practice: 1 for a strong key seen today, up to 5.
 * `1 + 3 * (1 - strength) + min(1, daysSinceSeen / 7)`; a key never typed weighs 4.
 */
export function weight(stat: KeyStat | undefined, targetWpm: number, now: number): number {
  if (!stat || stat.n === 0) return 4;
  const days = Math.max(0, now - stat.lastSeen) / DAY_MS;
  return 1 + 3 * (1 - strength(stat, targetWpm)) + Math.min(1, days / 7);
}

/**
 * The key to practise next: the weakest of `keys` that is not mastered yet.
 * Equal strength goes to the key with fewer attempts, then to the one listed
 * first. `null` when every key is mastered.
 */
export function pickFocus(
  keys: readonly string[],
  stats: Readonly<Record<string, KeyStat>>,
  targetWpm: number,
): string | null {
  let best: string | null = null;
  let bestStrength = Infinity;
  let bestN = Infinity;
  for (const key of keys) {
    const stat: KeyStat | undefined = stats[key];
    if (isMastered(stat, targetWpm)) continue;
    const s = strength(stat, targetWpm);
    const n = stat?.n ?? 0;
    if (s < bestStrength || (s === bestStrength && n < bestN)) {
      best = key;
      bestStrength = s;
      bestN = n;
    }
  }
  return best;
}

/** "r" -> "R", " " -> "Space", "R" -> "Capital R", "th" -> "TH". */
function keyLabel(key: string): string {
  if (key === " ") return "Space";
  if (key === "\n") return "Enter";
  if (key === "\t") return "Tab";
  if (/^[a-z]+$/.test(key)) return key.toUpperCase();
  if (/^[A-Z]$/.test(key)) return `Capital ${key}`;
  return key;
}

/** A 0-1 share as a whole percentage, rounded down so 94.9% never reads as 95%. */
function wholePercent(share: number): number {
  return Math.floor(share * 100 + EPS);
}

/**
 * One plain sentence on where a key stands and what to do about it:
 * "R: not practised enough yet." (under 20 attempts) /
 * "R: mastered." /
 * "R: accuracy is 88%. Slow down until it is above 95%." /
 * "R: 31 WPM, 96% accuracy. Aim for 35 WPM."
 * Pass the stored mastery flag as `wasMastered` so the sentence agrees with it.
 */
export function explain(key: string, stat: KeyStat | undefined, targetWpm: number, wasMastered = false): string {
  const name = keyLabel(key);
  if (!stat || stat.n < MASTERY_MIN_ATTEMPTS) return `${name}: not practised enough yet.`;
  if (isMastered(stat, targetWpm, wasMastered)) return `${name}: mastered.`;

  const accuracy = accuracyScore(stat);
  if (accuracy < MASTERY_ACCURACY) {
    const bar = Math.round(MASTERY_ACCURACY * 100);
    return `${name}: accuracy is ${wholePercent(accuracy)}%. Slow down until it is above ${bar}%.`;
  }
  const goal = `Aim for ${Math.round(targetWpm)} WPM.`;
  const wpm = keyWpm(stat);
  if (wpm === null) return `${name}: ${wholePercent(accuracy)}% accuracy. ${goal}`;
  return `${name}: ${Math.floor(wpm + EPS)} WPM, ${wholePercent(accuracy)}% accuracy. ${goal}`;
}

/**
 * The weakest letter pair with at least 5 attempts, or `null` when there is none.
 * `usable` limits the search to pairs that can be practised right now. Equal
 * strength goes to fewer attempts, then to alphabetical order.
 */
export function weakestPair(
  pairStats: Readonly<Record<string, KeyStat>>,
  targetWpm: number,
  usable?: (pair: string) => boolean,
): string | null {
  let best: string | null = null;
  let bestStrength = Infinity;
  let bestN = Infinity;
  for (const pair of Object.keys(pairStats)) {
    const stat = pairStats[pair];
    if (stat.n < PAIR_MIN_ATTEMPTS) continue;
    const s = strength(stat, targetWpm);
    const better =
      s < bestStrength ||
      (s === bestStrength && (stat.n < bestN || (stat.n === bestN && best !== null && pair < best)));
    // `usable` may be costly, so it is asked only about a pair that would take the lead.
    if (!better || (usable && !usable(pair))) continue;
    best = pair;
    bestStrength = s;
    bestN = stat.n;
  }
  return best;
}

/**
 * How good a word is as practice: the mean `weight` of its letters, plus 1 if
 * it contains the focus key, plus 0.5 if it contains the weak pair. Between 1 and
 * 6.5 for any real word; 0 for an empty string.
 */
export function scoreWord(
  word: string,
  ctx: {
    keyStats: Readonly<Record<string, KeyStat>>;
    targetWpm: number;
    now: number;
    focus: string | null;
    pair: string | null;
  },
): number {
  let sum = 0;
  let letters = 0;
  for (const ch of word) {
    sum += weight(ctx.keyStats[ch], ctx.targetWpm, ctx.now);
    letters++;
  }
  let score = letters === 0 ? 0 : sum / letters;
  if (ctx.focus && word.includes(ctx.focus)) score += 1;
  if (ctx.pair && word.includes(ctx.pair)) score += 0.5;
  return score;
}

/** Everything `chooseWords` needs: the words on offer, what the learner knows, the clock and the dice. */
export interface ChooseWordsOptions {
  /** Real words to choose from. */
  pool: readonly string[];
  /** Characters the learner has been taught; a word must use only these. `null` allows any word. */
  allowed: ReadonlySet<string> | null;
  /** How many words to return. */
  count: number;
  /** Per-key records, by character. */
  keyStats: Readonly<Record<string, KeyStat>>;
  /** Per-pair records, by two-letter string. */
  pairStats: Readonly<Record<string, KeyStat>>;
  /** The key being drilled (see `pickFocus`), or `null` for none. */
  focus: string | null;
  targetWpm: number;
  /** Current time, epoch ms. */
  now: number;
  rng: Rng;
  /**
   * Extra words (for example letter drills) used when fewer than 15 pool words
   * fit the allowed letters, or when none of those that fit has the focus key after
   * its first letter (then only its words with that key are used). Called at most once, with
   * `count`. Its words are held to the allowed letters too, and should include
   * some with the focus key.
   */
  fallback?: (count: number) => string[];
  /** The word shown just before this batch, so the batch does not start by repeating it. */
  previous?: string | null;
}

/** Two character codes as one number, so pairs can be indexed without building strings. */
function pairCode(a: number, b: number): number {
  return a * 65536 + b;
}

/** Every two-character sequence found in the words, as `pairCode` numbers. */
function pairsIn(words: readonly string[]): Set<number> {
  const out = new Set<number>();
  for (const w of words) {
    for (let i = 1; i < w.length; i++) out.add(pairCode(w.charCodeAt(i - 1), w.charCodeAt(i)));
  }
  return out;
}

/**
 * Chooses practice words that lean towards the learner's weak keys.
 *
 * 1. Keeps the pool words made only of allowed letters. If fewer than 15 are
 *    left, adds the fallback's words to them. If 15 or more are left but none
 *    has the focus key after its first letter, adds only the fallback's words
 *    that contain it.
 * 2. For each word wanted, draws 20 random candidates, scores each with
 *    `scoreWord`, and picks one with probability proportional to its score.
 * 3. At least 60% of the words contain the focus key, at every point along the
 *    list, whenever some usable word contains it.
 * 4. The same word never comes twice in a row. This rule wins: if only one
 *    usable word has the focus key, it appears every other word (50%); if only
 *    one usable word exists at all, the list stops after it.
 *
 * The result is shorter than `count` only in that last case, or empty when no
 * word is usable. The same options and seed always give the same list.
 *
 * Each call reads the whole pool once (a few ms for 10,000 words), so ask for a
 * batch of words at a time rather than one word per call.
 */
export function chooseWords(opts: ChooseWordsOptions): string[] {
  const { allowed, focus, rng, targetWpm, now, keyStats } = opts;
  const count = Math.max(0, Math.floor(opts.count));
  if (count === 0) return [];

  const pool: string[] = [];
  const inPool = new Set<string>();
  const add = (word: string): void => {
    if (word.length === 0 || inPool.has(word)) return;
    if (allowed) {
      for (let i = 0; i < word.length; i++) if (!allowed.has(word[i])) return;
    }
    inPool.add(word);
    pool.push(word);
  };
  for (const word of opts.pool) add(word);
  // A drill that names a focus key has to contain it, so a pool with no such word is topped up as well.
  // A key that only begins words is as good as missing: the first letter of a word is never timed, so the
  // key could not get any further. When enough words fit already, only the fallback's words with that key
  // are taken.
  const small = pool.length < MIN_POOL;
  const lacksFocus = !!focus && !pool.some((w) => w.indexOf(focus, 1) > 0);
  if (opts.fallback && (small || lacksFocus)) {
    for (const word of opts.fallback(count)) {
      if (small || (focus && word.includes(focus))) add(word);
    }
  }
  if (pool.length === 0) return [];

  const focusPool = focus ? pool.filter((w) => w.includes(focus)) : [];
  // The weakest pair that some usable word can actually practise. Looking through the
  // pool is quick when the pair is there. After one miss the pool's pairs are indexed
  // once, so a long run of pairs it lacks (punctuation, capitals) stays cheap.
  let poolPairs: Set<number> | null = null;
  const inSomeWord = (p: string): boolean => {
    if (p.length !== 2) return false;
    if (poolPairs) return poolPairs.has(pairCode(p.charCodeAt(0), p.charCodeAt(1)));
    if (pool.some((w) => w.includes(p))) return true;
    poolPairs = pairsIn(pool);
    return false;
  };
  const pair = weakestPair(opts.pairStats, targetWpm, inSomeWord);

  const scores = new Map<string, number>();
  const scoreOf = (word: string): number => {
    let s = scores.get(word);
    if (s === undefined) {
      s = scoreWord(word, { keyStats, targetWpm, now, focus, pair });
      scores.set(word, s);
    }
    return s;
  };

  /** One weighted pick from `source` that differs from `prev`; `null` if `prev` is all it has. */
  const draw = (source: readonly string[], prev: string | null): string | null => {
    if (source.length === 1 && source[0] === prev) return null;
    const candidates: string[] = [];
    const weights: number[] = [];
    for (let i = 0; i < CANDIDATES; i++) {
      let at = rng.int(source.length);
      // The pool has no duplicates, so the neighbour of the previous word is a different word.
      if (source[at] === prev) at = (at + 1) % source.length;
      candidates.push(source[at]);
      weights.push(scoreOf(source[at]));
    }
    return rng.weighted(candidates, weights);
  };

  const out: string[] = [];
  let prev = opts.previous ?? null;
  let withFocus = 0;
  for (let i = 0; i < count; i++) {
    // Owed a focus word whenever the list so far, plus this word, would fall under the share.
    const owed = focusPool.length > 0 && withFocus < Math.ceil((i + 1) * FOCUS_SHARE - EPS);
    const word = (owed ? draw(focusPool, prev) : null) ?? draw(pool, prev);
    if (word === null) break;
    out.push(word);
    if (focus && word.includes(focus)) withFocus++;
    prev = word;
  }
  return out;
}
