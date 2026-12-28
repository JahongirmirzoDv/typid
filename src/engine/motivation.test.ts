import { describe, expect, it } from "vitest";
import {
  countGoalDays,
  dayDiff,
  goalProgress,
  levelFor,
  liveStreak,
  nextStreak,
  xpForLevel,
  xpForRun,
  type Streak,
} from "./motivation";

const run = (over: Partial<Parameters<typeof xpForRun>[0]> = {}) =>
  xpForRun({ durationMs: 60_000, accuracy: 100, kind: "test", failed: false, ...over });

describe("xpForRun", () => {
  it("gives about 2 XP for every second of typing", () => {
    // 60 s × 2 = 120
    expect(run()).toBe(120);
    // 15 s × 2 = 30
    expect(run({ durationMs: 15_000 })).toBe(30);
  });

  it("stops counting after 5 minutes in one run", () => {
    // capped at 300 s × 2 = 600
    expect(run({ durationMs: 300_000 })).toBe(600);
    expect(run({ durationMs: 900_000 })).toBe(600);
  });

  it("gives full XP at 97% accuracy and above", () => {
    expect(run({ accuracy: 97 })).toBe(120);
    expect(run({ accuracy: 99.2 })).toBe(120);
  });

  it("gives nothing at 70% accuracy and below", () => {
    expect(run({ accuracy: 70 })).toBe(0);
    expect(run({ accuracy: 42 })).toBe(0);
  });

  it("scales in a straight line between 70% and 97%", () => {
    // (83.5 − 70) / 27 = 0.5 → 120 × 0.5 = 60
    expect(run({ accuracy: 83.5 })).toBe(60);
    // (88 − 70) / 27 = 0.6667 → 120 × 0.6667 = 80
    expect(run({ accuracy: 88 })).toBe(80);
  });

  it("adds a small bonus for lessons and recall", () => {
    // 120 × 1.2 = 144
    expect(run({ kind: "lesson" })).toBe(144);
    expect(run({ kind: "recall" })).toBe(144);
    expect(run({ kind: "practice" })).toBe(120);
    expect(run({ kind: "game" })).toBe(120);
  });

  it("gives Vim the same points for its time as any practice", () => {
    // 60 s × 2 = 120; nine of ten tasks done: (90 − 70) / 27 = 0.7407 → 120 × 0.7407 = 88.9
    expect(run({ kind: "vim" })).toBe(120);
    expect(run({ kind: "vim", accuracy: 90 })).toBe(89);
  });

  it("halves the XP of a failed run", () => {
    // 120 × 0.5 = 60
    expect(run({ failed: true })).toBe(60);
    // lesson: 120 × 1.2 × 0.5 = 72
    expect(run({ failed: true, kind: "lesson" })).toBe(72);
  });

  it("combines time, accuracy, bonus and failure", () => {
    // 30 s × 2 = 60; (88 − 70) / 27 = 0.6667; × 1.2 bonus; × 0.5 failed = 24
    expect(run({ durationMs: 30_000, accuracy: 88, kind: "recall", failed: true })).toBe(24);
  });

  it("never returns a negative or broken number", () => {
    expect(run({ durationMs: -5 })).toBe(0);
    expect(run({ durationMs: Number.NaN })).toBe(0);
    expect(run({ accuracy: Number.NaN })).toBe(0);
  });
});

describe("levelFor", () => {
  it("starts at level 1 with 100 XP to go", () => {
    expect(levelFor(0)).toEqual({ level: 1, into: 0, needed: 100 });
    expect(levelFor(99)).toEqual({ level: 1, into: 99, needed: 100 });
  });

  it("makes each level cost 100 more than the one before", () => {
    // level 2 starts at 100 and costs 200
    expect(levelFor(100)).toEqual({ level: 2, into: 0, needed: 200 });
    expect(levelFor(250)).toEqual({ level: 2, into: 150, needed: 200 });
    // level 3 starts at 100 + 200 = 300 and costs 300
    expect(levelFor(300)).toEqual({ level: 3, into: 0, needed: 300 });
    // level 4 starts at 600
    expect(levelFor(599)).toEqual({ level: 3, into: 299, needed: 300 });
    expect(levelFor(600)).toEqual({ level: 4, into: 0, needed: 400 });
  });

  it("stays exact for large totals", () => {
    // level 100 starts at 100 × (99 × 100 / 2) = 495 000
    expect(levelFor(494_999)).toEqual({ level: 99, into: 9899, needed: 9900 });
    expect(levelFor(495_000)).toEqual({ level: 100, into: 0, needed: 10_000 });
  });

  it("treats broken totals as zero", () => {
    expect(levelFor(-40)).toEqual({ level: 1, into: 0, needed: 100 });
    expect(levelFor(Number.NaN)).toEqual({ level: 1, into: 0, needed: 100 });
  });

  // Past about 1e33 points a level more or less is lost in rounding, and a loop that counts levels never ends.
  it("ends for any number of points, however absurd", () => {
    // n × (n − 1) ≤ 1e9 / 50 = 20 000 000 gives n = 4472: 4472 × 4471 = 19 994 312, and 4473 × 4472 = 20 003 256.
    // Level 4472 starts at 50 × 19 994 312 = 999 715 600, so 1e9 is 284 400 into it, and it takes 447 200.
    const most = { level: 4472, into: 284_400, needed: 447_200 };
    expect(levelFor(1e9)).toEqual(most);
    for (const xp of [1e9 + 1, 1e35, 1e300, Number.MAX_VALUE]) expect(levelFor(xp)).toEqual(most);
  });

  it("agrees with xpForLevel", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(5)).toBe(1000); // 100 + 200 + 300 + 400
    for (let level = 1; level <= 60; level++) {
      expect(levelFor(xpForLevel(level))).toEqual({ level, into: 0, needed: 100 * level });
    }
  });
});

describe("dayDiff", () => {
  it("counts whole days between two dates", () => {
    expect(dayDiff("2026-03-10", "2026-03-10")).toBe(0);
    expect(dayDiff("2026-03-10", "2026-03-11")).toBe(1);
    expect(dayDiff("2026-03-11", "2026-03-10")).toBe(-1);
  });

  it("crosses months, years and leap days", () => {
    expect(dayDiff("2026-01-31", "2026-02-01")).toBe(1);
    expect(dayDiff("2026-12-31", "2027-01-01")).toBe(1);
    // 2028 is a leap year: 28 Feb → 1 Mar is 2 days
    expect(dayDiff("2028-02-28", "2028-03-01")).toBe(2);
    expect(dayDiff("2027-02-28", "2027-03-01")).toBe(1);
  });

  it("is not thrown off by clock changes, because it works in UTC", () => {
    // Days around the usual daylight-saving switches are still one apart.
    expect(dayDiff("2026-03-28", "2026-03-29")).toBe(1);
    expect(dayDiff("2026-03-29", "2026-03-30")).toBe(1);
    expect(dayDiff("2026-10-25", "2026-10-26")).toBe(1);
  });

  it("returns NaN for something that is not a date", () => {
    expect(dayDiff("yesterday", "2026-03-10")).toBeNaN();
    expect(dayDiff("2026-02-30", "2026-03-10")).toBeNaN();
  });
});

const fresh: Streak = { current: 0, best: 0, lastDay: null, freezes: 0 };

describe("nextStreak", () => {
  it("starts at 1 on the first day of practice", () => {
    expect(nextStreak(fresh, "2026-03-10")).toEqual({ current: 1, best: 1, lastDay: "2026-03-10", freezes: 0 });
  });

  it("adds one on the day after the last practice", () => {
    const s: Streak = { current: 3, best: 5, lastDay: "2026-03-10", freezes: 0 };
    expect(nextStreak(s, "2026-03-11")).toEqual({ current: 4, best: 5, lastDay: "2026-03-11", freezes: 0 });
  });

  it("changes nothing for more practice on the same day", () => {
    const s: Streak = { current: 3, best: 5, lastDay: "2026-03-10", freezes: 1 };
    expect(nextStreak(s, "2026-03-10")).toEqual(s);
  });

  it("raises the best streak when the current one passes it", () => {
    const s: Streak = { current: 5, best: 5, lastDay: "2026-03-10", freezes: 0 };
    expect(nextStreak(s, "2026-03-11").best).toBe(6);
  });

  it("forgives one missed day by using up a freeze", () => {
    const s: Streak = { current: 4, best: 4, lastDay: "2026-03-10", freezes: 1 };
    // the 11th was missed; practising on the 12th keeps the streak going
    expect(nextStreak(s, "2026-03-12")).toEqual({ current: 5, best: 5, lastDay: "2026-03-12", freezes: 0 });
  });

  it("restarts at 1 after one missed day when no freeze is held", () => {
    const s: Streak = { current: 4, best: 9, lastDay: "2026-03-10", freezes: 0 };
    expect(nextStreak(s, "2026-03-12")).toEqual({ current: 1, best: 9, lastDay: "2026-03-12", freezes: 0 });
  });

  it("restarts at 1 after two or more missed days, and keeps the freezes for later", () => {
    const s: Streak = { current: 12, best: 12, lastDay: "2026-03-10", freezes: 2 };
    expect(nextStreak(s, "2026-03-13")).toEqual({ current: 1, best: 12, lastDay: "2026-03-13", freezes: 2 });
  });

  it("earns a freeze at every 7th day of a streak", () => {
    const s: Streak = { current: 6, best: 6, lastDay: "2026-03-10", freezes: 0 };
    expect(nextStreak(s, "2026-03-11")).toEqual({ current: 7, best: 7, lastDay: "2026-03-11", freezes: 1 });
    const t: Streak = { current: 13, best: 13, lastDay: "2026-03-10", freezes: 1 };
    expect(nextStreak(t, "2026-03-11").freezes).toBe(2);
    // day 8 earns nothing
    const u: Streak = { current: 7, best: 7, lastDay: "2026-03-10", freezes: 1 };
    expect(nextStreak(u, "2026-03-11").freezes).toBe(1);
  });

  it("never holds more than 2 freezes", () => {
    const s: Streak = { current: 20, best: 20, lastDay: "2026-03-10", freezes: 2 };
    expect(nextStreak(s, "2026-03-11")).toEqual({ current: 21, best: 21, lastDay: "2026-03-11", freezes: 2 });
  });

  it("can spend a freeze and earn one back on the same day", () => {
    const s: Streak = { current: 6, best: 6, lastDay: "2026-03-10", freezes: 1 };
    // missed the 11th (freeze used: 1 → 0); the 12th is day 7 (freeze earned: 0 → 1)
    expect(nextStreak(s, "2026-03-12")).toEqual({ current: 7, best: 7, lastDay: "2026-03-12", freezes: 1 });
  });

  it("builds a streak across a month end, one day at a time", () => {
    let s = fresh;
    for (const day of ["2026-02-26", "2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]) s = nextStreak(s, day);
    expect(s).toEqual({ current: 5, best: 5, lastDay: "2026-03-02", freezes: 0 });
  });

  it("changes nothing when the day is earlier than the last one (the clock was moved back)", () => {
    const s: Streak = { current: 3, best: 5, lastDay: "2026-03-10", freezes: 1 };
    expect(nextStreak(s, "2026-03-08")).toEqual(s);
  });

  it("changes nothing when the day is not a date", () => {
    const s: Streak = { current: 3, best: 5, lastDay: "2026-03-10", freezes: 1 };
    expect(nextStreak(s, "soon")).toEqual(s);
  });

  it("restarts when the stored last day is unreadable", () => {
    const s: Streak = { current: 3, best: 5, lastDay: "???", freezes: 0 };
    expect(nextStreak(s, "2026-03-10")).toEqual({ current: 1, best: 5, lastDay: "2026-03-10", freezes: 0 });
  });

  it("does not change the streak it was given", () => {
    const s: Streak = { current: 3, best: 5, lastDay: "2026-03-10", freezes: 0 };
    nextStreak(s, "2026-03-11");
    expect(s).toEqual({ current: 3, best: 5, lastDay: "2026-03-10", freezes: 0 });
  });
});

describe("liveStreak", () => {
  const s: Streak = { current: 4, best: 9, lastDay: "2026-03-10", freezes: 0 };

  it("is the current streak on the last practice day and the day after", () => {
    expect(liveStreak(s, "2026-03-10")).toBe(4);
    expect(liveStreak(s, "2026-03-11")).toBe(4);
  });

  it("is 0 once a day has been missed with no freeze", () => {
    expect(liveStreak(s, "2026-03-12")).toBe(0);
  });

  it("holds through one missed day when a freeze is held", () => {
    expect(liveStreak({ ...s, freezes: 1 }, "2026-03-12")).toBe(4);
    expect(liveStreak({ ...s, freezes: 2 }, "2026-03-13")).toBe(0);
  });

  it("is 0 before any practice", () => {
    expect(liveStreak(fresh, "2026-03-10")).toBe(0);
  });
});

describe("goalProgress", () => {
  it("is the share of the daily goal done, from 0 to 1", () => {
    expect(goalProgress(0, 10)).toBe(0);
    // 3 of 10 minutes
    expect(goalProgress(180_000, 10)).toBeCloseTo(0.3, 10);
    expect(goalProgress(600_000, 10)).toBe(1);
  });

  it("stops at 1 when the goal is passed", () => {
    expect(goalProgress(1_500_000, 10)).toBe(1);
  });

  it("is 0 when there is no usable goal", () => {
    expect(goalProgress(600_000, 0)).toBe(0);
    expect(goalProgress(600_000, -5)).toBe(0);
    expect(goalProgress(Number.NaN, 10)).toBe(0);
  });
});

describe("countGoalDays", () => {
  it("counts the days on which the goal was reached", () => {
    const days = [{ activeMs: 600_000 }, { activeMs: 599_999 }, { activeMs: 1_200_000 }, { activeMs: 0 }];
    // goal 10 min = 600 000 ms: the first and third days
    expect(countGoalDays(days, 10)).toBe(2);
    // goal 5 min = 300 000 ms: the first three
    expect(countGoalDays(days, 5)).toBe(3);
  });

  it("is 0 with no goal or no days", () => {
    expect(countGoalDays([], 10)).toBe(0);
    expect(countGoalDays([{ activeMs: 600_000 }], 0)).toBe(0);
  });
});
