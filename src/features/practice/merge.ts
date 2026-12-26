/**
 * Runs typed in several short pieces (ten bursts, five dictated sentences):
 * cutting the text into its pieces, and joining the finished pieces back into
 * one run so it is saved, scored and charted like any other.
 */
import type { LogEvent, SessionRecord, Token, WordState } from "@/engine/types";

/**
 * The token list cut into parts of the given sizes. Words the sizes do not
 * cover become one more part, and with no sizes the whole list is one part.
 */
export function splitParts(tokens: readonly Token[], sizes: readonly number[] | undefined): Token[][] {
  const out: Token[][] = [];
  let at = 0;
  for (const size of sizes ?? []) {
    if (size <= 0 || at >= tokens.length) continue;
    out.push(tokens.slice(at, at + size));
    at += size;
  }
  if (at < tokens.length) out.push(tokens.slice(at));
  return out;
}

/**
 * One record made of several, typed one after another. The words follow on,
 * and each part's clock starts where the part before it stopped, so the rests
 * between parts cost nothing. Parts that were never started are left out.
 *
 * The first key of a part lands on the same instant as the last key of the part
 * before, which the per-key statistics already ignore as too short to be a
 * real press time.
 */
export function mergeRuns(records: readonly SessionRecord[]): SessionRecord {
  const started = records.filter((r) => r.startedAt !== null);
  if (started.length === 0) {
    return (
      records[0] ?? { words: [], wordIndex: 0, log: [], options: emptyOptions(), status: "idle", startedAt: null, endedAt: null }
    );
  }

  const base = started[0].startedAt as number;
  const words: WordState[] = [];
  const log: LogEvent[] = [];
  let cursor = base;
  let offset = 0;
  let wordIndex = 0;

  for (const r of started) {
    const start = r.startedAt as number;
    const end = r.endedAt ?? r.log.at(-1)?.t ?? start;
    const shift = cursor - start;
    for (const w of r.words) words.push({ ...w });
    for (const e of r.log) log.push({ ...e, t: e.t + shift, word: e.word + offset });
    wordIndex = offset + r.wordIndex;
    offset += r.words.length;
    cursor += Math.max(0, end - start);
  }

  return {
    words,
    wordIndex,
    log,
    options: started[0].options,
    status: started[started.length - 1].status,
    startedAt: base,
    endedAt: cursor,
  };
}

function emptyOptions(): SessionRecord["options"] {
  return { onError: "continue", backspace: "free", end: { kind: "text" }, fail: "none", maxExtra: 10 };
}

/** The fastest part and where it came (0-based); the earlier one wins a tie. `null` for no parts. */
export function bestPart(wpms: readonly number[]): { index: number; wpm: number } | null {
  let best: { index: number; wpm: number } | null = null;
  wpms.forEach((wpm, index) => {
    if (!best || wpm > best.wpm) best = { index, wpm };
  });
  return best;
}
