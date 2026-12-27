/**
 * The typing test's choices and the words that describe them. Everything here
 * is pure: it turns a test configuration into ids and labels, never into DOM.
 */
import { TIER_LABELS } from "@/content/words";
import type { FailRule, LogEvent, SessionRecord } from "@/engine/types";
import type { ResultRow } from "@/store/db";
import type { QuoteLength, Settings, TestConfig, TestMode, WordTierId } from "@/store/settings";

export type Difficulty = Settings["difficulty"];

export const TIME_OPTIONS: readonly number[] = [15, 30, 60, 120];
export const WORD_OPTIONS: readonly number[] = [10, 25, 50, 100];
export const QUOTE_LENGTHS: readonly QuoteLength[] = ["all", "short", "medium", "long", "epic"];
export const MODES: readonly TestMode[] = ["time", "words", "quote", "zen", "custom"];
export const TIERS: readonly WordTierId[] = ["200", "1k", "5k", "10k"];

/** Short names for the word tiers, as shown on the mode bar. */
export const TIER_SHORT: Readonly<Record<WordTierId, string>> = { "200": "200", "1k": "1k", "5k": "5k", "10k": "10k" };

/** True for the modes that draw random words from a word list. */
export function usesWordList(mode: TestMode): boolean {
  return mode === "time" || mode === "words";
}

/**
 * The id a result is stored under: "time-30", "words-25", "quote-medium",
 * "zen", "custom". It names the test and its length; the settings the test
 * was taken with are saved beside it (`runInfo`), and a personal best is kept
 * for each test with each set of settings (`comparable`).
 */
export function modeId(config: TestConfig): string {
  switch (config.mode) {
    case "time":
      return `time-${config.seconds}`;
    case "words":
      return `words-${config.words}`;
    case "quote":
      return `quote-${config.quoteLength}`;
    case "zen":
      return "zen";
    case "custom":
      return "custom";
  }
}

/** Normal never fails; expert fails on a wrong submitted word; master on any wrong key. */
export function failRuleFor(difficulty: Difficulty): FailRule {
  if (difficulty === "expert") return "wordError";
  if (difficulty === "master") return "anyError";
  return "none";
}

export interface RunExtra {
  quoteId?: string;
  /** The length of the quote that came up, when the choice was "all". */
  quoteLength?: QuoteLength;
  /** True for a run built from slow and missed words. */
  practice?: boolean;
  /** True for a run typed against a friend's challenge. It is a test like any other, and compared as one. */
  challenge?: boolean;
}

/**
 * A short fingerprint of a text: its length and its FNV-1a hash, in base 36.
 * It lets two results say "this was the same text" without the text itself
 * being kept in the history.
 */
export function textKey(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length.toString(36)}.${(hash >>> 0).toString(36)}`;
}

/**
 * The details saved with a result. Word tier and toggles are kept only where
 * they applied. These are the settings `comparable` reads back, so that a
 * personal best is only set against tests taken the same way. For the
 * learner's own text one more detail is added when the run is recorded: which
 * text it was (`ownTextKey`).
 */
export function runInfo(
  config: TestConfig,
  difficulty: Difficulty,
  extra: RunExtra = {},
): Record<string, string | number | boolean> {
  const info: Record<string, string | number | boolean> = {};
  if (usesWordList(config.mode)) {
    info.tier = config.tier;
    info.punctuation = config.punctuation;
    info.numbers = config.numbers;
  }
  info.difficulty = difficulty;
  if (extra.quoteId) info.quoteId = extra.quoteId;
  if (config.mode === "quote") {
    // "All" is a way to pick a quote, not a length: the quote that came up has one.
    const length = extra.quoteLength && extra.quoteLength !== "all" ? extra.quoteLength : config.quoteLength;
    if (length !== "all") info.quoteLength = length;
  }
  if (extra.practice) info.practice = true;
  if (extra.challenge) info.challenge = true;
  return info;
}

/** What a comparison reads from a saved result, or from a run about to be saved. */
export type Comparable = Pick<ResultRow, "kind" | "mode" | "info">;

/**
 * Which text a run was, for the one kind of run whose best depends on the text
 * itself: the learner's own text. It is saved with the result as `text`.
 * `words` are the words of the run, in order (a session record's `words`).
 *
 * `undefined` for every other run, and for a run of slow and missed words,
 * which is a new text every time: there is no "same text" to find again.
 */
export function ownTextKey(run: Comparable, words: readonly { target: string }[]): string | undefined {
  if (run.kind !== "test" || run.mode !== "custom" || run.info?.practice === true || words.length === 0) return undefined;
  return textKey(words.map((w) => w.target).join(" "));
}

/** The settings a saved test was taken with. */
export interface TestSettings {
  /** The test and its length: "time-30", "words-25", "zen", "custom", and "quote" for a quote of any length. */
  test: string;
  /** The word list the words came from. */
  tier: string;
  punctuation: boolean;
  numbers: boolean;
  difficulty: Difficulty;
  /**
   * Quotes only: the length of the quote that was typed. "all" for an older
   * result of "all", which did not keep the length of the quote that came up.
   */
  quoteLength: QuoteLength | null;
  /** The learner's own text only: which text it was (`ownTextKey`), or `null` when the result does not say. */
  text: string | null;
}

/**
 * What a result counts as having when it was saved before a setting was kept:
 * that setting's default (`DEFAULT_SETTINGS`; the test beside this file checks
 * the two agree). The placement test, which stores only its word list, was
 * taken this way too.
 */
const UNSAVED: Pick<TestSettings, "tier" | "punctuation" | "numbers" | "difficulty"> = {
  tier: "200",
  punctuation: false,
  numbers: false,
  difficulty: "normal",
};

const DIFFICULTIES: readonly string[] = ["normal", "expert", "master"];

function isQuoteMode(mode: string): boolean {
  return mode === "quote" || mode.startsWith("quote-");
}

/** True for a test whose words come from a word list: a timed one, a number of words, and the placement test. */
function drawsFromList(mode: string): boolean {
  return /^(?:time|words|placement)-/.test(mode);
}

function asQuoteLength(value: unknown): QuoteLength | null {
  return QUOTE_LENGTHS.find((length) => length === value && length !== "all") ?? null;
}

/**
 * The settings a saved test was taken with, read back from what `runInfo`
 * stored. A setting the result does not have, or has in a form that is not a
 * setting, counts as the default. So does a word list on a test that has
 * none, such as a quote.
 */
export function settingsOf(result: Comparable): TestSettings {
  const info = result.info ?? {};
  const quote = isQuoteMode(result.mode);
  const list = drawsFromList(result.mode) ? info : {};
  return {
    test: quote ? "quote" : result.mode,
    tier: typeof list.tier === "string" ? list.tier : UNSAVED.tier,
    punctuation: typeof list.punctuation === "boolean" ? list.punctuation : UNSAVED.punctuation,
    numbers: typeof list.numbers === "boolean" ? list.numbers : UNSAVED.numbers,
    difficulty: DIFFICULTIES.includes(info.difficulty as string) ? (info.difficulty as Difficulty) : UNSAVED.difficulty,
    quoteLength: quote ? (asQuoteLength(info.quoteLength) ?? asQuoteLength(result.mode.slice("quote-".length)) ?? "all") : null,
    text: result.mode === "custom" && typeof info.text === "string" && info.text !== "" ? info.text : null,
  };
}

/**
 * What a practice run saves about the options it was taken with (the builders
 * in `features/practice`, and the trainer's `target`). Not here: what only
 * says which text came up, such as `quoteId`, `day` and the trainer's `focus`.
 */
const PRACTICE_OPTIONS = ["words", "seconds", "tier", "pace", "keys", "finger", "row", "set", "hand", "text", "kind", "language", "target"] as const;

/**
 * True when two results can be compared: the one rule for what a personal
 * best is set against. The result screen's "Personal best" (`completeRun`)
 * and the Personal bests table on the stats page both ask here.
 *
 * Two tests are comparable when they are the same test (the same seconds or
 * the same number of words) taken with the same word list, punctuation,
 * numbers and difficulty. The keyboard layout and the other details saved with
 * a result are not settings of the test and are not looked at.
 *
 * - Quotes go by the length of the quote that was typed (short, medium, long,
 *   epic), whether that length was asked for or came up under "all". Not by
 *   the quote itself: a quote rarely comes up twice, so every run would be a
 *   best.
 * - The learner's own text is compared only with the same text typed before.
 *   Any speed can be had on a text made for it, so one text says nothing about
 *   another. A result that does not say which text it was is compared with
 *   nothing, not even with itself.
 * - A practice mode is compared only with the same options: 25 words with 25
 *   words, Python with Python.
 * - The other runs that are not tests (lessons, recall, games) are compared by
 *   what was run.
 */
export function comparable(a: Comparable, b: Comparable): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "practice") return a.mode === b.mode && PRACTICE_OPTIONS.every((option) => a.info?.[option] === b.info?.[option]);
  if (a.kind !== "test") return a.mode === b.mode;
  const x = settingsOf(a);
  const y = settingsOf(b);
  if (x.test === "custom" && x.text === null) return false;
  return (
    x.test === y.test &&
    x.tier === y.tier &&
    x.punctuation === y.punctuation &&
    x.numbers === y.numbers &&
    x.difficulty === y.difficulty &&
    x.quoteLength === y.quoteLength &&
    x.text === y.text
  );
}

/**
 * The stored mode ids that results comparable with one of `mode` are saved
 * under: every quote id for a quote (a short quote is saved under "quote-short"
 * or "quote-all", whichever was asked for), and the mode itself for the rest.
 */
export function comparableModes(mode: string): string[] {
  return isQuoteMode(mode) ? ["quote", ...QUOTE_LENGTHS.map((length) => `quote-${length}`)] : [mode];
}

/** A word list and what was switched on, as the result screen and the stats page write them. */
function wordListParts(tier: string, punctuation: boolean, numbers: boolean): string[] {
  const parts = [(TIER_LABELS[tier as WordTierId] ?? tier).toLowerCase()];
  if (punctuation) parts.push("punctuation");
  if (numbers) parts.push("numbers");
  return parts;
}

/**
 * The settings a saved test was taken with, in a few words: "top 200 ·
 * punctuation" for a word test, "short" for a quote. The test's own name
 * ("time 30") is not part of it. Empty for a test that has no settings.
 */
export function settingsLabel(result: Comparable): string {
  const s = settingsOf(result);
  const parts: string[] = [];
  if (s.quoteLength !== null) parts.push(s.quoteLength === "all" ? "any length" : s.quoteLength);
  else if (usesWordList(s.test.split("-")[0] as TestMode)) parts.push(...wordListParts(s.tier, s.punctuation, s.numbers));
  if (s.difficulty !== "normal") parts.push(s.difficulty);
  return parts.join(" · ");
}

/** The test in a few words, for the result screen: "time 30 · top 200 · punctuation". */
export function testTypeLabel(config: TestConfig, difficulty: Difficulty, extra: RunExtra = {}): string {
  const parts: string[] = [];
  switch (config.mode) {
    case "time":
      parts.push(`time ${config.seconds}`);
      break;
    case "words":
      parts.push(`words ${config.words}`);
      break;
    case "quote": {
      parts.push("quote");
      const length = config.quoteLength === "all" ? extra.quoteLength : config.quoteLength;
      if (length && length !== "all") parts.push(length);
      break;
    }
    case "zen":
      parts.push("zen");
      break;
    case "custom":
      parts.push("custom");
      if (extra.practice) parts.push("slow and missed words");
      break;
  }
  if (usesWordList(config.mode)) parts.push(...wordListParts(config.tier, config.punctuation, config.numbers));
  if (difficulty !== "normal") parts.push(difficulty);
  return parts.join(" · ");
}

/** A key as it reads in a sentence: `"x"`, Space, Enter. */
function keyInWords(ch: string): string {
  if (ch === " ") return "Space";
  if (ch === "\n") return "Enter";
  return `"${ch}"`;
}

function lastMistake(log: readonly LogEvent[]): LogEvent | undefined {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.type === "blocked" || ((e.type === "char" || e.type === "sep") && !e.correct)) return e;
  }
  return undefined;
}

/**
 * Why a failed run ended: the rule that ended it, and the mistake itself.
 * `null` for a run that did not fail.
 *
 * The rule is told without naming a difficulty: practice modes such as Zero
 * mistakes end a run the same way for a learner who never chose Master or Expert.
 */
export function failReason(record: SessionRecord): { rule: string; detail: string } | null {
  if (record.status !== "failed") return null;
  const rule =
    record.options.fail === "anyError"
      ? "This run ends at the first wrong key."
      : "This run ends when a word is sent with a mistake in it.";

  const e = lastMistake(record.log);
  let detail = "";
  if (e?.type === "blocked") {
    detail = `You pressed ${keyInWords(e.typed)} where ${keyInWords(e.expected)} was needed.`;
  } else if (e?.type === "char") {
    const word = record.words[e.word]?.target ?? "";
    detail =
      e.expected === null
        ? `You pressed ${keyInWords(e.typed)} after the end of "${word}".`
        : `You pressed ${keyInWords(e.typed)} where ${keyInWords(e.expected)} was needed.`;
  } else if (e?.type === "sep") {
    const w = record.words[e.word];
    if (w) detail = `You typed "${w.typed}" for "${w.target}".`;
  }
  return { rule, detail };
}

/** A run's length for people: "4.2s", "30s", "1:15". */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 10) return `${Math.round(seconds * 10) / 10}s`;
  const whole = Math.round(seconds);
  if (whole < 60) return `${whole}s`;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
