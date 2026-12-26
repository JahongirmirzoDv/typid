import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import {
  DEFAULT_WPM,
  MAX_FACTOR,
  MAX_LEARNER_WPM,
  MIN_FACTOR,
  MIN_LEARNER_WPM,
  averageWpm,
  botFinishMs,
  createRace,
  makeBots,
  nextFactor,
  placeOf,
  playerTyped,
  raceLength,
  raceText,
  sanitizeFactor,
  stepRace,
  type RaceTextInput,
} from "./botRace";

const row = (wpm: number, extra: { kind?: string; failed?: boolean; durationMs?: number } = {}) => ({
  wpm,
  kind: extra.kind ?? "test",
  failed: extra.failed,
  durationMs: extra.durationMs ?? 30_000,
});

describe("Bot Race: the learner's recent speed", () => {
  it("is 30 WPM when there is nothing to go on", () => {
    expect(DEFAULT_WPM).toBe(30);
    expect(averageWpm([])).toBe(30);
  });

  it("is the average of the recent runs", () => {
    // (40 + 50 + 60) / 3
    expect(averageWpm([row(40), row(50), row(60)])).toBe(50);
  });

  it("looks at the ten newest runs only (the list is newest first)", () => {
    const rows = [...Array.from({ length: 10 }, () => row(60)), row(10), row(10)];
    expect(averageWpm(rows)).toBe(60);
  });

  it("skips runs shorter than ten seconds: a burst of a few keys says little about speed", () => {
    // A two-word lesson step typed in a second reads as hundreds of WPM.
    expect(averageWpm([row(700, { kind: "lesson", durationMs: 900 }), row(24), row(26, { durationMs: 10_000 })])).toBe(25);
    expect(averageWpm([row(700, { durationMs: 9999 })])).toBe(30);
  });

  it("stays within what a person can type", () => {
    expect(MAX_LEARNER_WPM).toBe(250);
    expect(averageWpm([row(900)])).toBe(250);
    expect(averageWpm([row(2)])).toBe(MIN_LEARNER_WPM);
    expect(MIN_LEARNER_WPM).toBe(8);
  });

  it("skips failed runs, recall rounds and anything with no speed", () => {
    const rows = [row(0, { kind: "game" }), row(80, { failed: true }), row(90, { kind: "recall" }), row(44), row(Number.NaN)];
    expect(averageWpm(rows)).toBe(44);
  });
});

describe("Bot Race: the bots", () => {
  it("run at 90%, 100% and 110% of the learner's speed", () => {
    expect(makeBots(40, 1).map((b) => b.wpm)).toEqual([36, 40, 44]);
  });

  it("are scaled by the stored factor", () => {
    const wpm = makeBots(40, 1.05).map((b) => b.wpm);
    // 40 × 1.05 = 42; × 0.9 = 37.8; × 1.1 = 46.2
    expect(wpm[0]).toBeCloseTo(37.8, 10);
    expect(wpm[1]).toBeCloseTo(42, 10);
    expect(wpm[2]).toBeCloseTo(46.2, 10);
  });

  it("have three different names", () => {
    expect(new Set(makeBots(30, 1).map((b) => b.name)).size).toBe(3);
  });

  it("finish a text in the time their speed gives", () => {
    // 60 WPM = 300 characters a minute = 5 a second: 100 characters take 20 s.
    expect(botFinishMs(60, 100)).toBe(20_000);
    expect(botFinishMs(30, 100)).toBe(40_000);
  });
});

describe("Bot Race: the factor", () => {
  it("goes up 5% after a win", () => {
    expect(nextFactor(1, true)).toBeCloseTo(1.05, 10);
  });

  it("goes down 3% after a loss", () => {
    expect(nextFactor(1, false)).toBeCloseTo(0.97, 10);
  });

  it("stays between its limits", () => {
    expect(nextFactor(MAX_FACTOR, true)).toBe(MAX_FACTOR);
    expect(nextFactor(MIN_FACTOR, false)).toBe(MIN_FACTOR);
  });

  it("reads a stored value, or falls back to 1", () => {
    expect(sanitizeFactor(1.1025)).toBe(1.1025);
    expect(sanitizeFactor(undefined)).toBe(1);
    expect(sanitizeFactor("fast")).toBe(1);
    expect(sanitizeFactor(Number.NaN)).toBe(1);
    expect(sanitizeFactor(99)).toBe(MAX_FACTOR);
    expect(sanitizeFactor(0)).toBe(MIN_FACTOR);
  });
});

describe("Bot Race: the race", () => {
  const bots = makeBots(60, 1); // 54, 60 and 66 WPM

  it("moves each bot at its own steady speed", () => {
    let s = createRace(100, bots);
    s = stepRace(s, 10_000);
    // 10 s at 54, 60 and 66 WPM: 45, 50 and 55 characters
    expect(s.bots.map((b) => b.chars)).toEqual([45, 50, 55]);
    expect(s.bots.map((b) => b.progress)).toEqual([0.45, 0.5, 0.55]);
    expect(s.elapsedMs).toBe(10_000);
  });

  it("stops a bot at the end and notes exactly when it got there", () => {
    let s = createRace(100, bots);
    for (let i = 0; i < 9; i++) s = stepRace(s, 2500);
    // After 22.5 s: 66 WPM finished at 100 / 5.5 = 18.18 s, 60 WPM at 20 s, 54 WPM at 22.22 s.
    expect(s.bots.map((b) => b.progress)).toEqual([1, 1, 1]);
    expect(s.bots[2].finishedAtMs).toBeCloseTo(18_181.82, 1);
    expect(s.bots[1].finishedAtMs).toBeCloseTo(20_000, 6);
    expect(s.bots[0].finishedAtMs).toBeCloseTo(22_222.22, 1);
  });

  it("follows the learner's characters and notes the finish", () => {
    let s = createRace(100, bots);
    s = stepRace(s, 5000);
    s = playerTyped(s, 40);
    expect(s.player.progress).toBe(0.4);
    expect(s.player.finishedAtMs).toBeNull();
    s = stepRace(s, 12_000);
    s = playerTyped(s, 100);
    expect(s.player.progress).toBe(1);
    expect(s.player.finishedAtMs).toBe(17_000);
    expect(s.status).toBe("over");
    // The bots stop where they are once the learner is home.
    expect(stepRace(s, 9000).bots).toEqual(s.bots);
  });

  it("places the learner among the bots by finishing time", () => {
    // Bots finish 100 characters at 22.2 s, 20 s and 18.2 s.
    expect(placeOf(17_000, bots, 100)).toBe(1);
    expect(placeOf(19_000, bots, 100)).toBe(2);
    expect(placeOf(21_000, bots, 100)).toBe(3);
    expect(placeOf(30_000, bots, 100)).toBe(4);
  });

  it("gives a dead heat to the bot: winning means finishing ahead", () => {
    expect(placeOf(20_000, bots, 100)).toBe(3);
  });

  it("counts the characters of a text, spaces between words included", () => {
    // "the cat sat" = 3 + 3 + 3 letters + 2 spaces
    expect(raceLength(["the", "cat", "sat"])).toBe(11);
    expect(raceLength([])).toBe(0);
  });
});

describe("Bot Race: the text", () => {
  const QUOTES = [
    { id: "a", text: "It was the best of times, it was the worst of times.", length: "short" },
    { id: "b", text: "Call me Ishmael. Some years ago, never mind how long.", length: "medium" },
    { id: "c", text: "A very long passage that must never be picked for a race.", length: "long" },
    { id: "d", text: "An epic passage that must never be picked for a race either.", length: "epic" },
  ];
  const everything: RaceTextInput = {
    quotes: QUOTES,
    words: ["sad", "dad", "lad", "ask", "all", "fall", "salad", "flask", "the"],
    letters: [..."abcdefghijklmnopqrstuvwxyz"],
    capitals: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
    symbols: [",", ".", "?", "!", "'", '"', ";", ":", "-"],
    learning: false,
  };

  it("is a short or medium quote, as written, for someone who knows the keyboard", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed++) {
      const race = raceText(everything, createRng(seed));
      seen.add(race.quoteId ?? "");
      expect(["a", "b"]).toContain(race.quoteId);
      expect(race.text).toBe(QUOTES.find((q) => q.id === race.quoteId)?.text);
    }
    expect(seen).toEqual(new Set(["a", "b"]));
  });

  it("takes out what was not taught yet: capitals and punctuation", () => {
    const race = raceText({ ...everything, capitals: [], symbols: [] }, createRng(1));
    expect(race.text).toMatch(/^[a-z ]+$/);
    expect(["it was the best of times it was the worst of times", "call me ishmael some years ago never mind how long"]).toContain(race.text);
  });

  it("keeps the marks that were taught", () => {
    const race = raceText({ ...everything, capitals: [], symbols: [",", "."] }, createRng(1));
    expect(race.text).toMatch(/^[a-z,. ]+$/);
    expect(race.text).toMatch(/[,.]/);
  });

  it("builds a run of known words for a learner who is still on the letters", () => {
    const letters = [..."asdfjkl"];
    const race = raceText({ ...everything, letters, capitals: [], symbols: [";"], learning: true }, createRng(2));
    expect(race.quoteId).toBeNull();
    expect(race.text).toMatch(/^[asdfjkl ]+$/);
    expect(race.text.split(" ").length).toBeGreaterThanOrEqual(12);
    expect(race.text).not.toContain("the");
  });

  it("makes up letter groups when no word fits", () => {
    const race = raceText({ ...everything, letters: ["f", "j"], capitals: [], symbols: [], learning: true }, createRng(2));
    expect(race.text).toMatch(/^[fj ]+$/);
    expect(race.text.split(" ").length).toBeGreaterThanOrEqual(12);
  });

  it("falls back to words when the quotes could not be loaded", () => {
    const race = raceText({ ...everything, quotes: [] }, createRng(2));
    expect(race.quoteId).toBeNull();
    expect(race.text.split(" ").length).toBeGreaterThanOrEqual(12);
  });

  it("gives the same text for the same seed", () => {
    expect(raceText(everything, createRng(5))).toEqual(raceText(everything, createRng(5)));
  });
});
