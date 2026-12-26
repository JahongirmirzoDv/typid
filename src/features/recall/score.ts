/**
 * Scoring for a recall round: the score, the best score, and what the round
 * says about each key's review. Pure functions of the answers given.
 */
import { summarize, type KeyKnowledge, type MasterySummary } from "@/engine/mastery";
import { isDue } from "@/engine/review";
import { DEFAULT_OPTIONS, type SessionRecord, type Stats } from "@/engine/types";
import type { KnowledgeEvent } from "@/features/learn/knowledge";
import type { ExerciseId } from "./exercises";

/** One answer given during a round. */
export interface Answer {
  /** The key the answer is about. */
  key: string;
  correct: boolean;
  /** Milliseconds from the question appearing to the answer. */
  ms: number;
  /**
   * True for a first try. False for a missed key coming back, and for a stray
   * key in a finger sweep: those still count as missed keys, but not in the score.
   */
  scored: boolean;
}

export interface RoundScore {
  /** Questions that count: first tries, plus keys never reached. */
  total: number;
  /** First tries answered right. */
  correct: number;
  /** `correct` of `total`, 0 to 100, rounded. */
  percent: number;
  /** Average time of the right answers in milliseconds; `null` when none was right. */
  avgMs: number | null;
  /** Keys missed at least once, most missed first, then keys never reached. */
  missed: string[];
  /** Up to three keys with the slowest right answers, slowest first. */
  slowest: { key: string; ms: number }[];
}

const SLOWEST_SHOWN = 3;

/**
 * Scores a round. `unreached` are keys that should have been asked but were
 * not (time ran out in Fill the keyboard): they count against the score.
 */
export function scoreRound(answers: readonly Answer[], unreached: readonly string[] = []): RoundScore {
  let total = unreached.length;
  let correct = 0;
  let rightMs = 0;
  let rightCount = 0;
  const misses = new Map<string, number>();
  const times = new Map<string, { sum: number; n: number }>();

  for (const a of answers) {
    if (a.scored) {
      total++;
      if (a.correct) correct++;
    }
    if (a.correct) {
      rightMs += a.ms;
      rightCount++;
      const t = times.get(a.key) ?? { sum: 0, n: 0 };
      times.set(a.key, { sum: t.sum + a.ms, n: t.n + 1 });
    } else {
      misses.set(a.key, (misses.get(a.key) ?? 0) + 1);
    }
  }

  // Map order is first-miss order, and the sort is stable, so ties keep it.
  const missed = [...misses.entries()].sort((a, b) => b[1] - a[1]).map(([key]) => key);
  for (const key of unreached) if (!misses.has(key)) missed.push(key);

  const slowest = [...times.entries()]
    .map(([key, t]) => ({ key, ms: Math.round(t.sum / t.n) }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, SLOWEST_SHOWN);

  return {
    total,
    correct,
    percent: total > 0 ? Math.round((correct * 100) / total) : 0,
    avgMs: rightCount > 0 ? Math.round(rightMs / rightCount) : null,
    missed,
    slowest,
  };
}

/**
 * A recall round written as a finished run, so `completeRun` can save it and
 * count it towards the day's practice. It is not a speed test: WPM is 0 and
 * the accuracy is the round's score.
 */
export function roundRun(
  answers: readonly Answer[],
  score: RoundScore,
  durationMs: number,
): { record: SessionRecord; stats: Stats; failed: boolean } {
  let right = 0;
  for (const a of answers) if (a.correct) right++;
  const wrong = answers.length - right;
  const stats: Stats = {
    wpm: 0,
    raw: 0,
    accuracy: score.percent,
    consistency: null,
    durationMs,
    chars: { correct: right, incorrect: wrong, extra: 0, missed: 0 },
    keystrokes: { correct: right, incorrect: wrong },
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

/** The best round of one exercise, as stored. */
export interface BestScore {
  correct: number;
  total: number;
  avgMs: number | null;
  /** Epoch ms when it was set. */
  at: number;
}

/**
 * True when `next` beats `prev`: more right answers; on a tie the round with
 * fewer misses; on a tie again the faster answers. Counting right answers
 * (not the share) keeps a perfect round over a handful of keys from standing
 * as the best for ever.
 */
export function isBetter(next: Pick<BestScore, "correct" | "total" | "avgMs">, prev: BestScore | undefined): boolean {
  if (next.total <= 0) return false;
  if (!prev || prev.total <= 0) return true;
  if (next.correct !== prev.correct) return next.correct > prev.correct;
  if (next.total !== prev.total) return next.total < prev.total;
  if (next.avgMs === null || prev.avgMs === null) return false;
  return next.avgMs < prev.avgMs;
}

/**
 * The name a round is saved under. Fill the keyboard is "recall-fill" only
 * when every letter was asked: a round over a few keys is saved apart, so it
 * is never taken for placing the whole keyboard.
 */
export function runMode(id: ExerciseId, letters: readonly string[], asked: readonly string[]): string {
  if (id === "fill" && !letters.every((letter) => asked.includes(letter))) return "recall-fill-part";
  return `recall-${id}`;
}

/** Milliseconds as seconds for the interface: "1.2 s"; a dash when there is no time. */
export function formatSeconds(ms: number | null): string {
  return ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`;
}

/**
 * What a round means for the timed review of each key it asked. A key missed
 * at any point fails its review, which makes it due again at once. A key that
 * was right every time passes its review, but only if the review was due (or
 * the key is new): practising early does not push a key further out.
 */
export function reviewEvents(
  answers: readonly Answer[],
  byKey: Readonly<Record<string, KeyKnowledge>>,
  now: number,
): KnowledgeEvent[] {
  const allRight = new Map<string, boolean>();
  for (const a of answers) allRight.set(a.key, (allRight.get(a.key) ?? true) && a.correct);

  const events: KnowledgeEvent[] = [];
  for (const [key, right] of allRight) {
    const known = byKey[key];
    if (!right) events.push({ kind: "review", key, correct: false });
    else if (!known || isDue(known.review, now)) events.push({ kind: "review", key, correct: true });
  }
  return events;
}

/**
 * How many of the keys in play have each mastery light, and how many are
 * fully learned (all three), for the line at the top of the Recall page.
 */
export function lightsFor(keys: readonly string[], knowledge: readonly KeyKnowledge[]): MasterySummary {
  const inPlay = new Set(keys);
  return summarize(
    knowledge.filter((k) => inPlay.has(k.key)),
    inPlay.size,
  );
}
