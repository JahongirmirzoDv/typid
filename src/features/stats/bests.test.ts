import { describe, expect, it } from "vitest";
import type { ResultRow } from "@/store/db";
import { BEST_MODES, isStandardMode, personalBests } from "./bests";

let seq = 0;
function row(patch: Partial<ResultRow>): ResultRow {
  seq++;
  return {
    id: `r${seq}`,
    at: seq,
    kind: "test",
    mode: "time-30",
    wpm: 40,
    raw: 42,
    accuracy: 96,
    consistency: 70,
    durationMs: 30_000,
    chars: [100, 4, 0, 0],
    updatedAt: seq,
    ...patch,
  };
}

const EASY = { tier: "200", punctuation: false, numbers: false, difficulty: "normal" };
const HARD = { tier: "10k", punctuation: true, numbers: true, difficulty: "normal" };

/** The table's rows for one standard mode. */
const of = (table: ReturnType<typeof personalBests>, mode: string) => table.filter((r) => r.mode === mode);

describe("personalBests", () => {
  it("lists the nine standard modes in order, even with no results", () => {
    const table = personalBests([]);
    expect(table.map((r) => r.mode)).toEqual([
      "time-15",
      "time-30",
      "time-60",
      "time-120",
      "words-10",
      "words-25",
      "words-50",
      "words-100",
      "quote",
    ]);
    expect(table.every((r) => r.best === null && r.runs === 0 && r.settings === "")).toBe(true);
    expect(BEST_MODES).toHaveLength(9);
  });

  it("keeps the fastest finished test of each mode with its accuracy and date", () => {
    const table = personalBests([
      row({ mode: "time-30", wpm: 41, accuracy: 97, at: 100 }),
      row({ mode: "time-30", wpm: 55, accuracy: 93, at: 200 }),
      row({ mode: "time-30", wpm: 90, accuracy: 99, at: 300, failed: true }),
      row({ mode: "time-30", wpm: 80, at: 400, kind: "practice" }),
      row({ mode: "words-10", wpm: 62, accuracy: 100, at: 500 }),
    ]);
    const time30 = of(table, "time-30");
    expect(time30).toHaveLength(1);
    expect(time30[0].best).toEqual({ wpm: 55, accuracy: 93, at: 200 });
    expect(time30[0].runs).toBe(2);
    expect(of(table, "words-10")[0].best).toEqual({ wpm: 62, accuracy: 100, at: 500 });
    expect(of(table, "time-15")[0].best).toBeNull();
  });

  // The fault this was written for: one best shared by the 200 easiest words and the big list with punctuation and numbers.
  it("keeps a best of its own for each set of settings, and says which settings it belongs to", () => {
    const table = personalBests([
      row({ mode: "time-30", wpm: 70, accuracy: 98, at: 100, info: EASY }),
      row({ mode: "time-30", wpm: 64, accuracy: 97, at: 200, info: EASY }),
      row({ mode: "time-30", wpm: 38, accuracy: 91, at: 300, info: HARD }),
      row({ mode: "time-30", wpm: 41, accuracy: 90, at: 400, info: HARD }),
      row({ mode: "time-30", wpm: 35, accuracy: 99, at: 500, info: HARD }),
    ]);
    expect(of(table, "time-30")).toEqual([
      { id: "time-30 top 200", mode: "time-30", label: "time 30", settings: "top 200", best: { wpm: 70, accuracy: 98, at: 100 }, runs: 2 },
      {
        id: "time-30 top 10,000 · punctuation · numbers",
        mode: "time-30",
        label: "time 30",
        settings: "top 10,000 · punctuation · numbers",
        best: { wpm: 41, accuracy: 90, at: 400 },
        runs: 3,
      },
    ]);
    // Nine modes, one of them with two rows.
    expect(table).toHaveLength(10);
    expect(new Set(table.map((r) => r.id)).size).toBe(10);
  });

  it("keeps the difficulty apart too", () => {
    const table = personalBests([
      row({ mode: "words-25", wpm: 60, at: 1, info: EASY }),
      row({ mode: "words-25", wpm: 45, at: 2, info: { ...EASY, difficulty: "master" } }),
    ]);
    expect(of(table, "words-25").map((r) => [r.settings, r.best?.wpm])).toEqual([
      ["top 200", 60],
      ["top 200 · master", 45],
    ]);
  });

  it("counts a result saved before a setting was kept as taken with the default", () => {
    const table = personalBests([
      row({ mode: "time-60", wpm: 50, at: 1 }),
      row({ mode: "time-60", wpm: 58, at: 2, info: EASY }),
      row({ mode: "time-60", wpm: 44, at: 3, info: { tier: "200" } }),
    ]);
    expect(of(table, "time-60").map((r) => [r.settings, r.best?.wpm, r.runs])).toEqual([["top 200", 58, 3]]);
  });

  it("lists a mode's settings from the easiest to the hardest", () => {
    const withInfo = (info: ResultRow["info"]) => row({ mode: "time-15", info });
    const table = personalBests([
      withInfo({ ...EASY, difficulty: "master" }),
      withInfo({ ...EASY, tier: "5k" }),
      withInfo({ ...EASY, punctuation: true, numbers: true }),
      withInfo({ ...EASY, numbers: true }),
      withInfo({ ...EASY, difficulty: "expert" }),
      withInfo({ ...EASY, tier: "1k" }),
      withInfo({ ...EASY, punctuation: true }),
      withInfo(EASY),
    ]);
    expect(of(table, "time-15").map((r) => r.settings)).toEqual([
      "top 200",
      "top 200 · expert",
      "top 200 · master",
      "top 200 · numbers",
      "top 200 · punctuation",
      "top 200 · punctuation · numbers",
      "top 1,000",
      "top 5,000",
    ]);
  });

  it("keeps a best for each length of quote, whichever way the quote was picked", () => {
    const table = personalBests([
      row({ mode: "quote-short", wpm: 48, accuracy: 95, at: 1, info: { difficulty: "normal", quoteLength: "short" } }),
      row({ mode: "quote-all", wpm: 52, accuracy: 96, at: 2, info: { difficulty: "normal", quoteLength: "short" } }),
      row({ mode: "quote-long", wpm: 44, accuracy: 97, at: 3, info: { difficulty: "normal", quoteLength: "long" } }),
      row({ mode: "quote-all", wpm: 40, accuracy: 94, at: 4, info: { difficulty: "normal", quoteLength: "epic" } }),
    ]);
    expect(of(table, "quote").map((r) => [r.label, r.settings, r.best?.wpm, r.runs])).toEqual([
      ["quotes", "short", 52, 2],
      ["quotes", "long", 44, 1],
      ["quotes", "epic", 40, 1],
    ]);
  });

  it("reads the length of an older quote result from its mode, and keeps those of any length together, last", () => {
    const table = personalBests([
      row({ mode: "quote-all", wpm: 50, at: 1, info: { quoteId: "a" } }),
      row({ mode: "quote-all", wpm: 47, at: 2, info: { quoteId: "b" } }),
      row({ mode: "quote-medium", wpm: 51, at: 3, info: { quoteId: "c" } }),
      row({ mode: "quote-all", wpm: 49, at: 4, info: { quoteId: "d", quoteLength: "medium" } }),
    ]);
    expect(of(table, "quote").map((r) => [r.settings, r.best?.wpm, r.runs])).toEqual([
      ["medium", 51, 2],
      ["any length", 50, 2],
    ]);
  });

  it("keeps the first of two equal bests", () => {
    const table = personalBests([
      row({ mode: "time-60", wpm: 70, accuracy: 90, at: 50 }),
      row({ mode: "time-60", wpm: 70, accuracy: 99, at: 10 }),
    ]);
    expect(of(table, "time-60")[0].best).toEqual({ wpm: 70, accuracy: 99, at: 10 });
  });

  it("leaves out free typing, the learner's own text and odd lengths", () => {
    const table = personalBests([
      row({ mode: "zen", wpm: 120 }),
      row({ mode: "custom", wpm: 130 }),
      row({ mode: "time-45", wpm: 140 }),
      row({ mode: "placement-30", wpm: 150, info: { tier: "200", placement: true } }),
    ]);
    expect(table).toHaveLength(9);
    expect(table.every((r) => r.best === null)).toBe(true);
  });
});

describe("isStandardMode", () => {
  it("is true for time, words and quote tests only", () => {
    expect(isStandardMode("time-30")).toBe(true);
    expect(isStandardMode("words-100")).toBe(true);
    expect(isStandardMode("quote-epic")).toBe(true);
    expect(isStandardMode("zen")).toBe(false);
    expect(isStandardMode("custom")).toBe(false);
    expect(isStandardMode("time-45")).toBe(false);
  });
});
