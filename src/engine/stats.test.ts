import { describe, expect, it } from "vitest";
import { slowWords } from "./keystats";
import { consistencyFromVariation, mean, stdDev } from "./math";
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

describe("slips", () => {
  const text = "welcome to the garden. the morning was quiet and warm.";
  // The w of welcome and the o of morning are missing.
  const typed = "elcome to the garden. the mrning was quiet and warm.";

  it("counts a letter left out as one mistake, while accuracy goes on place by place", () => {
    const s = session(text);
    type(s, typed);
    const st = computeStats(s.record());
    expect(st.slips).toBe(2);
    // "elcome" against "welcome": only the e at the end of "welcome" could match, and it does not
    // (e/w l/e c/l o/c m/o e/m): 6 wrong. "mrning" against "morning": m right, r/o n/r i/n n/i g/n: 5 wrong.
    // Both words are sent a letter short, so their Spaces count as wrong too: 6 + 5 + 2 = 13.
    expect(st.keystrokes).toEqual({ correct: typed.length - 13, incorrect: 13 });
    // 39 of 52 presses.
    expect(st.accuracy).toBe(75);
    // Counted by slips, all 52 presses are right and two letters are missing.
    expect(st.rightPresses).toBe(52);
  });

  it("puts each slip in the second it was made, so the seconds add up to the count", () => {
    const s = session(text);
    // Ten keys a second. The slip in "welcome" shows at the first key, @0. "mrning" starts at
    // key 26, so its r is key 27: second 2.
    type(s, typed);
    const st = computeStats(s.record());
    expect(st.perSecond.map((p) => p.errors)).toEqual([1, 0, 1, 0, 0]);
  });

  it("counts a run of refused keys as the one slip it was", () => {
    const s = session("the cat sat", { onError: "stopLetter" });
    type(s, "te cathe cat sat");
    const st = computeStats(s.record());
    expect(st.slips).toBe(1);
    expect(st.rightPresses).toBe(11);
    expect(st.keystrokes).toEqual({ correct: 11, incorrect: 5 });
  });

  it("is not worked out for a run without a clock, which the live numbers ask for many times", () => {
    const s = session("abcd");
    type(s, "axcd");
    const st = computeStats({ ...s.record(), startedAt: null });
    expect(st.accuracy).toBe(75);
    expect(st).not.toHaveProperty("slips");
    expect(st).not.toHaveProperty("rightPresses");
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
    // "abcd" + space: first key at 0, space at 400. The clock starts on the first key, so
    // 400 ms holds the 4 presses after it: 4 chars in 400 ms = 0.8 words / (1/150 min) = 120 WPM,
    // which is the pace typed (one key every 100 ms = 600 chars a minute = 120 WPM).
    expect(st.words[0]).toMatchObject({ target: "abcd", typed: "abcd", correct: true, ms: 400, wpm: 120 });
    // "xz" + space: x at 500, space at 700 -> 2 chars in 200 ms = 120 WPM as well.
    expect(st.words[1]).toMatchObject({ target: "xy", typed: "xz", correct: false, ms: 200, wpm: 120 });
  });

  it("gives every word the same speed when the typing is perfectly even", () => {
    const text = "a to the keyboard typewriters a";
    const s = session(text);
    // One key every 200 ms = 300 chars a minute = 60 WPM, for short and long words alike.
    type(s, text, 0, 200);
    const st = computeStats(s.record());
    expect(st.words.map((w) => w.target)).toEqual(["a", "to", "the", "keyboard", "typewriters", "a"]);
    // The last "a" ends the run on its only key press, so there is no time to measure it over.
    expect(st.words.map((w) => w.wpm)).toEqual([60, 60, 60, 60, 60, null]);
    expect(st.words.map((w) => w.ms)).toEqual([200, 400, 600, 1600, 2200, null]);
  });

  it("times a last word that has no separator over the keys after its first", () => {
    const s = session("ab cde");
    type(s, "ab cde", 0, 100);
    const st = computeStats(s.record());
    // "cde": c at 300, e at 500 ends the run -> 2 chars in 200 ms = 120 WPM.
    expect(st.words[1]).toMatchObject({ target: "cde", ms: 200, wpm: 120 });
  });

  it("lists as slow the word that was hesitated on, not the longest one", () => {
    const s = session("it typewriters go on");
    let t = type(s, "it typewriters ", 0, 200); // even, 60 WPM
    s.input("g", (t += 200));
    s.input("o", (t += 300)); // a moment's search for the O
    s.input(" ", (t += 200));
    type(s, "on", t + 200, 200);
    const st = computeStats(s.record());
    // "go" + space: 2 chars in 500 ms = 0.4 words / (1/120 min) = 48 WPM; the others are 60.
    expect(st.words.map((w) => w.wpm)).toEqual([60, 60, 48, 60]);
    // One in five of 4 timed words, rounded up, is 1 word.
    expect(slowWords(st)).toEqual(["go"]);
  });
});

describe("math", () => {
  it("computes mean and population standard deviation", () => {
    expect(mean([2, 4, 4, 4, 5, 5, 7, 9])).toBe(5);
    expect(stdDev([2, 4, 4, 4, 5, 5, 7, 9])).toBe(2);
  });

  it("maps a coefficient of variation to a 0-100 consistency score", () => {
    expect(consistencyFromVariation(0)).toBe(100);
    // 0.5 + 0.5^3 / 3 + 0.5^5 / 5 = 0.5 + 0.041667 + 0.00625 = 0.547917; tanh of that is 0.49903.
    expect(consistencyFromVariation(0.5)).toBeCloseTo(100 * (1 - Math.tanh(0.5 + 0.125 / 3 + 0.03125 / 5)), 10);
    expect(consistencyFromVariation(0.5)).toBeCloseTo(50.1, 1);
    expect(consistencyFromVariation(10)).toBeCloseTo(0, 5);
  });
});
