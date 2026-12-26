import { describe, expect, it } from "vitest";
import { unitMeta } from "@/content/curriculum";
import { ALPHABET_CHECKPOINT, STARTER_ENTRIES, bestByMode, showsEverything } from "./hub";
import { getMode } from "./modes";

describe("the hub for beginners", () => {
  it("shows everything from the alphabet checkpoint of the course", () => {
    expect(unitMeta(ALPHABET_CHECKPOINT)?.title).toBe("Alphabet checkpoint");
    expect(unitMeta(ALPHABET_CHECKPOINT)?.stage).toBe("bottom");
  });

  it("shows four things until then", () => {
    expect(STARTER_ENTRIES.map((e) => e.title)).toEqual(["Recall", "Weak keys", "Words from keys I know", "Test"]);
    expect(STARTER_ENTRIES.map((e) => e.href)).toEqual(["/recall/", "/trainer/", "/practice/known-keys/", "/"]);
    // The one that is a practice mode really exists.
    expect(getMode("known-keys")).toBeDefined();
  });

  it("shows everything after the checkpoint, or when the switch is on", () => {
    const fresh = { completed: [] as string[], profile: null, showAll: false };
    expect(showsEverything(fresh)).toBe(false);
    expect(showsEverything({ ...fresh, completed: ["home-fj", "top-checkpoint"] })).toBe(false);
    expect(showsEverything({ ...fresh, completed: ["home-fj", ALPHABET_CHECKPOINT] })).toBe(true);
    expect(showsEverything({ ...fresh, showAll: true })).toBe(true);
  });

  it("does not hold back someone who already touch types", () => {
    expect(showsEverything({ completed: [], profile: "experienced", showAll: false })).toBe(true);
    expect(showsEverything({ completed: [], profile: "relearner", showAll: false })).toBe(false);
    expect(showsEverything({ completed: [], profile: "new", showAll: false })).toBe(false);
  });
});

describe("bestByMode", () => {
  it("keeps the fastest finished run of each mode", () => {
    expect(
      bestByMode([
        { mode: "practice-sprint", wpm: 40 },
        { mode: "practice-sprint", wpm: 55.4 },
        { mode: "practice-sprint", wpm: 90, failed: true },
        { mode: "trainer", wpm: 31 },
      ]),
    ).toEqual({ "practice-sprint": 55.4, trainer: 31 });
    expect(bestByMode([])).toEqual({});
  });
});
