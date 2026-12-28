import { describe, expect, it } from "vitest";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { Token } from "@/engine/types";
import { liveOf } from "./live";

const tokens = (text: string): Token[] => text.split(" ").map((word) => ({ text: word, sep: " " as const }));

/** Types `text` one key every `gap` ms, starting at `from`; returns the time of the last key. */
function type(session: TypingSession, text: string, from: number, gap: number): number {
  let t = from - gap;
  for (const ch of text) session.input(ch, (t += gap));
  return t;
}

describe("liveOf", () => {
  it("gives speed and accuracy so far", () => {
    const session = new TypingSession(tokens("cat dog"));
    // Keys at 1000, 2000 … 6000 ms: c a t space d x. The x is wrong.
    type(session, "cat dx", 1000, 1000);

    const live = liveOf(session, 13_000);

    // 12 s since the first key.
    expect(live.elapsedMs).toBe(12_000);
    // Net characters: "cat" and its space = 4; "dx" is not the start of "dog", so it adds none.
    // 4 chars ÷ 5 = 0.8 words in 0.2 min = 4 wpm.
    expect(live.wpm).toBe(4);
    // 5 right keys (c a t space d) out of 6 = 83.33%.
    expect(live.accuracy).toBe(83.33);
    expect(live.wordsDone).toBe(1);
    expect(live.wordsTotal).toBe(2);
    // 1 of 2 words submitted.
    expect(live.progress).toBe(0.5);
    expect(live.remainingMs).toBeNull();
  });

  it("counts a key refused in a stop-on-letter lesson as a wrong key", () => {
    const session = new TypingSession(tokens("cat dog"), { onError: "stopLetter" });
    // c, then x (refused), then a.
    type(session, "cxa", 0, 500);

    // 2 right keys out of 3 = 66.67%.
    expect(liveOf(session, 2000).accuracy).toBe(66.67);
  });

  it("counts down a timed session and stops at its end", () => {
    const session = new TypingSession(tokens("cat dog"), { end: { kind: "time", seconds: 30 } });
    type(session, "cat", 1000, 1000);

    const live = liveOf(session, 7000);

    // 6 s of 30 s used: 24 s left, one fifth of the way.
    expect(live.elapsedMs).toBe(6000);
    expect(live.remainingMs).toBe(24_000);
    expect(live.progress).toBe(0.2);
    expect(live.wordsTotal).toBeNull();
  });

  it("shows 100% and no speed before the first key", () => {
    const live = liveOf(new TypingSession(tokens("cat dog")), 5000);
    expect(live).toMatchObject({ elapsedMs: 0, wpm: 0, accuracy: 100, wordsDone: 0, progress: 0 });
  });

  /** An hour at 60 wpm: 3600 four-letter words, one key every 200 ms, a slip put right in every 25th word. */
  function hourLong(): { session: TypingSession; end: number } {
    const session = new TypingSession(tokens(Array.from({ length: 4000 }, () => "word").join(" ")));
    let t = 0;
    for (let i = 0; i < 3600; i++) {
      if (i % 25 === 0) {
        session.input("x", (t += 200));
        session.backspace((t += 200));
      }
      t = type(session, "word ", t + 200, 200);
    }
    return { session, end: t };
  }

  it("agrees with the full statistics all through a long run", () => {
    const { session, end } = hourLong();
    for (const t of [end, end + 1234]) {
      const full = computeStats(session.record(t));
      const live = liveOf(session, t);
      expect(live.wpm).toBe(full.wpm);
      expect(live.accuracy).toBe(full.accuracy);
    }
  });

  it("stays cheap an hour into a run", () => {
    const { session, end } = hourLong();
    // Four of these run every second while someone types, so each must take a small part of a
    // millisecond's worth of work. Working out every past second again took 60 ms and more here.
    let best = Infinity;
    for (let i = 0; i < 5; i++) {
      const before = performance.now();
      liveOf(session, end + i);
      best = Math.min(best, performance.now() - before);
    }
    // Wide on purpose: this test runs before every deploy, on computers that may be busy.
    expect(best).toBeLessThan(45);
  });
});
