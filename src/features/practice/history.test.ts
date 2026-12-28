import { describe, expect, it } from "vitest";
import { bestWpm, isFreeWriting, usualWpm } from "./history";

const row = (wpm: number, kind = "practice", failed = false) => ({ wpm, kind, failed });

describe("usualWpm", () => {
  it("is the middle speed of the latest finished tests and practice runs", () => {
    // 30, 40, 50: the middle one
    expect(usualWpm([row(40), row(30, "test"), row(50)])).toBe(40);
    // 30, 40, 50, 60: halfway between the two middle ones
    expect(usualWpm([row(60), row(30), row(50), row(40)])).toBe(45);
  });

  it("is not thrown off by one freak run", () => {
    expect(usualWpm([row(42), row(900), row(38), row(40)])).toBe(41);
  });

  it("leaves out failed runs, lessons, games and empty runs", () => {
    expect(usualWpm([row(90, "practice", true), row(20, "lesson"), row(15, "game"), row(0), row(44)])).toBe(44);
  });

  it("leaves out writing without a text: thinking takes time that copying does not", () => {
    const writing = (mode: string, wpm: number) => ({ ...row(wpm, mode === "zen" ? "test" : "practice"), mode });
    expect(usualWpm([writing("practice-your-words", 12), writing("zen", 15), { ...row(44), mode: "practice-sprint" }])).toBe(44);
    expect(usualWpm([writing("practice-your-words", 12)])).toBeNull();
    expect(["zen", "practice-your-words"].map(isFreeWriting)).toEqual([true, true]);
    expect(["time-30", "practice-own-text", "your-words"].map(isFreeWriting)).toEqual([false, false, false]);
  });

  it("looks at the latest ten only", () => {
    // Newest first: ten runs at 50, then older ones at 20.
    const rows = [...Array.from({ length: 10 }, () => row(50)), ...Array.from({ length: 30 }, () => row(20))];
    expect(usualWpm(rows)).toBe(50);
  });

  it("is null before the first run", () => {
    expect(usualWpm([])).toBeNull();
    expect(usualWpm([row(30, "lesson")])).toBeNull();
  });
});

describe("bestWpm", () => {
  const rows = [
    { wpm: 50, info: { words: 25 } },
    { wpm: 64, info: { words: 50 } },
    { wpm: 99, info: { words: 50 }, failed: true },
    { wpm: 58, info: { words: 50 } },
    { wpm: 70 },
  ];

  it("is the fastest finished run", () => {
    expect(bestWpm(rows)).toBe(70);
  });

  it("can keep to runs made with the same options", () => {
    expect(bestWpm(rows, { words: 50 })).toBe(64);
    expect(bestWpm(rows, { words: 25 })).toBe(50);
    expect(bestWpm(rows, { words: 100 })).toBeNull();
  });

  it("is null when there is nothing to beat", () => {
    expect(bestWpm([])).toBeNull();
  });
});
