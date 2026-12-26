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

describe("personalBests", () => {
  it("lists the nine standard modes in order, even with no results", () => {
    const table = personalBests([]);
    expect(table.map((r) => r.id)).toEqual([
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
    expect(table.every((r) => r.best === null && r.runs === 0)).toBe(true);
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
    const time30 = table.find((r) => r.id === "time-30");
    expect(time30?.best).toEqual({ wpm: 55, accuracy: 93, at: 200 });
    expect(time30?.runs).toBe(2);
    expect(table.find((r) => r.id === "words-10")?.best).toEqual({ wpm: 62, accuracy: 100, at: 500 });
    expect(table.find((r) => r.id === "time-15")?.best).toBeNull();
  });

  it("puts every quote length in one row", () => {
    const table = personalBests([
      row({ mode: "quote-short", wpm: 48, accuracy: 95, at: 1 }),
      row({ mode: "quote-long", wpm: 52, accuracy: 96, at: 2 }),
      row({ mode: "quote-all", wpm: 50, accuracy: 97, at: 3 }),
    ]);
    const quote = table.find((r) => r.id === "quote");
    expect(quote?.best).toEqual({ wpm: 52, accuracy: 96, at: 2 });
    expect(quote?.runs).toBe(3);
  });

  it("keeps the first of two equal bests", () => {
    const table = personalBests([
      row({ mode: "time-60", wpm: 70, accuracy: 90, at: 50 }),
      row({ mode: "time-60", wpm: 70, accuracy: 99, at: 10 }),
    ]);
    expect(table.find((r) => r.id === "time-60")?.best).toEqual({ wpm: 70, accuracy: 99, at: 10 });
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
