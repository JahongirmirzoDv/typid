import { describe, expect, it } from "vitest";
import type { DayRow, ResultRow } from "@/store/db";
import { describeTrend, modeOptions, movingAverage, overview, testRuns, trend } from "./series";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 26, 12);

let seq = 0;
function row(patch: Partial<ResultRow>): ResultRow {
  seq++;
  return {
    id: `r${seq}`,
    at: NOW,
    kind: "test",
    mode: "time-30",
    wpm: 40,
    raw: 42,
    accuracy: 96,
    consistency: 70,
    durationMs: 30_000,
    chars: [100, 4, 0, 0],
    updatedAt: NOW,
    ...patch,
  };
}

describe("movingAverage", () => {
  it("averages each value with the ones before it, up to the window", () => {
    // 10 → 10; (10+20)/2 = 15; (10+20+30)/3 = 20; then the window of 3 slides: (20+30+40)/3 = 30.
    expect(movingAverage([10, 20, 30, 40], 3)).toEqual([10, 15, 20, 30]);
  });

  it("uses a window of ten by default", () => {
    const values = Array.from({ length: 12 }, (_, i) => i + 1); // 1…12
    const avg = movingAverage(values);
    expect(avg[9]).toBe(5.5); // mean of 1…10
    expect(avg[11]).toBe(7.5); // mean of 3…12
  });

  it("returns nothing for nothing", () => {
    expect(movingAverage([])).toEqual([]);
  });
});

describe("testRuns", () => {
  it("keeps finished tests only, oldest first", () => {
    const rows = [
      row({ id: "new", at: NOW }),
      row({ id: "lesson", kind: "lesson", at: NOW - 1 }),
      row({ id: "failed", failed: true, at: NOW - 2 }),
      row({ id: "old", at: NOW - 3 }),
    ];
    expect(testRuns(rows).map((r) => r.id)).toEqual(["old", "new"]);
  });
});

describe("modeOptions", () => {
  it("lists the modes that have tests: times, then words, then the rest", () => {
    const rows = [
      row({ mode: "words-25" }),
      row({ mode: "time-60" }),
      row({ mode: "zen" }),
      row({ mode: "time-15" }),
      row({ mode: "quote-short" }),
      row({ mode: "time-60" }),
      row({ mode: "lesson-step", kind: "lesson" }),
    ];
    expect(modeOptions(rows)).toEqual(["time-15", "time-60", "words-25", "quote-short", "zen"]);
  });
});

describe("trend", () => {
  const rows = [
    row({ id: "a", at: NOW - 40 * DAY, wpm: 30, accuracy: 90 }),
    row({ id: "b", at: NOW - 20 * DAY, wpm: 40, accuracy: 94 }),
    row({ id: "c", at: NOW - 3 * DAY, wpm: 50, accuracy: 98, mode: "words-25" }),
    row({ id: "d", at: NOW - 1 * DAY, wpm: 60, accuracy: 96 }),
  ];

  it("gives one point per test with the average so far", () => {
    const points = trend(rows, { mode: "all", range: "all", now: NOW });
    expect(points.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
    // 30; (30+40)/2 = 35; (30+40+50)/3 = 40; (30+40+50+60)/4 = 45.
    expect(points.map((p) => p.avgWpm)).toEqual([30, 35, 40, 45]);
    // 90; 92; (90+94+98)/3 = 94; (90+94+98+96)/4 = 94.5.
    expect(points.map((p) => p.avgAccuracy)).toEqual([90, 92, 94, 94.5]);
  });

  it("narrows to one mode before averaging", () => {
    const points = trend(rows, { mode: "time-30", range: "all", now: NOW });
    expect(points.map((p) => p.id)).toEqual(["a", "b", "d"]);
    // (30+40+60)/3 = 43.33…
    expect(points[2].avgWpm).toBeCloseTo(43.333, 2);
  });

  it("cuts to the last week or month but keeps the average of earlier tests", () => {
    const week = trend(rows, { mode: "all", range: "week", now: NOW });
    expect(week.map((p) => p.id)).toEqual(["c", "d"]);
    // The first point of the week still averages the tests before it: (30+40+50)/3 = 40.
    expect(week[0].avgWpm).toBe(40);

    const month = trend(rows, { mode: "all", range: "month", now: NOW });
    expect(month.map((p) => p.id)).toEqual(["b", "c", "d"]);
  });

  it("gives free writing a speed and no accuracy, and averages the accuracy of the others", () => {
    const mixed = [
      row({ id: "z", at: NOW - 5 * DAY, mode: "zen", wpm: 20, accuracy: 100 }),
      row({ id: "a", at: NOW - 4 * DAY, wpm: 30, accuracy: 90 }),
      row({ id: "y", at: NOW - 3 * DAY, mode: "zen", wpm: 40, accuracy: 100 }),
      row({ id: "b", at: NOW - 2 * DAY, wpm: 50, accuracy: 94 }),
    ];
    const points = trend(mixed, { mode: "all", range: "all", now: NOW });
    expect(points.map((p) => p.accuracy)).toEqual([null, 90, null, 94]);
    // Nothing yet; 90; still 90; (90 + 94) / 2 = 92.
    expect(points.map((p) => p.avgAccuracy)).toEqual([null, 90, 90, 92]);
    // Speeds count all the same: 20; 25; 30; 35.
    expect(points.map((p) => p.avgWpm)).toEqual([20, 25, 30, 35]);
  });

  it("looks back over the same tests for accuracy as for speed", () => {
    // With a window of two, the first test has left the average at the third.
    const three = [80, 90, 100].map((accuracy, i) => row({ at: NOW - (3 - i) * DAY, accuracy }));
    expect(trend(three, { mode: "all", range: "all", now: NOW, window: 2 }).map((p) => p.avgAccuracy)).toEqual([80, 85, 95]);
  });

  it("is empty when there are no tests", () => {
    expect(trend([row({ kind: "practice" })], { mode: "all", range: "all", now: NOW })).toEqual([]);
  });
});

describe("describeTrend", () => {
  it("says there is nothing to show", () => {
    expect(describeTrend([], "UTC")).toBe("There are no tests in this range yet.");
  });

  it("sums the range up in words", () => {
    const points = trend(
      [
        row({ at: Date.UTC(2026, 11, 2, 9), wpm: 30, accuracy: 90 }),
        row({ at: Date.UTC(2026, 11, 20, 9), wpm: 50, accuracy: 96 }),
      ],
      { mode: "all", range: "all", now: NOW },
    );
    // Average after the last test: (30+50)/2 = 40 wpm, (90+96)/2 = 93%. It started at 30.
    expect(describeTrend(points, "UTC")).toBe(
      "2 tests from 2 Dec 2026 to 20 Dec 2026. Your average is now 40 wpm at 93% accuracy. It was 30 wpm at the start. Your fastest test was 50 wpm.",
    );
  });

  it("says nothing about the accuracy of free writing", () => {
    const zen = [1, 2].map((d) => row({ at: Date.UTC(2026, 11, d), mode: "zen", wpm: 30, accuracy: 100 }));
    const one = trend(zen.slice(0, 1), { mode: "all", range: "all", now: NOW });
    expect(describeTrend(one, "UTC")).toBe("1 test on 1 Dec 2026: 30 wpm.");
    const two = trend(zen, { mode: "all", range: "all", now: NOW });
    expect(describeTrend(two, "UTC")).toContain("Your average is now 30 wpm. It was 30 wpm at the start.");
  });

  it("handles a single test", () => {
    const points = trend([row({ at: Date.UTC(2026, 11, 2, 9), wpm: 33.4, accuracy: 91.2 })], {
      mode: "all",
      range: "all",
      now: NOW,
    });
    expect(describeTrend(points, "UTC")).toBe("1 test on 2 Dec 2026: 33 wpm at 91% accuracy.");
  });
});

describe("overview", () => {
  const streak = { current: 4, best: 9, lastDay: "2026-12-25", freezes: 0 };

  it("counts, sums and averages", () => {
    const tests = Array.from({ length: 12 }, (_, i) =>
      row({ at: NOW - (12 - i) * 1000, wpm: 10 * (i + 1), accuracy: 90 + (i % 2) }),
    );
    const rows = [
      ...tests,
      row({ kind: "lesson", mode: "step-1" }),
      row({ kind: "lesson", mode: "step-2" }),
      row({ kind: "test", mode: "time-30", wpm: 500, failed: true }),
      row({ kind: "test", mode: "custom", wpm: 300 }),
    ];
    const days: DayRow[] = [
      { day: "2026-12-24", activeMs: 600_000, runs: 3, chars: 900, xp: 10 },
      { day: "2026-12-25", activeMs: 300_000, runs: 2, chars: 500, xp: 5 },
    ];
    const o = overview({
      results: rows,
      days,
      streak,
      today: "2026-12-26",
      xp: 350,
    });
    // 12 standard tests + 1 custom; the failed one is not a completed test.
    expect(o.tests).toBe(13);
    expect(o.lessons).toBe(2);
    expect(o.totalMs).toBe(900_000);
    // Last ten finished tests by time: the custom one (at NOW) and the nine before it,
    // 40…120 wpm: (300 + 40+50+…+120)/10 = (300 + 720)/10 = 102.
    expect(o.avgWpm).toBe(102);
    // Best speed looks at standard modes only (time, words, quotes): 120, not 300 or 500.
    expect(o.bestWpm).toBe(120);
    expect(o.streak).toBe(4);
    expect(o.bestStreak).toBe(9);
    // 350 XP: level 3 starts at 300 and takes 300 more.
    expect(o.level).toEqual({ level: 3, into: 50, needed: 300 });
    expect(o.empty).toBe(false);
  });

  it("averages accuracy over the last ten tests", () => {
    const rows = [row({ accuracy: 90 }), row({ accuracy: 100 })];
    const o = overview({ results: rows, days: [], streak, today: "2026-12-26", xp: 0 });
    expect(o.avgAccuracy).toBe(95);
  });

  it("leaves free writing out of the average accuracy, because it has none", () => {
    // The zen row is stored with 100, which stands for nothing. Of the others: (90 + 94) / 2 = 92.
    const rows = [row({ accuracy: 90 }), row({ mode: "zen", accuracy: 100 }), row({ accuracy: 94 })];
    const about = { days: [], streak, today: "2026-12-26", xp: 0 };
    expect(overview({ results: rows, ...about }).avgAccuracy).toBe(92);
    expect(overview({ results: rows, ...about }).tests).toBe(3);
    expect(overview({ results: [rows[1]], ...about }).avgAccuracy).toBeNull();
  });

  it("shows a lost streak as zero and a fresh start as empty", () => {
    const o = overview({
      results: [],
      days: [],
      streak: { current: 4, best: 9, lastDay: "2026-12-01", freezes: 0 },
      today: "2026-12-26",
      xp: 0,
    });
    expect(o.streak).toBe(0);
    expect(o.bestStreak).toBe(9);
    expect(o.avgWpm).toBeNull();
    expect(o.avgAccuracy).toBeNull();
    expect(o.bestWpm).toBeNull();
    expect(o.empty).toBe(true);
  });
});
