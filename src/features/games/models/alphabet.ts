/**
 * Alphabet Sprint: type the alphabet as fast as you can. The clock starts on
 * the first key, a wrong key costs half a second, and the score is the time.
 * Pure model; the view only draws it.
 */
import type { Rng } from "@/engine/rng";
import { lowerLetters } from "./shared";

export type AlphabetVariant = "a-z" | "z-a" | "random" | "spaced";

export const ALPHABET_VARIANTS: readonly { id: AlphabetVariant; label: string; about: string }[] = [
  { id: "a-z", label: "A to Z", about: "The alphabet in order." },
  { id: "z-a", label: "Z to A", about: "The alphabet backwards." },
  { id: "random", label: "Random", about: "Every letter once, in a new order each time." },
  { id: "spaced", label: "With spaces", about: "A to Z with a space between the letters." },
];

/** What a wrong key adds to the time. */
export const PENALTY_MS = 500;

export type Medal = "gold" | "silver" | "bronze";

/** Times for the 26 letters, best first. Shorter and longer runs scale with their number of keys. */
export const MEDALS: readonly { medal: Medal; seconds: number }[] = [
  { medal: "gold", seconds: 4 },
  { medal: "silver", seconds: 6 },
  { medal: "bronze", seconds: 10 },
];

const FULL_ALPHABET = 26;

export interface AlphabetConfig {
  variant: AlphabetVariant;
  /** The lower-case letters the learner may be asked to type. */
  letters: readonly string[];
}

export type AlphabetEvent =
  | { type: "hit"; index: number }
  | { type: "wrong"; expected: string; typed: string }
  | { type: "over" };

export interface AlphabetState {
  status: "playing" | "over";
  variant: AlphabetVariant;
  /** The keys to type, in order. */
  keys: readonly string[];
  /** How many of them are done. */
  index: number;
  /** True once the first key was pressed: the clock is running. */
  started: boolean;
  /** Time on the clock, without penalties. */
  elapsedMs: number;
  mistakes: number;
  /** What happened in the latest call, for sounds and effects. */
  events: readonly AlphabetEvent[];
}

/** The keys of a run: the allowed letters in the variant's order. */
export function sequenceFor(variant: AlphabetVariant, letters: readonly string[], rng: Rng): string[] {
  const sorted = lowerLetters(letters).sort();
  switch (variant) {
    case "a-z":
      return sorted;
    case "z-a":
      return sorted.reverse();
    case "random":
      return rng.shuffle(sorted);
    case "spaced":
      return sorted.flatMap((letter, i) => (i === 0 ? [letter] : [" ", letter]));
  }
}

export function createAlphabet(config: AlphabetConfig, rng: Rng): AlphabetState {
  return {
    status: "playing",
    variant: config.variant,
    keys: sequenceFor(config.variant, config.letters, rng),
    index: 0,
    started: false,
    elapsedMs: 0,
    mistakes: 0,
    events: [],
  };
}

/** Moves the clock on, once it has started. */
export function stepAlphabet(state: AlphabetState, dtMs: number, _rng?: Rng): AlphabetState {
  const running = state.status === "playing" && state.started;
  if (!running) return state.events.length === 0 ? state : { ...state, events: [] };
  return { ...state, elapsedMs: state.elapsedMs + Math.max(0, dtMs), events: [] };
}

/** One key press. Capital letters count as their small ones, so Caps Lock does not spoil a run. */
export function keyAlphabet(state: AlphabetState, ch: string): AlphabetState {
  if (state.status === "over" || ch === "\n" || ch === "\r" || ch === "\t") {
    return state.events.length === 0 ? state : { ...state, events: [] };
  }
  const expected = state.keys[state.index];
  if (expected === undefined) return { ...state, status: "over", events: [{ type: "over" }] };

  if (ch.toLowerCase() !== expected) {
    return { ...state, started: true, mistakes: state.mistakes + 1, events: [{ type: "wrong", expected, typed: ch }] };
  }
  const index = state.index + 1;
  const events: AlphabetEvent[] = [{ type: "hit", index: state.index }];
  if (index < state.keys.length) return { ...state, started: true, index, events };
  events.push({ type: "over" });
  return { ...state, started: true, index, status: "over", events };
}

/** The time that counts: the clock plus half a second for every wrong key. */
export function timeMs(state: Pick<AlphabetState, "elapsedMs" | "mistakes">): number {
  return state.elapsedMs + state.mistakes * PENALTY_MS;
}

/**
 * The medal a time earns: gold at 4 seconds, silver at 6, bronze at 10 for the
 * 26 letters. A run with more or fewer keys gets the same time per key.
 */
export function medalFor(ms: number, keys: number = FULL_ALPHABET): Medal | null {
  if (keys <= 0) return null;
  for (const { medal, seconds } of MEDALS) {
    if (ms <= Math.round((seconds * 1000 * keys) / FULL_ALPHABET)) return medal;
  }
  return null;
}

/** The time a medal needs for a run of `keys` keys, in milliseconds. */
export function medalTimeMs(medal: Medal, keys: number = FULL_ALPHABET): number {
  const seconds = MEDALS.find((m) => m.medal === medal)?.seconds ?? 0;
  return Math.round((seconds * 1000 * keys) / FULL_ALPHABET);
}

/** How far along the best run was after `elapsedMs`, 0 to 1, at its steady pace. No best: 0. */
export function ghostProgress(elapsedMs: number, bestMs: number | null | undefined): number {
  if (!bestMs || bestMs <= 0) return 0;
  return Math.max(0, Math.min(1, elapsedMs / bestMs));
}
