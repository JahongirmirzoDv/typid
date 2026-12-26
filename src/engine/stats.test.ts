import { describe, expect, it } from "vitest";
import { kogasa, mean, stdDev } from "./math";
import { computeStats } from "./stats";
import { session, type } from "./testing";

/** Twelve four-letter words: with their spaces, 60 characters. */
const TWELVE = Array.from({ length: 13 }, () => "abcd").join(" ");

describe("speed", () => {
  it("scores 60 correct characters in 12 seconds as 60 WPM", () => {
    const s = session(TWELVE, { end: { kind: "time", seconds: 12 } });
    type(s, "abcd ".repeat(12), 0, 100);
    s.tick(12000);
    const st = computeStats(s.record());
    expect(st.durationMs).toBe(12000);
    expect(st.wpm).toBe(60);
    expect(st.raw).toBe(60);
    expect(st.accuracy).toBe(100);
  });

  it("gives a wrong word no net speed but keeps it in raw speed", () => {
    const s = session("abcd abcd abcd", { end: { kind: "time", seconds: 6 } });
    type(s, "abxd abcd ");
    s.tick(6000);
    const st = computeStats(s.record());
    // Net: only the second word and its space (5 chars) in 0.1 min.
    expect(st.wpm).toBe(10);
    // Raw: all 10 typed characters in 0.1 min.
    expect(st.raw).toBe(20);
    expect(st.chars).toEqual({ correct: 9, incorrect: 1, extra: 0, missed: 0 });
  });

  it("credits a correctly started last word when time runs out", () => {
    const s = session("abcd abcd", { end: { kind: "time", seconds: 6 } });
    type(s, "abcd ab");
    s.tick(6000);
    // 5 + 2 = 7 characters in 0.1 min = 14 WPM.
    expect(computeStats(s.record()).wpm).toBe(14);
  });

  it("does not credit a wrongly started last word", () => {
    const s = session("abcd abcd", { end: { kind: "time", seconds: 6 } });
    type(s, "abcd ax");
    s.tick(6000);
    expect(computeStats(s.record()).wpm).toBe(10);
  });

  it("measures a fixed text from first to last keystroke", () => {
    const s = session("abcd abcd");
    type(s, "abcd abcd", 500, 1000);
    const st = computeStats(s.record());
    // 9 keystrokes, 1 s apart: 8 s. 9 characters / 5 / (8/60) = 13.5.
    expect(st.durationMs).toBe(8000);
    expect(st.wpm).toBe(13.5);
  });
});

describe("accuracy", () => {
  it("still counts a typo that was corrected", () => {
    const s = session("abcd");
    type(s, "x<abcd");
    const st = computeStats(s.record());
    expect(st.keystrokes).toEqual({ correct: 4, incorrect: 1 });
    expect(st.accuracy).toBe(80);
    expect(st.chars.incorrect).toBe(0);
  });

  it("counts a rejected key as a wrong keystroke", () => {
    const s = session("abcd", { onError: "stopLetter" });
    type(s, "axbcd");
    expect(computeStats(s.record()).keystrokes).toEqual({ correct: 4, incorrect: 1 });
  });

  it("is 100 when nothing was typed", () => {
    expect(computeStats(session("abcd").record()).accuracy).toBe(100);
  });
});

describe("character counts", () => {
  it("counts extra and missed characters separately", () => {
    const s = session("ab abcd ab ab", { end: { kind: "time", seconds: 10 } });
    type(s, "abxy ab ab");
    s.tick(10000);
    const st = computeStats(s.record());
    // Word 1 "abxy": 2 correct + 2 extra. Word 2 "ab": 2 correct + 2 missed.
    // Word 3 "ab": 2 correct (still current). Spaces: 2 typed.
    expect(st.chars).toEqual({ correct: 8, incorrect: 0, extra: 2, missed: 2 });
  });
});

describe("per-second samples", () => {
  it("has one sample per second with that second's speed and errors", () => {
    const s = session(TWELVE, { end: { kind: "time", seconds: 3 } });
    // 5 keys in second 0, 5 in second 1 (one wrong then fixed), none in second 2.
    type(s, "abcd ", 0, 200);
    type(s, "abx<c", 1000, 200);
    s.tick(3000);
    const st = computeStats(s.record());
    expect(st.perSecond).toHaveLength(3);
    expect(st.perSecond.map((p) => p.burst)).toEqual([60, 48, 0]);
    expect(st.perSecond.map((p) => p.errors)).toEqual([0, 1, 0]);
    // After second 0: 5 chars -> 60 WPM. After second 1: 5 + 3 -> 48. After second 2: 32.
    expect(st.perSecond.map((p) => p.wpm)).toEqual([60, 48, 32]);
  });
});

describe("consistency", () => {
  it("is 100 for perfectly even typing", () => {
    const s = session(TWELVE, { end: { kind: "time", seconds: 12 } });
    type(s, "abcd ".repeat(12), 0, 200);
    s.tick(12000);
    expect(computeStats(s.record()).consistency).toBe(100);
  });

  it("is lower for uneven typing", () => {
    const s = session(TWELVE, { end: { kind: "time", seconds: 12 } });
    type(s, "abcd abcd abcd ", 0, 50);
    type(s, "abcd ", 6000, 1000);
    s.tick(12000);
    const c = computeStats(s.record()).consistency;
    expect(c).not.toBeNull();
    expect(c!).toBeLessThan(60);
  });

  it("is not reported for sessions shorter than 10 seconds", () => {
    const s = session("abcd abcd");
    type(s, "abcd abcd");
    expect(computeStats(s.record()).consistency).toBeNull();
  });
});

describe("word results", () => {
  it("lists each submitted word with its time and speed", () => {
    const s = session("abcd xy");
    type(s, "abcd xz ", 0, 100);
    const st = computeStats(s.record());
    expect(st.words).toHaveLength(2);
    // "abcd" + space: first key at 0, space at 400 -> 5 chars in 400 ms = 150 WPM.
    expect(st.words[0]).toMatchObject({ target: "abcd", typed: "abcd", correct: true, ms: 400, wpm: 150 });
    expect(st.words[1]).toMatchObject({ target: "xy", typed: "xz", correct: false });
  });
});

describe("math", () => {
  it("computes mean and population standard deviation", () => {
    expect(mean([2, 4, 4, 4, 5, 5, 7, 9])).toBe(5);
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
  });

  it("maps a coefficient of variation to a 0-100 consistency score", () => {
    expect(kogasa(0)).toBe(100);
    expect(kogasa(0.5)).toBeCloseTo(100 * (1 - Math.tanh(0.5 + 0.125 / 3 + 0.03125 / 5)), 10);
    expect(kogasa(10)).toBeCloseTo(0, 5);
  });
});
