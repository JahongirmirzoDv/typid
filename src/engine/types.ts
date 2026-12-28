/**
 * Contracts for the typing engine.
 *
 * The engine is pure TypeScript: no React, no DOM, no timers. Callers pass in
 * timestamps (from `performance.now()`), and every statistic is derived from
 * the append-only event log by pure functions in `stats.ts` / `keystats.ts`.
 */

/** What must be typed after a word: a space, Enter, or nothing (final word). */
export type Separator = " " | "\n" | "";

export interface Token {
  /** The characters of the word. Never contains whitespace. */
  text: string;
  /** What is typed after it. */
  sep: Separator;
  /** Display-only indentation, in spaces, when the word starts a line. It is not typed. */
  indent?: number;
}

/** A stream of words, for tests that have no fixed length (timed, zen). */
export interface WordSource {
  /** Returns up to `count` more tokens; an empty array means the source is exhausted. */
  next(count: number): Token[];
}

/**
 * What happens when the wrong key is pressed.
 * - `continue`: the wrong letter is shown and typing goes on (Monkeytype style).
 * - `stopLetter`: the caret stays until the right key is pressed (classic tutor).
 * - `stopWord`: wrong letters are shown, but the word cannot be left until it is correct.
 */
export type OnError = "continue" | "stopLetter" | "stopWord";

/**
 * - `free`: backspace works, and can re-enter the previous word if it was wrong.
 * - `currentWord`: backspace works only inside the current word.
 * - `off`: backspace does nothing. With `stopWord` a session runs as `currentWord`
 *   instead, because a word that must be right has to be fixable.
 */
export type BackspaceRule = "free" | "currentWord" | "off";

export type EndRule =
  | { kind: "time"; seconds: number }
  | { kind: "words"; count: number }
  | { kind: "text" }
  | { kind: "never" };

/**
 * - `none`: mistakes never end the session.
 * - `wordError`: submitting a wrong word ends it as failed.
 * - `anyError`: any wrong keystroke ends it as failed.
 */
export type FailRule = "none" | "wordError" | "anyError";

export interface SessionOptions {
  onError: OnError;
  backspace: BackspaceRule;
  end: EndRule;
  fail: FailRule;
  /** How many characters may be typed past the end of a word. */
  maxExtra: number;
}

export const DEFAULT_OPTIONS: SessionOptions = {
  onError: "continue",
  backspace: "free",
  end: { kind: "text" },
  fail: "none",
  maxExtra: 10,
};

/** Physical-key details the UI may attach to a keystroke. */
export interface KeyMeta {
  /** `KeyboardEvent.code`, e.g. "KeyE". */
  code?: string;
  /** Which Shift key was held, if any. */
  shift?: "left" | "right";
}

export type LogEvent =
  /** A character was added to the current word (right, wrong, or extra past its end). */
  | {
      type: "char";
      t: number;
      word: number;
      pos: number;
      typed: string;
      /** `null` when typed past the end of the word. */
      expected: string | null;
      correct: boolean;
      /** True when this is the first attempt at this position. */
      first: boolean;
      /** The whole word, so that `align.ts` can line up what was typed with it. Logs from before it was kept have none. */
      target?: string;
      meta?: KeyMeta;
    }
  /** A separator (space or Enter) submitted the current word. */
  | {
      type: "sep";
      t: number;
      word: number;
      typed: " " | "\n";
      /** True when the submitted word was fully correct. */
      correct: boolean;
      /** Characters of the word left untyped. */
      missed: number;
      first: boolean;
      meta?: KeyMeta;
    }
  /** A wrong key was rejected: nothing was added, the caret did not move. */
  | {
      type: "blocked";
      t: number;
      word: number;
      pos: number;
      typed: string;
      expected: string;
      first: boolean;
      /** The whole word, as for `char`. */
      target?: string;
      meta?: KeyMeta;
    }
  /** Characters were deleted from the current word; it now has `pos` characters. */
  | { type: "delete"; t: number; word: number; pos: number; count: number }
  /** Backspace re-entered an already submitted word, which is now current again. */
  | { type: "back"; t: number; word: number }
  /** The final word was completed correctly, which ends the session with no separator. */
  | { type: "complete"; t: number; word: number };

export type SessionStatus = "idle" | "running" | "finished" | "failed";

export interface WordState {
  target: string;
  typed: string;
  sep: Separator;
  indent: number;
  /** True once the word has been submitted (or auto-completed as the final word). */
  committed: boolean;
  /** True when a separator was actually typed after it. */
  sepTyped: boolean;
}

/** What changed after an input, so the renderer can update only what it must. */
export interface Update {
  /** False when the input was ignored entirely (nothing logged). */
  accepted: boolean;
  /** Indices of words whose letters must be redrawn. */
  dirty: number[];
  /** How many new words were appended to the end of the list. */
  appended: number;
  /** True when a wrong key was rejected (stop-on-error). */
  blocked: boolean;
  /** Set when this input ended the session. */
  ended: null | "finished" | "failed";
}

/** A plain, serialisable snapshot of a session; the input to every stats function. */
export interface SessionRecord {
  words: WordState[];
  wordIndex: number;
  log: LogEvent[];
  options: SessionOptions;
  status: SessionStatus;
  startedAt: number | null;
  /** When the session ended, or the moment the snapshot was taken while running. */
  endedAt: number | null;
}

export interface CharCounts {
  /** Correct characters, including correctly submitted separators. */
  correct: number;
  incorrect: number;
  /** Typed past the end of a word. */
  extra: number;
  /** Left untyped in a submitted word. */
  missed: number;
}

export interface SecondSample {
  /** Speed during this second alone, in WPM. */
  burst: number;
  /** Net WPM from the start up to the end of this second. */
  wpm: number;
  /** Mistakes made during this second, each slip counted once (see `Stats.slips`). */
  errors: number;
}

export interface WordResult {
  index: number;
  target: string;
  typed: string;
  correct: boolean;
  /** Time from the first keystroke of the word to its submission; `null` if unknown. */
  ms: number | null;
  /** Speed of this word alone, in WPM: the characters typed after its first, over `ms`. `null` if unknown. */
  wpm: number | null;
}

export interface Stats {
  /** Net speed: characters of fully correct words (and their separators) / 5 / minutes. */
  wpm: number;
  /** Raw speed: every typed character / 5 / minutes. */
  raw: number;
  /** Correct keystrokes / all keystrokes, 0–100. A corrected typo still counts as wrong. */
  accuracy: number;
  /** 0–100, or `null` for sessions under 10 seconds where it would be noise. */
  consistency: number | null;
  durationMs: number;
  chars: CharCounts;
  /** Key presses judged place by place, as `accuracy` counts them: one slip can make many of them wrong. */
  keystrokes: { correct: number; incorrect: number };
  /**
   * Mistakes, each slip of the fingers counted once: a wrong letter, one left out, one too many, or
   * two in the wrong order (see `align.ts`). Left out of numbers that do not come from typing a text
   * (games, recall rounds, free writing) and of those worked out before slips were counted.
   */
  slips?: number;
  /** Key presses that were right by the same rule. There whenever `slips` is. */
  rightPresses?: number;
  perSecond: SecondSample[];
  words: WordResult[];
}

/** One timed observation of a key, for per-key learning stats. */
export interface KeySample {
  /** The character that was expected (" " for space, "\n" for Enter). */
  key: string;
  /** Milliseconds since the previous keystroke; `null` when it cannot be trusted or says nothing about the key. */
  ms: number | null;
  /** Whether the first attempt at this position was right. */
  correct: boolean;
  /** What was typed instead, when wrong. Left out when nothing was: the key was simply missed. */
  typed?: string;
  meta?: KeyMeta;
}

/** One timed observation of a two-letter transition inside a word. */
export interface PairSample {
  pair: string;
  ms: number;
}
