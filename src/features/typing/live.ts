import { charsToWpm, round2 } from "@/engine/math";
import type { TypingSession } from "@/engine/session";
import { computeStats, netChars } from "@/engine/stats";

/** A few-times-a-second summary for live counters. */
export interface Live {
  elapsedMs: number;
  /** Time left in a timed session, otherwise null. */
  remainingMs: number | null;
  wpm: number;
  accuracy: number;
  wordsDone: number;
  /** Total words in a fixed text, otherwise null. */
  wordsTotal: number | null;
  /** 0 to 1 where the session has a known length, otherwise 0. */
  progress: number;
}

/**
 * Accuracy so far, by the engine's own rule. A record with no start time has its key presses
 * counted and nothing more, which is all a live counter needs.
 */
function accuracyOf(session: TypingSession): number {
  return computeStats({
    words: session.words,
    wordIndex: session.wordIndex,
    log: session.log,
    options: session.options,
    status: session.status,
    startedAt: null,
    endedAt: null,
  }).accuracy;
}

/**
 * The numbers for the live counters at time `t`. This runs several times a second while someone
 * types, so it reads the session as it stands. The full statistics work out every second and every
 * word of the run again, which takes longer and longer as a run goes on.
 */
export function liveOf(session: TypingSession, t: number): Live {
  const end = session.options.end;
  const elapsedMs = session.elapsed(t);
  const fixed = end.kind === "text" || end.kind === "words";
  const total = fixed ? session.words.length : null;
  let progress = 0;
  if (end.kind === "time") progress = Math.min(1, elapsedMs / (end.seconds * 1000));
  else if (total) progress = Math.min(1, session.wordIndex / total);
  return {
    elapsedMs,
    remainingMs: end.kind === "time" ? Math.max(0, end.seconds * 1000 - elapsedMs) : null,
    wpm: round2(charsToWpm(netChars(session.words, session.wordIndex), elapsedMs)),
    accuracy: accuracyOf(session),
    wordsDone: session.wordIndex,
    wordsTotal: total,
    progress,
  };
}
