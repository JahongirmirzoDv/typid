import { describe, expect, it } from "vitest";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import { keySamples } from "@/engine/keystats";
import type { SessionRecord, Token } from "@/engine/types";
import { bestPart, mergeRuns, splitParts } from "./merge";

const tokens = (text: string): Token[] => text.split(" ").map((w) => ({ text: w, sep: " " as const }));

/** Types `keys` into a session of `text`, one key every `step` ms from `start`, and returns its record. */
function typed(text: string, keys: string, start: number, step: number, options = {}): SessionRecord {
  const session = new TypingSession(tokens(text), options);
  [...keys].forEach((ch, i) => session.input(ch, start + i * step));
  return session.record();
}

describe("splitParts", () => {
  it("cuts a token list into parts of the given sizes", () => {
    const list = tokens("a b c d e");
    expect(splitParts(list, [2, 3]).map((p) => p.map((t) => t.text))).toEqual([["a", "b"], ["c", "d", "e"]]);
    expect(splitParts(list, undefined)).toEqual([list]);
    // Sizes that fall short still give every word a part.
    expect(splitParts(list, [2]).map((p) => p.length)).toEqual([2, 3]);
  });
});

describe("mergeRuns", () => {
  // Each part: "ab cd" typed as a b space c d = 5 keys, 500 ms apart, so it lasts 2000 ms.
  const first = typed("ab cd", "ab cd", 1000, 500);
  // The second part starts 10 seconds later: that pause must not count.
  const second = typed("ef gh", "ef gh", 13_000, 500);

  it("joins the parts end to end and leaves the pauses out", () => {
    const merged = mergeRuns([first, second]);
    expect(merged.words.map((w) => w.target)).toEqual(["ab", "cd", "ef", "gh"]);
    expect(merged.status).toBe("finished");
    expect(merged.startedAt).toBe(1000);
    // 2000 ms + 2000 ms
    expect(merged.endedAt).toBe(5000);
    expect(merged.wordIndex).toBe(3);

    const stats = computeStats(merged);
    expect(stats.durationMs).toBe(4000);
    // 4 letters + 1 space in each part = 10 characters in 4 s = 150 a minute / 5 = 30 wpm
    expect(stats.wpm).toBe(30);
    expect(stats.accuracy).toBe(100);
    expect(stats.words.map((w) => w.target)).toEqual(["ab", "cd", "ef", "gh"]);
    expect(stats.words.every((w) => w.correct)).toBe(true);
  });

  it("keeps the events in order and points them at the right words", () => {
    const merged = mergeRuns([first, second]);
    const times = merged.log.map((e) => e.t);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    const firstOfSecond = merged.log.find((e) => e.type === "char" && e.typed === "e");
    expect(firstOfSecond).toMatchObject({ word: 2, t: 3000 });
  });

  it("does not time the first key of a part against the last key of the part before", () => {
    const samples = keySamples(mergeRuns([first, second]).log);
    const e = samples.find((s) => s.key === "e");
    expect(e).toMatchObject({ correct: true, ms: null });
    // Inside a part the 500 ms gaps are kept.
    expect(samples.find((s) => s.key === "f")?.ms).toBe(500);
  });

  it("carries mistakes and a failed last part through", () => {
    // "ab cd" typed as a x: the second key is wrong, and with anyError the run fails there.
    const failed = typed("ef gh", "ex", 20_000, 500, { fail: "anyError" });
    const merged = mergeRuns([first, failed]);
    expect(merged.status).toBe("failed");
    expect(merged.wordIndex).toBe(2);
    const stats = computeStats(merged);
    // 5 right keys in the first part, then 1 right and 1 wrong: 6 of 7 = 85.71%
    expect(stats.accuracy).toBeCloseTo(85.71, 2);
    expect(stats.durationMs).toBe(2500);
  });

  it("returns a single run unchanged in everything that is counted", () => {
    expect(computeStats(mergeRuns([first]))).toEqual(computeStats(first));
  });

  it("skips parts that were never started", () => {
    const untouched = new TypingSession(tokens("zz"), {}).record();
    const merged = mergeRuns([first, untouched]);
    expect(merged.words.map((w) => w.target)).toEqual(["ab", "cd"]);
  });
});

describe("bestPart", () => {
  it("finds the fastest part, the first one on a tie", () => {
    expect(bestPart([40, 55.5, 55.5, 30])).toEqual({ index: 1, wpm: 55.5 });
    expect(bestPart([])).toBeNull();
  });
});
