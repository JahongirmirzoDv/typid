/**
 * "Your own words": which task comes next, and what the timing of a piece of
 * writing says. Pure. It never sees the text, only how long it was after each
 * change; the speed is worked out as in free writing (`features/test/zen.ts`).
 */
import { WRITING_TASKS } from "@/content/writing-tasks";
import { createRng } from "@/engine/rng";
import type { ZenSample } from "@/features/test/zen";

/** The task at place `at` in a random order, which the seed decides. Every task comes once before one comes back. */
export function taskFor(seed: string, at: number): string {
  const order = createRng(`tasks:${seed}`).shuffle(WRITING_TASKS);
  return order[at % order.length];
}

/** The longest time between two changes of the text, in ms. */
export function longestStop(samples: readonly ZenSample[]): number {
  let longest = 0;
  for (let i = 1; i < samples.length; i++) longest = Math.max(longest, samples[i].t - samples[i - 1].t);
  return longest;
}

/** A stop as the result shows it: "6 s", "1 min 35 s". */
export function stopLabel(ms: number): string {
  if (ms < 1000) return "under 1 s";
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

export interface WritingFacts {
  wpm: number;
  /** The learner's usual speed when they copy a text, or null when there is none yet. */
  usualWpm: number | null;
  /** Characters typed, the ones taken back too, and characters left at the end. */
  typed: number;
  left: number;
  /** Presses of Backspace. */
  backspaces: number;
  longestStopMs: number;
}

/** Fewer characters than this are about one short sentence: too little to say anything about. */
const SHORT = 60;
/** A stop this long is a stop to think, not to look for a key. */
const LONG_STOP_MS = 8000;
/** This many presses of Backspace for each character typed count as often. */
const OFTEN = 0.08;
/** Writing under this share of the copying speed is much slower than copying. */
const MUCH_SLOWER = 0.7;

/** The one thing to try next: the first of these that fits. */
export function whatNext(facts: WritingFacts): string {
  const { wpm, usualWpm, typed, left, backspaces, longestStopMs } = facts;
  if (left < SHORT) return "That was short. Write two or three sentences next time, and the numbers will tell you more.";
  if (longestStopMs >= LONG_STOP_MS) {
    const seconds = Math.round(longestStopMs / 1000);
    const long = seconds > 60 ? "more than a minute" : `${seconds} seconds`;
    return `Your longest stop was ${long}. Next time, say the whole sentence in your head before you type it.`;
  }
  if (backspaces >= typed * OFTEN) return "You went back often. Next time, finish the sentence first and fix the slips after it.";
  if (usualWpm !== null && wpm < usualWpm * MUCH_SLOWER) {
    return "It is normal to write more slowly than you copy. Do another task, and keep to the right fingers.";
  }
  if (usualWpm !== null && wpm >= usualWpm) return "You wrote as fast as you copy. Try four or five sentences next time.";
  return "That went well. Do another task, and try to keep your eyes on the screen while you think.";
}
