import { readLog } from "./align";
import { charsToWpm, consistencyFromVariation, mean, round2, stdDev } from "./math";
import type {
  CharCounts,
  LogEvent,
  SecondSample,
  SessionRecord,
  Stats,
  Token,
  WordResult,
  WordState,
} from "./types";

/** Sessions shorter than this get no consistency score: there are too few seconds to compare. */
const MIN_CONSISTENCY_MS = 10_000;

export interface ReplayState {
  words: WordState[];
  wordIndex: number;
}

function blank(target: string, sep: WordState["sep"], indent = 0): WordState {
  return { target, typed: "", sep, indent, committed: false, sepTyped: false };
}

function apply(state: ReplayState, e: LogEvent): void {
  const w = state.words[e.word];
  if (!w) return;
  switch (e.type) {
    case "char":
      w.typed = w.typed.slice(0, e.pos) + e.typed;
      state.wordIndex = e.word;
      break;
    case "delete":
      w.typed = w.typed.slice(0, e.pos);
      break;
    case "sep":
      w.committed = true;
      w.sepTyped = true;
      if (e.word < state.words.length - 1) state.wordIndex = e.word + 1;
      break;
    case "complete":
      w.committed = true;
      break;
    case "back":
      w.committed = false;
      w.sepTyped = false;
      state.wordIndex = e.word;
      break;
    case "blocked":
      break;
  }
}

/**
 * Rebuilds the word state from nothing but the target words and the log.
 * `upTo` stops before the first event at or after that time.
 */
export function replay(tokens: readonly Token[], log: readonly LogEvent[], upTo = Infinity): ReplayState {
  const state: ReplayState = { words: tokens.map((t) => blank(t.text, t.sep, t.indent)), wordIndex: 0 };
  for (const e of log) {
    if (e.t >= upTo) break;
    apply(state, e);
  }
  return state;
}

export function countChars(words: readonly WordState[], wordIndex: number): CharCounts {
  const c: CharCounts = { correct: 0, incorrect: 0, extra: 0, missed: 0 };
  const last = Math.min(wordIndex, words.length - 1);
  for (let i = 0; i <= last; i++) {
    const w = words[i];
    const n = Math.min(w.typed.length, w.target.length);
    for (let j = 0; j < n; j++) {
      if (w.typed[j] === w.target[j]) c.correct++;
      else c.incorrect++;
    }
    c.extra += Math.max(0, w.typed.length - w.target.length);
    if (w.committed) c.missed += Math.max(0, w.target.length - w.typed.length);
    if (w.sepTyped) c.correct++;
  }
  return c;
}

/**
 * Characters that count towards net speed: fully correct submitted words with
 * their separator, plus the current word if it is correct so far.
 */
export function netChars(words: readonly WordState[], wordIndex: number): number {
  let n = 0;
  const last = Math.min(wordIndex, words.length - 1);
  for (let i = 0; i <= last; i++) {
    const w = words[i];
    if (w.committed) {
      if (w.typed === w.target) n += w.target.length + (w.sepTyped ? 1 : 0);
    } else if (i === wordIndex && w.target.startsWith(w.typed)) {
      n += w.typed.length;
    }
  }
  return n;
}

/** Judged by its own place in the word, as other typing sites do, so that `accuracy` can be compared with theirs. */
function isWrong(e: LogEvent): boolean {
  return e.type === "blocked" || ((e.type === "char" || e.type === "sep") && !e.correct);
}

function perSecond(rec: SessionRecord, start: number, durationMs: number, slips: readonly number[]): SecondSample[] {
  const n = Math.max(1, Math.round(durationMs / 1000));
  const lengthOf = (i: number) => (i === n - 1 ? Math.max(1, durationMs - (n - 1) * 1000) : 1000);
  const endOf = (i: number) => (i === n - 1 ? Math.max(1, durationMs) : (i + 1) * 1000);

  const typed = new Array<number>(n).fill(0);
  const errors = new Array<number>(n).fill(0);
  const net = new Array<number>(n).fill(0);
  const state: ReplayState = { words: rec.words.map((w) => blank(w.target, w.sep, w.indent)), wordIndex: 0 };
  const secondOf = (t: number) => Math.min(n - 1, Math.max(0, Math.floor((t - start) / 1000)));
  for (const t of slips) errors[secondOf(t)]++;

  let bucket = 0;
  for (const e of rec.log) {
    const b = secondOf(e.t);
    // Close every second that ended before this event.
    for (; bucket < b; bucket++) net[bucket] = netChars(state.words, state.wordIndex);
    apply(state, e);
    if (e.type === "char" || e.type === "sep") typed[b]++;
  }
  for (; bucket < n; bucket++) net[bucket] = netChars(state.words, state.wordIndex);

  return typed.map((count, i) => ({
    burst: round2(charsToWpm(count, lengthOf(i))),
    wpm: round2(charsToWpm(net[i], endOf(i))),
    errors: errors[i],
  }));
}

function wordResults(rec: SessionRecord): WordResult[] {
  const firstKey = new Map<number, number>();
  const submitted = new Map<number, number>();
  for (const e of rec.log) {
    if ((e.type === "char" || e.type === "blocked") && !firstKey.has(e.word)) firstKey.set(e.word, e.t);
    if (e.type === "sep" || e.type === "complete") submitted.set(e.word, e.t);
  }
  const out: WordResult[] = [];
  rec.words.forEach((w, index) => {
    if (!w.committed) return;
    const from = firstKey.get(index);
    const to = submitted.get(index);
    const ms = from !== undefined && to !== undefined && to > from ? to - from : null;
    // The clock starts on the word's first key, so `ms` holds every press but that one.
    const timed = w.typed.length + (w.sepTyped ? 1 : 0) - 1;
    out.push({
      index,
      target: w.target,
      typed: w.typed,
      correct: w.typed === w.target,
      ms,
      wpm: ms === null || timed <= 0 ? null : round2(charsToWpm(timed, ms)),
    });
  });
  return out;
}

/** Every number shown for a session, derived from its record alone. */
export function computeStats(rec: SessionRecord): Stats {
  const start = rec.startedAt;
  const chars = countChars(rec.words, rec.wordIndex);

  let correct = 0;
  let incorrect = 0;
  for (const e of rec.log) {
    if (isWrong(e)) incorrect++;
    else if (e.type === "char" || e.type === "sep") correct++;
  }
  const total = correct + incorrect;
  const accuracy = total === 0 ? 100 : round2((correct / total) * 100);

  // The numbers beside the text are worked out many times a minute with no clock, so nothing slow goes before this.
  if (start === null) {
    return {
      wpm: 0,
      raw: 0,
      accuracy,
      consistency: null,
      durationMs: 0,
      chars,
      keystrokes: { correct, incorrect },
      perSecond: [],
      words: [],
    };
  }

  const durationMs = Math.max(0, (rec.endedAt ?? start) - start);
  const read = readLog(rec.log, rec.words);
  const seconds = perSecond(rec, start, durationMs, read.slips);

  let consistency: number | null = null;
  if (durationMs >= MIN_CONSISTENCY_MS) {
    const bursts = seconds.map((s) => s.burst);
    const m = mean(bursts);
    consistency = m === 0 ? 0 : round2(consistencyFromVariation(stdDev(bursts) / m));
  }

  return {
    wpm: round2(charsToWpm(netChars(rec.words, rec.wordIndex), durationMs)),
    raw: round2(charsToWpm(chars.correct + chars.incorrect + chars.extra, durationMs)),
    accuracy,
    consistency,
    durationMs,
    chars,
    keystrokes: { correct, incorrect },
    slips: read.slips.length,
    rightPresses: read.right,
    perSecond: seconds,
    words: wordResults(rec),
  };
}
