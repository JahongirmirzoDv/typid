import { describe, expect, it } from "vitest";
import { DEFAULT_PROGRESS, mergeLesson, mergeUnit, sanitizeProgress, type Progress } from "./progress";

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

  it("gives back everything the site can save, unchanged", () => {
    const saved: Progress = {
      profile: "experienced",
      onboardedAt: 1_760_000_000_000,
      placementWpm: 41.27,
      units: {
        "home-fj": { stars: 3, checkPassed: true, bestAccuracy: 98.61, bestWpm: 23.4, attempts: 7, completedAt: 1_760_000_500_000 },
        "home-dk": { stars: 0, checkPassed: false, bestAccuracy: 0, bestWpm: 0, attempts: 1, completedAt: null },
      },
      lessons: { "home-fj.1": { done: true, accuracy: 100, wpm: 0, at: 1_760_000_400_000 } },
      xp: 48_210,
      streak: { current: 12, best: 40, lastDay: "2026-12-27", freezes: 2 },
      badges: { "speed-20": 1_760_000_600_000, "accuracy-100": 1_760_000_600_001 },
      firstSeenAt: 1_759_999_000_000,
      lastBackupAt: null,
      certificateName: "Zoë O’Brien-Nakamura 🙂",
    };
    expect(sanitizeProgress(saved)).toEqual(saved);
    // As it comes back from the browser's storage, from a backup file and from another device.
    expect(sanitizeProgress(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(sanitizeProgress(DEFAULT_PROGRESS)).toEqual(DEFAULT_PROGRESS);
  });

  it("keeps older data that lacks a field, fills the field in, and drops unknown keys", () => {
    const saved = {
      xp: 420,
      profile: "relearner",
      units: { "home-fj": { stars: 2, checkPassed: true } },
      lessons: { "home-fj.1": { done: true } },
      streak: { current: 3, lastDay: "2026-12-27" },
      nonsense: true,
    };
    const p = sanitizeProgress(saved) as unknown as Record<string, unknown>;
    expect(p.xp).toBe(420);
    expect(p.profile).toBe("relearner");
    expect(p.units).toEqual({
      "home-fj": { stars: 2, checkPassed: true, bestAccuracy: 0, bestWpm: 0, attempts: 0, completedAt: null },
    });
    expect(p.lessons).toEqual({ "home-fj.1": { done: true, accuracy: 0, wpm: 0, at: 0 } });
    expect(p.streak).toEqual({ current: 3, best: 0, lastDay: "2026-12-27", freezes: 0 });
    expect(p.badges).toEqual({});
    expect("nonsense" in p).toBe(false);
  });

  it("rejects an unknown profile and a streak of the wrong shape", () => {
    const p = sanitizeProgress({ profile: "wizard", streak: "long" });
    expect(p.profile).toBeNull();
    expect(p.streak).toEqual(DEFAULT_PROGRESS.streak);
  });

  it("brings absurd numbers down to the most there can be", () => {
    const p = sanitizeProgress({
      xp: 1e300,
      placementWpm: 1e12,
      units: { "home-fj": { stars: 9, checkPassed: true, bestAccuracy: 1e6, bestWpm: 1e40, attempts: 1e300, completedAt: 5 } },
      lessons: { "home-fj.1": { done: true, accuracy: 400, wpm: 4000, at: 5 } },
      streak: { current: 1e300, best: 1e300, lastDay: "2026-12-27", freezes: 50 },
    });
    expect(p.xp).toBe(1e9);
    expect(p.placementWpm).toBe(1000);
    expect(p.units["home-fj"]).toMatchObject({ stars: 3, bestAccuracy: 100, bestWpm: 1000 });
    expect(p.units["home-fj"].attempts).toBeLessThanOrEqual(1e9);
    expect(p.lessons["home-fj.1"]).toMatchObject({ accuracy: 100, wpm: 1000 });
    expect(p.streak.current).toBeLessThan(1e6);
    expect(p.streak.best).toBeLessThan(1e6);
    expect(p.streak.freezes).toBe(2);
  });

  it("takes a negative number, or something that is not one, for nothing", () => {
    for (const bad of [-5, Number.NaN, Number.POSITIVE_INFINITY, "12", null, {}, [7]]) {
      const p = sanitizeProgress({
        xp: bad,
        onboardedAt: bad,
        placementWpm: bad,
        firstSeenAt: bad,
        lastBackupAt: bad,
        units: { "home-fj": { stars: bad, checkPassed: "yes", bestAccuracy: bad, bestWpm: bad, attempts: bad, completedAt: bad } },
        lessons: { "home-fj.1": { done: 1, accuracy: bad, wpm: bad, at: bad } },
        streak: { current: bad, best: bad, lastDay: bad, freezes: bad },
        badges: { "speed-20": bad },
        certificateName: bad === "12" ? null : bad,
      });
      expect(p, String(bad)).toEqual({
        ...DEFAULT_PROGRESS,
        units: { "home-fj": { stars: 0, checkPassed: false, bestAccuracy: 0, bestWpm: 0, attempts: 0, completedAt: null } },
        lessons: { "home-fj.1": { done: false, accuracy: 0, wpm: 0, at: 0 } },
      });
    }
  });

  // The pages write such times out as dates, and a date a browser cannot hold throws.
  it("keeps only times that can be shown as a date", () => {
    const p = sanitizeProgress({
      onboardedAt: 1e300,
      lastBackupAt: 9e15,
      firstSeenAt: 8.64e15,
      units: { "home-fj": { stars: 1, completedAt: 1e17 } },
      badges: { "speed-20": 1e300, "speed-30": 7 },
    });
    expect(p.onboardedAt).toBeNull();
    expect(p.lastBackupAt).toBeNull();
    expect(p.firstSeenAt).toBe(8.64e15);
    expect(p.units["home-fj"].completedAt).toBeNull();
    expect(p.badges).toEqual({ "speed-30": 7 });
  });

  it("keeps a last day of practice only when it is a day", () => {
    const lastDay = (value: unknown) => sanitizeProgress({ streak: { current: 3, best: 5, lastDay: value, freezes: 0 } }).streak.lastDay;
    expect(lastDay("2028-02-29")).toBe("2028-02-29");
    for (const bad of ["???", "2026-02-30", "2026-1-2", "", 20261227]) expect(lastDay(bad), String(bad)).toBeNull();
  });

  it("drops units, lessons and badges that are not what they should be, and keeps the rest", () => {
    const good = { stars: 1, checkPassed: true, bestAccuracy: 91, bestWpm: 9, attempts: 1, completedAt: 5 };
    const p = sanitizeProgress({
      units: { "home-fj": null, "home-dk": good, "home-sl": 3, "top-ei": ["x"], "top-ru": "done" },
      lessons: { "home-fj.1": null, "home-fj.2": { done: true, accuracy: 90, wpm: 9, at: 5 }, "home-fj.3": true },
      badges: { "speed-20": null, "speed-30": 6, "speed-40": {}, "speed-50": true },
    });
    expect(p.units).toEqual({ "home-dk": good });
    expect(p.lessons).toEqual({ "home-fj.2": { done: true, accuracy: 90, wpm: 9, at: 5 } });
    expect(p.badges).toEqual({ "speed-30": 6 });
    const lists = sanitizeProgress({ units: [good], lessons: [1], badges: [5] });
    expect(lists).toEqual(DEFAULT_PROGRESS);
  });

  it("takes no harm from ids that mean something to every object", () => {
    // Written as text: only so does "__proto__" become a field like any other, as it does in a file.
    const p = sanitizeProgress(
      JSON.parse(`{
        "units": { "__proto__": { "stars": 3, "checkPassed": true }, "constructor": { "stars": 3 }, "home-fj": { "stars": 1 } },
        "lessons": { "__proto__": { "done": true }, "toString": { "done": true } },
        "badges": { "__proto__": 5, "constructor": 5, "speed-20": 5 },
        "__proto__": { "xp": 77 }
      }`),
    );
    expect(Object.keys(p.units)).toEqual(["home-fj"]);
    expect(p.lessons).toEqual({});
    expect(Object.keys(p.badges)).toEqual(["speed-20"]);
    for (const map of [p, p.units, p.lessons, p.badges]) expect(Object.getPrototypeOf(map)).toBe(Object.prototype);
    expect((p.units as Record<string, unknown>).stars).toBeUndefined();
    expect(({} as Record<string, unknown>).stars).toBeUndefined();
    expect(p.xp).toBe(0);
  });

  it("cuts a name that is far too long", () => {
    expect(sanitizeProgress({ certificateName: "x".repeat(5000) }).certificateName).toBe("x".repeat(80));
    expect(sanitizeProgress({ certificateName: "x".repeat(80) }).certificateName).toBe("x".repeat(80));
    // An emoji is two units long: half of one is not a character.
    expect(sanitizeProgress({ certificateName: `${"x".repeat(79)}🙂` }).certificateName).toBe("x".repeat(79));
  });
});
