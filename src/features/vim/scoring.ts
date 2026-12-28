/**
 * The sums at the end of a Vim unit or a round of practice: stars, and the run
 * that is saved for it (docs/VIM.md, "Stored"). Pure.
 */
import { VIM_STARS } from "@/content/vim/types";
import { DEFAULT_OPTIONS, type SessionRecord, type Stats } from "@/engine/types";
import { STEP_MAX_MS } from "@/features/learn/scoring";
import type { SavedRun, Stars } from "@/features/learn/scoring";

/** The most one task or question adds to the time of a run: a page left open is not practice. */
export const TASK_MAX_MS = 60_000;

/** One thing done in a unit or a round. Each note of a job is a task of its own. */
export interface VimDone {
  /** "step": something that is read, watched or repeated, with nothing to get right. Only its time counts. */
  kind: "task" | "question" | "step";
  /** The goal was reached, or the question answered. False when it was skipped. */
  finished: boolean;
  /** Right the way it counts there: a first try, a task within the limit of a check, the right answer. */
  right: boolean;
  /** Time spent on it. */
  ms: number;
}

export interface VimTally {
  /** Tasks and questions. */
  total: number;
  finished: number;
  right: number;
}

export function tally(done: readonly VimDone[]): VimTally {
  const asked = done.filter((d) => d.kind !== "step");
  return { total: asked.length, finished: asked.filter((d) => d.finished).length, right: asked.filter((d) => d.right).length };
}

/** Percent right, 0 to 100. All of it where nothing was asked. */
export function percentRight(right: number, total: number): number {
  return total > 0 ? (right * 100) / total : 100;
}

/** Stars for a check. None means it is not passed. */
export function vimStars(right: number, total: number): Stars {
  const percent = percentRight(right, total);
  if (percent >= VIM_STARS.three) return 3;
  if (percent >= VIM_STARS.two) return 2;
  return percent >= VIM_STARS.one ? 1 : 0;
}

/**
 * A unit or a round, written as a finished run so `completeRun` can count it
 * towards the day, the points and the streak. It is no typing test: there is no
 * speed and no key to learn from, and the accuracy is the share that was finished.
 */
export function vimRun(done: readonly VimDone[]): SavedRun {
  let durationMs = 0;
  for (const { kind, ms } of done) {
    if (Number.isFinite(ms)) durationMs += Math.min(kind === "step" ? STEP_MAX_MS : TASK_MAX_MS, Math.max(0, Math.round(ms)));
  }
  const { finished, total } = tally(done);
  const stats: Stats = {
    wpm: 0,
    raw: 0,
    accuracy: percentRight(finished, total),
    consistency: null,
    durationMs,
    chars: { correct: 0, incorrect: 0, extra: 0, missed: 0 },
    keystrokes: { correct: 0, incorrect: 0 },
    perSecond: [],
    words: [],
  };
  const record: SessionRecord = { words: [], wordIndex: 0, log: [], options: DEFAULT_OPTIONS, status: "finished", startedAt: 0, endedAt: durationMs };
  return { record, stats, failed: false };
}
