/**
 * Turns a test configuration into a typing session. Pure: the same spec and
 * seed always give the same text, which is what makes "Repeat" possible.
 */
import { fixedSource, normalizeTypeable, tokenize, wordStream } from "@/engine/generate";
import { createRng, type Rng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import type { BackspaceRule, OnError, SessionOptions, Token } from "@/engine/types";
import type { QuoteLength, TestConfig } from "@/store/settings";
import { failRuleFor, type Difficulty } from "./config";

/** One passage from `src/content/quotes.json`. */
export interface Quote {
  id: string;
  text: string;
  source: string;
  author: string;
  length: "short" | "medium" | "long" | "epic";
}

/** Text the learner pasted or loaded. */
export interface CustomText {
  text: string;
  /** Type Enter at the end of each line instead of a space. */
  keepNewlines: boolean;
  /** True when the text was built from slow and missed words. */
  practice?: boolean;
}

/** The learner's typing rules, from settings. */
export interface Rules {
  onError: OnError;
  backspace: BackspaceRule;
  difficulty: Difficulty;
}

export interface RunSpec {
  config: TestConfig;
  /** Decides the random words. The same seed replays the same text. */
  seed: string;
  rules: Rules;
  /** The word list for time and words modes; `null` while it is loading. */
  pool: readonly string[] | null;
  /** The quote to type in quote mode (see `pickQuote`). */
  quote: Quote | null;
  /** The text to type in custom mode. */
  custom: CustomText | null;
}

/**
 * Custom texts longer than this are fed to the session in batches, so a pasted
 * chapter does not put thousands of words on the page at once.
 */
export const LONG_TEXT_WORDS = 300;

/** How a session for this configuration ends, fails and treats mistakes. */
export function sessionOptions(config: TestConfig, rules: Rules): Partial<SessionOptions> {
  const end: SessionOptions["end"] =
    config.mode === "time"
      ? { kind: "time", seconds: config.seconds }
      : config.mode === "words"
        ? { kind: "words", count: config.words }
        : { kind: "text" };
  return { end, onError: rules.onError, backspace: rules.backspace, fail: failRuleFor(rules.difficulty) };
}

/** A random quote of the chosen length, or `null` when there is none. */
export function pickQuote(quotes: readonly Quote[], length: QuoteLength, rng: Rng): Quote | null {
  const fitting = length === "all" ? quotes : quotes.filter((q) => q.length === length);
  return fitting.length === 0 ? null : rng.pick(fitting);
}

/** Pasted text as tokens: cleaned to typeable characters, lines joined unless kept. */
export function customTokens(text: string, keepNewlines = false): Token[] {
  return tokenize(normalizeTypeable(text), { keepNewlines });
}

/** The words of a run that has a fixed text, or `null` for an endless or empty one. */
function fixedTokens(spec: RunSpec): Token[] | null {
  if (spec.config.mode === "quote") return spec.quote ? tokenize(spec.quote.text) : [];
  if (spec.config.mode === "custom") return spec.custom ? customTokens(spec.custom.text, spec.custom.keepNewlines) : [];
  return null;
}

/**
 * How many words the run has: the chosen count in words mode, the length of
 * the text for a quote or custom text (zero while there is none), and `null`
 * for timed and zen runs, which have no fixed length.
 */
export function runLength(spec: RunSpec): number | null {
  if (spec.config.mode === "words") return spec.config.words;
  return fixedTokens(spec)?.length ?? null;
}

/**
 * The session for a spec. When there is nothing to type yet (the word list or
 * quote is still loading, no custom text was chosen, or the mode is zen, which
 * has no target text) the session has no words.
 */
export function buildSession(spec: RunSpec): TypingSession {
  const { config } = spec;
  const options = sessionOptions(config, spec.rules);

  if (config.mode === "zen") return new TypingSession([], options);

  const tokens = fixedTokens(spec);
  if (tokens) {
    return new TypingSession(tokens.length > LONG_TEXT_WORDS ? fixedSource(tokens) : tokens, options);
  }

  if (!spec.pool || spec.pool.length === 0) return new TypingSession([], options);
  const stream = wordStream(spec.pool, createRng(spec.seed), {
    punctuation: config.punctuation,
    numbers: config.numbers,
  });
  return new TypingSession(stream, options);
}
