/**
 * Zen mode has no target text, so the typing engine has nothing to compare
 * against. These functions score free typing from a simple timeline: how long
 * the text was after each change.
 */
import { charsToWpm, consistencyFromVariation, mean, round2, stdDev } from "@/engine/math";
import { DEFAULT_OPTIONS, type SecondSample, type SessionRecord, type Stats } from "@/engine/types";

/** The length of the text after one change, and when the change happened. */
export interface ZenSample {
  t: number;
  length: number;
}

/** Same rule as `engine/stats.ts`: under ten seconds there are too few seconds to compare. */
const MIN_CONSISTENCY_MS = 10_000;

/** Characters and speed so far, for the live line. */
export function zenLive(samples: readonly ZenSample[], now: number): { chars: number; wpm: number } {
  if (samples.length === 0) return { chars: 0, wpm: 0 };
  const chars = samples[samples.length - 1].length;
  return { chars, wpm: round2(charsToWpm(chars, now - samples[0].t)) };
}

/**
 * A finished zen run as a result the rest of the site understands. The clock
 * runs from the first change to the last. Net speed counts the characters left
 * in the text; raw speed counts every character typed, deleted ones too.
 */
export function zenRun(samples: readonly ZenSample[]): { record: SessionRecord; stats: Stats; failed: false } {
  const start = samples[0]?.t ?? null;
  const end = samples[samples.length - 1]?.t ?? null;
  const durationMs = start === null || end === null ? 0 : Math.max(0, end - start);
  const finalLength = samples[samples.length - 1]?.length ?? 0;

  const n = Math.max(1, Math.round(durationMs / 1000));
  const typed = new Array<number>(n).fill(0);
  const lengthAt = new Array<number>(n).fill(0);
  let typedTotal = 0;
  let previous = 0;
  let bucket = 0;
  for (const s of samples) {
    const b = Math.min(n - 1, Math.max(0, Math.floor((s.t - (start ?? 0)) / 1000)));
    // Close every second that ended before this change.
    for (; bucket < b; bucket++) lengthAt[bucket] = previous;
    const added = Math.max(0, s.length - previous);
    typed[b] += added;
    typedTotal += added;
    previous = s.length;
  }
  for (; bucket < n; bucket++) lengthAt[bucket] = previous;

  const perSecond: SecondSample[] =
    durationMs === 0
      ? []
      : typed.map((count, i) => {
          const last = i === n - 1;
          const lengthMs = last ? Math.max(1, durationMs - (n - 1) * 1000) : 1000;
          const endMs = last ? durationMs : (i + 1) * 1000;
          return { burst: round2(charsToWpm(count, lengthMs)), wpm: round2(charsToWpm(lengthAt[i], endMs)), errors: 0 };
        });

  let consistency: number | null = null;
  if (durationMs >= MIN_CONSISTENCY_MS) {
    const bursts = perSecond.map((s) => s.burst);
    const m = mean(bursts);
    consistency = m === 0 ? 0 : round2(consistencyFromVariation(stdDev(bursts) / m));
  }

  const stats: Stats = {
    wpm: round2(charsToWpm(finalLength, durationMs)),
    raw: round2(charsToWpm(typedTotal, durationMs)),
    accuracy: 100,
    consistency,
    durationMs,
    chars: { correct: finalLength, incorrect: 0, extra: 0, missed: 0 },
    keystrokes: { correct: typedTotal, incorrect: 0 },
    perSecond,
    words: [],
  };

  const record: SessionRecord = {
    words: [],
    wordIndex: 0,
    log: [],
    options: { ...DEFAULT_OPTIONS, end: { kind: "never" } },
    status: "finished",
    startedAt: start,
    endedAt: end,
  };

  return { record, stats, failed: false };
}
