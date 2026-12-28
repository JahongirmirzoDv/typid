import { describe, expect, it } from "vitest";
import type { DemoBeat } from "@/content/vim/types";
import { holdMs, playbackOf, readingMs, stepBack, stepForward } from "./playback";

const BEATS: DemoBeat[] = [
  { keys: "ciw", say: "The word is gone, and now you can type." },
  { keys: "old", say: "The new word." },
  { keys: "<Esc>", say: "Back to Normal mode." },
];
const playback = playbackOf("a re▮d chair", BEATS);
const { frames } = playback;

describe("playbackOf", () => {
  it("has a picture before the first key, one for each beat and one after each key", () => {
    // 1, then 1 + 3, 1 + 3 and 1 + 1.
    expect(frames).toHaveLength(11);
    expect(frames[0]).toMatchObject({ beat: -1, pressed: 0 });
    expect(frames[4]).toMatchObject({ beat: 0, pressed: 3 });
    expect(frames[4].state).toMatchObject({ lines: ["a  chair"], mode: "insert" });
    expect(frames.at(-1)?.state).toMatchObject({ lines: ["a old chair"], mode: "normal" });
    expect(playback.beats[1].start.mode).toBe("insert");
  });
  it("begins after the keys that were pressed before", () => {
    expect(playbackOf("▮one two", [{ keys: "u", say: "" }], "dw").frames[0].state.lines).toEqual(["two"]);
  });
});

describe("holdMs", () => {
  it("gives each caption the time to read it", () => {
    const beat = frames.map((f, i) => (f.beat === 0 ? holdMs(playback, i, BEATS) : 0)).reduce((a, b) => a + b);
    expect(beat).toBe(readingMs(BEATS[0].say));
  });
  it("types faster than it commands", () => {
    expect(holdMs(playback, 6, BEATS)).toBeLessThan(holdMs(playback, 2, BEATS));
  });
});

describe("stepping", () => {
  it("goes by whole beats", () => {
    expect(stepForward(frames, 0)).toBe(4);
    expect(stepForward(frames, 2)).toBe(4);
    expect(stepForward(frames, 4)).toBe(8);
    expect(stepForward(frames, 10)).toBe(10);
    expect(stepBack(frames, 10)).toBe(8);
    expect(stepBack(frames, 6)).toBe(4);
    expect(stepBack(frames, 2)).toBe(0);
    expect(stepBack(frames, 0)).toBe(0);
  });
});
