import { describe, expect, it } from "vitest";
import { DEFAULT_PROGRESS, mergeLesson, mergeUnit, sanitizeProgress } from "./progress";

describe("mergeUnit", () => {
  it("creates a unit's progress from its first result", () => {
    expect(mergeUnit(undefined, { stars: 2, checkPassed: true, accuracy: 96, wpm: 18, at: 1000 })).toEqual({
      stars: 2,
      checkPassed: true,
      bestAccuracy: 96,
      bestWpm: 18,
      attempts: 1,
      completedAt: 1000,
    });
  });

  it("keeps the best stars, accuracy and speed across attempts", () => {
    const first = mergeUnit(undefined, { stars: 3, checkPassed: true, accuracy: 99, wpm: 20, at: 1000 });
    const second = mergeUnit(first, { stars: 1, checkPassed: false, accuracy: 91, wpm: 25, at: 2000 });
    expect(second).toEqual({
      stars: 3,
      checkPassed: true,
      bestAccuracy: 99,
      bestWpm: 25,
      attempts: 2,
      completedAt: 1000,
    });
  });

  it("is not complete until the key check has been passed", () => {
    const tried = mergeUnit(undefined, { stars: 0, checkPassed: false, accuracy: 80, wpm: 9, at: 1000 });
    expect(tried.completedAt).toBeNull();
    expect(mergeUnit(tried, { stars: 1, checkPassed: true, accuracy: 92, wpm: 9, at: 5000 }).completedAt).toBe(5000);
  });
});

describe("mergeLesson", () => {
  it("marks a lesson done and remembers its best numbers", () => {
    const a = mergeLesson(undefined, { accuracy: 90, wpm: 12, at: 1000 });
    expect(a).toEqual({ done: true, accuracy: 90, wpm: 12, at: 1000 });
    expect(mergeLesson(a, { accuracy: 85, wpm: 15, at: 2000 })).toEqual({ done: true, accuracy: 90, wpm: 15, at: 2000 });
  });
});

describe("sanitizeProgress", () => {
  it("returns a fresh start for missing or broken input", () => {
    expect(sanitizeProgress(null)).toEqual(DEFAULT_PROGRESS);
    expect(sanitizeProgress(42)).toEqual(DEFAULT_PROGRESS);
  });

  it("keeps valid saved progress and drops unknown keys", () => {
    const saved = { xp: 420, profile: "relearner", units: { "home-fj": { stars: 2 } }, nonsense: true };
    const p = sanitizeProgress(saved) as unknown as Record<string, unknown>;
    expect(p.xp).toBe(420);
    expect(p.profile).toBe("relearner");
    expect(p.units).toEqual({ "home-fj": { stars: 2 } });
    expect("nonsense" in p).toBe(false);
  });

  it("rejects an unknown profile and a streak of the wrong shape", () => {
    const p = sanitizeProgress({ profile: "wizard", streak: "long" });
    expect(p.profile).toBeNull();
    expect(p.streak).toEqual(DEFAULT_PROGRESS.streak);
  });
});
