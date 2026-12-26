/**
 * Fill the keyboard: every letter is offered once, in random order, and the
 * learner clicks where it lives before the time runs out. Pure: the caller
 * keeps the clock and says whether each click was right.
 */
import type { Rng } from "@/engine/rng";

/** How long the learner has to place all 26 letters. */
export const FILL_SECONDS = 80;

/** The letters `FILL_SECONDS` is for. */
const FILL_LETTERS = 26;

/**
 * How long a round over `count` letters lasts: the pace of 26 letters in 80
 * seconds (about 3 seconds a letter), in whole seconds, a started one given whole.
 */
export function fillSeconds(count: number): number {
  return Math.ceil((Math.max(0, count) * FILL_SECONDS) / FILL_LETTERS);
}

export interface Fill {
  /** The letters in the order they are offered. */
  order: readonly string[];
  /** Position of the letter on offer; `order.length` when all have been offered. */
  index: number;
  /** Letter -> whether it was placed on the right key, for the letters offered so far. */
  results: Readonly<Record<string, boolean>>;
}

export function startFill(letters: readonly string[], rng: Rng): Fill {
  return { order: rng.shuffle(letters), index: 0, results: {} };
}

/** The letter to place now, or `null` when every letter has been offered. */
export function fillCurrent(fill: Fill): string | null {
  return fill.order[fill.index] ?? null;
}

/** True when every letter has been offered. */
export function fillDone(fill: Fill): boolean {
  return fill.index >= fill.order.length;
}

/** Records where the current letter was put (right key or not) and offers the next one. */
export function fillAnswer(fill: Fill, correct: boolean): Fill {
  const letter = fillCurrent(fill);
  if (letter === null) return fill;
  return { ...fill, index: fill.index + 1, results: { ...fill.results, [letter]: correct } };
}

/** The letters placed right, placed wrong and never offered, each in the order they came up. */
export function fillSummary(fill: Fill): { placed: string[]; misplaced: string[]; unreached: string[] } {
  const offered = fill.order.slice(0, fill.index);
  return {
    placed: offered.filter((letter) => fill.results[letter]),
    misplaced: offered.filter((letter) => !fill.results[letter]),
    unreached: fill.order.slice(fill.index),
  };
}

/** Time left as "m:ss", counting a started second as a whole one. */
export function fillClock(msLeft: number): string {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
