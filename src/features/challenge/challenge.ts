/**
 * What a challenge to a friend holds, how it goes into a link and how it is
 * read back. Pure: no DOM, no clock.
 *
 * The whole challenge is in the part of the link after the "#", which a
 * browser never sends to a server. The text itself is not in it: the test's
 * settings and the seed (or a quote's id) make the same text again.
 *
 * Whoever opens a link gets something a stranger may have written, so nothing
 * in it is used before `fromLink` has checked it. Making a challenge goes
 * through the same check: a run that a link could not carry has no challenge.
 */
import { charsToWpm } from "@/engine/math";
import { netChars, replay } from "@/engine/stats";
import type { SessionRecord, Stats } from "@/engine/types";
import { TIERS, TIME_OPTIONS, WORD_OPTIONS, textKey, type Difficulty } from "@/features/test/config";
import { resultFigures } from "@/features/test/share";
import { cleanLabel, decodeLink, encodeLink } from "@/lib/linkCode";
import type { TestConfig, TestMode } from "@/store/settings";

/** The longest name a challenge carries, in characters. */
export const NAME_MAX = 20;
/** The most points the recorded progress has. */
export const MAX_POINTS = 60;
/** A run that took longer than an hour was left open, not typed. */
const MAX_DURATION_MS = 3_600_000;
/** Faster than anyone types: a link that says more than this was made up. */
const MAX_WPM = 999;
/** A timed text has no end, so its mark is taken from the words a new run starts with. */
const MARK_WORDS = 100;

export interface Challenge {
  /** The test. Settings that say nothing for its mode are at their plain values. */
  config: TestConfig;
  /** Makes the random words; empty for a quote. */
  seed: string;
  /** The quote to type, for a quote test. */
  quoteId: string | null;
  difficulty: Difficulty;
  /** A mark of the text (`textMark`): a different one means the text has changed since. */
  text: string;
  /** The challenger's speed and accuracy, as whole numbers, the way their result showed them. */
  wpm: number;
  accuracy: number;
  durationMs: number;
  /**
   * How many characters of the text the challenger had finished correctly at
   * the end of each step of time (`stepOf`); the last one is where they ended.
   */
  progress: readonly number[];
  /** The challenger's name; empty when they gave none. */
  name: string;
}

/** The time between two points of the recorded progress: whole seconds, as few as keep the points within `MAX_POINTS`. */
export function stepOf(durationMs: number): number {
  return Math.max(1, Math.ceil(durationMs / (MAX_POINTS * 1000))) * 1000;
}

/** How many points the recorded progress of a run this long has. The last step may be a short one. */
export function pointsOf(durationMs: number): number {
  return Math.ceil(durationMs / stepOf(durationMs));
}

/** A short mark of the text of a run (`textKey`), from the run's words before or after it was typed. */
export function textMark(words: readonly { target: string }[], mode: TestMode): string {
  const marked = mode === "time" ? words.slice(0, MARK_WORDS) : words;
  return textKey(marked.map((w) => w.target).join(" "));
}

/**
 * The characters finished correctly at each step of a run, counted the way
 * its speed is (`netChars`). The list never falls: letters that were typed
 * and then turned out wrong or were taken back count only once they stand.
 */
export function progressOf(record: SessionRecord, durationMs: number): number[] {
  const tokens = record.words.map((w) => ({ text: w.target, sep: w.sep, indent: w.indent }));
  const start = record.startedAt ?? 0;
  const step = stepOf(durationMs);
  const points = pointsOf(durationMs);
  const progress = Array.from({ length: points }, (_, i) => {
    const at = replay(tokens, record.log, i === points - 1 ? Infinity : start + (i + 1) * step);
    return netChars(at.words, at.wordIndex);
  });
  for (let i = points - 2; i >= 0; i--) progress[i] = Math.min(progress[i], progress[i + 1]);
  return progress;
}

// ------------------------------------------------------------------ the link

/**
 * The fields of a link, short because the link is:
 * - `t` seconds, or `c` number of words, or `q` quote id: which test, exactly one of them;
 * - `l` word list, `p` punctuation and `m` numbers (1 when on), `s` seed: for `t` and `c`;
 * - `x` difficulty, when it is not normal;
 * - `k` the text's mark;
 * - `w` speed, `a` accuracy, `d` milliseconds taken (not for `t`, where the test says it);
 * - `g` progress, as the characters added in each step;
 * - `n` name, when there is one.
 */
type Fields = Partial<Record<"t" | "c" | "q" | "l" | "p" | "m" | "s" | "x" | "k" | "w" | "a" | "d" | "g" | "n", unknown>>;

function toLink(c: Challenge): Fields {
  const { mode, seconds, words, tier, punctuation, numbers } = c.config;
  const test: Fields =
    mode === "quote"
      ? { q: c.quoteId }
      : {
          ...(mode === "time" ? { t: seconds } : { c: words }),
          l: tier,
          ...(punctuation && { p: 1 }),
          ...(numbers && { m: 1 }),
          s: c.seed,
        };
  const name = cleanLabel(c.name, NAME_MAX);
  return {
    ...test,
    ...(c.difficulty !== "normal" && { x: c.difficulty }),
    k: c.text,
    w: c.wpm,
    a: c.accuracy,
    ...(mode !== "time" && { d: c.durationMs }),
    g: c.progress.map((chars, i) => chars - (c.progress[i - 1] ?? 0)),
    ...(name && { n: name }),
  };
}

const PLAIN: Omit<TestConfig, "mode"> = {
  seconds: 30,
  words: 25,
  quoteLength: "all",
  tier: "200",
  punctuation: false,
  numbers: false,
};

function isWhole(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function isPlain(value: unknown, form: RegExp): value is string {
  return typeof value === "string" && form.test(value);
}

/** A switch in a link: 1 for on, left out for off. */
function isSwitch(value: unknown): boolean {
  return value === undefined || value === 1;
}

/** The test a link names, or `null` when the site has no such test. */
function testOf(v: Fields): Pick<Challenge, "config" | "seed" | "quoteId"> | null {
  if ([v.t, v.c, v.q].filter((kind) => kind !== undefined).length !== 1) return null;
  if (v.q !== undefined) {
    if (!isPlain(v.q, /^[a-z0-9-]{1,60}$/)) return null;
    return { config: { ...PLAIN, mode: "quote" }, seed: "", quoteId: v.q };
  }
  const tier = TIERS.find((id) => id === v.l);
  if (!tier || !isSwitch(v.p) || !isSwitch(v.m) || !isPlain(v.s, /^[a-z0-9]{1,16}$/)) return null;
  const list = { ...PLAIN, tier, punctuation: v.p === 1, numbers: v.m === 1 };
  const seconds = TIME_OPTIONS.find((n) => n === v.t);
  const words = WORD_OPTIONS.find((n) => n === v.c);
  if (seconds !== undefined) return { config: { ...list, mode: "time", seconds }, seed: v.s, quoteId: null };
  if (words !== undefined) return { config: { ...list, mode: "words", words }, seed: v.s, quoteId: null };
  return null;
}

/** The progress a link holds, or `null` when it is not a list that rises, with a point for every step. */
function progressIn(steps: unknown, durationMs: number): number[] | null {
  if (!Array.isArray(steps) || steps.length !== pointsOf(durationMs)) return null;
  const progress: number[] = [];
  let chars = 0;
  for (const added of steps) {
    if (!isWhole(added, 0, (MAX_WPM * 5 * MAX_DURATION_MS) / 60_000)) return null;
    progress.push((chars += added));
  }
  return progress;
}

/** The challenge a link holds, every field checked against what the site can really do; `null` when one is wrong. */
function fromLink(value: unknown): Challenge | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Fields;
  const test = testOf(v);
  if (!test) return null;
  if (v.x !== undefined && v.x !== "expert" && v.x !== "master") return null;
  if (!isPlain(v.k, /^[a-z0-9]{1,4}\.[a-z0-9]{1,7}$/)) return null;
  if (!isWhole(v.w, 1, MAX_WPM) || !isWhole(v.a, 0, 100)) return null;
  if (v.n !== undefined && typeof v.n !== "string") return null;

  const durationMs = test.config.mode === "time" ? test.config.seconds * 1000 : v.d;
  if (!isWhole(durationMs, 1, MAX_DURATION_MS)) return null;
  const progress = progressIn(v.g, durationMs);
  if (!progress) return null;
  // The speed is the characters finished over the time taken, so the two have to agree.
  if (Math.abs(charsToWpm(progress[progress.length - 1], durationMs) - v.w) > 1) return null;

  return {
    ...test,
    difficulty: v.x ?? "normal",
    text: v.k,
    wpm: v.w,
    accuracy: v.a,
    durationMs,
    progress,
    name: cleanLabel(v.n, NAME_MAX),
  };
}

/** The code of a challenge: the part of its link after the "#". */
export function challengeCode(challenge: Challenge): string {
  return encodeLink(toLink(challenge));
}

/** The whole link, for the site at this address ("https://typid.example"). */
export function challengeLink(challenge: Challenge, origin: string): string {
  return `${origin}/challenge/#${challengeCode(challenge)}`;
}

export type ChallengeRead =
  | { ok: true; challenge: Challenge }
  /** empty: the address has no challenge. newer: made by a later version of the site. broken: cut short, changed or made up. */
  | { ok: false; reason: "empty" | "newer" | "broken" };

/** Reads a challenge from `location.hash`. */
export function readChallenge(hash: string): ChallengeRead {
  const read = decodeLink(hash);
  if (!read.ok) return { ok: false, reason: read.reason === "damaged" ? "broken" : read.reason };
  const challenge = fromLink(read.value);
  return challenge ? { ok: true, challenge } : { ok: false, reason: "broken" };
}

/**
 * The challenge a finished test makes, still without a name. `null` where
 * there is none: zen and the learner's own text (a friend has no such text), a
 * run its mistake rule ended, and a run in which nothing was typed right.
 */
export function challengeFrom(
  test: { config: TestConfig; seed: string; quoteId?: string; difficulty: Difficulty },
  run: { record: SessionRecord; stats: Stats; failed: boolean },
): Challenge | null {
  const { config, seed, quoteId, difficulty } = test;
  if (run.failed || config.mode === "zen" || config.mode === "custom") return null;
  const durationMs = config.mode === "time" ? config.seconds * 1000 : Math.round(run.stats.durationMs);
  const figures = resultFigures(run.stats, false);
  return fromLink(
    toLink({
      config,
      seed,
      quoteId: quoteId ?? null,
      difficulty,
      text: textMark(run.record.words, config.mode),
      wpm: figures.wpm,
      accuracy: figures.accuracy ?? 0,
      durationMs,
      progress: progressOf(run.record, durationMs),
      name: "",
    }),
  );
}
