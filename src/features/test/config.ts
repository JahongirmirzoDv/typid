/**
 * The typing test's choices and the words that describe them. Everything here
 * is pure: it turns a test configuration into ids and labels, never into DOM.
 */
import { TIER_LABELS } from "@/content/words";
import type { FailRule, LogEvent, SessionRecord } from "@/engine/types";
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
 * The id a result is stored under, and personal bests are kept for:
 * "time-30", "words-25", "quote-medium", "zen", "custom".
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
}

/** The details saved with a result. Word tier and toggles are kept only where they applied. */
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
  if (extra.practice) info.practice = true;
  return info;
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
  if (usesWordList(config.mode)) {
    parts.push(TIER_LABELS[config.tier].toLowerCase());
    if (config.punctuation) parts.push("punctuation");
    if (config.numbers) parts.push("numbers");
  }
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
