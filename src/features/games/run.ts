import { DEFAULT_OPTIONS, type SessionRecord, type Stats } from "@/engine/types";

/** What a round of an arcade game amounts to, in keys and time. */
export interface GameTally {
  /** Time played, in milliseconds. */
  durationMs: number;
  /** Keys that did something: a letter hit, a balloon popped, a step climbed. */
  correct: number;
  /** Keys that were wrong. */
  wrong: number;
}

/**
 * A round of an arcade game written as a finished run, so `completeRun` can
 * save it and count it towards the day's practice, XP and the streak. It is
 * not a speed test: WPM is 0, the accuracy is the share of right keys, and
 * there is no keystroke log for the per-key statistics to learn from.
 */
export function gameRun(tally: GameTally): { record: SessionRecord; stats: Stats; failed: boolean } {
  const durationMs = Math.max(0, Math.round(tally.durationMs));
  const correct = Math.max(0, Math.round(tally.correct));
  const wrong = Math.max(0, Math.round(tally.wrong));
  const keys = correct + wrong;
  const stats: Stats = {
    wpm: 0,
    raw: 0,
    accuracy: keys > 0 ? (correct * 100) / keys : 0,
    consistency: null,
    durationMs,
    chars: { correct, incorrect: wrong, extra: 0, missed: 0 },
    keystrokes: { correct, incorrect: wrong },
    perSecond: [],
    words: [],
  };
  const record: SessionRecord = {
    words: [],
    wordIndex: 0,
    log: [],
    options: DEFAULT_OPTIONS,
    status: "finished",
    startedAt: 0,
    endedAt: durationMs,
  };
  return { record, stats, failed: false };
}
