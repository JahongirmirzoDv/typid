import { describe, expect, it } from "vitest";
import { dailyStreak, dayBefore, recordDaily, sanitizeDaily, type DailyLog } from "./daily";

const result = (wpm: number) => ({ wpm, accuracy: 97, at: 1 });

describe("dayBefore", () => {
  it("steps back one calendar day, across months and years", () => {
    expect(dayBefore("2026-03-14")).toBe("2026-03-13");
    expect(dayBefore("2026-03-01")).toBe("2026-02-28");
    expect(dayBefore("2024-03-01")).toBe("2024-02-29");
    expect(dayBefore("2026-01-01")).toBe("2025-12-31");
  });
});

describe("recordDaily", () => {
  it("counts the first finished try of a day and no other", () => {
    const first = recordDaily({}, "2026-03-14", result(50));
    expect(first.counted).toBe(true);
    expect(first.log["2026-03-14"].wpm).toBe(50);

    const second = recordDaily(first.log, "2026-03-14", result(80));
    expect(second.counted).toBe(false);
    expect(second.log["2026-03-14"].wpm).toBe(50);
    expect(second.log).toBe(first.log);
  });

  it("leaves the log it was given untouched", () => {
    const log: DailyLog = { "2026-03-13": result(40) };
    const next = recordDaily(log, "2026-03-14", result(50));
    expect(Object.keys(log)).toEqual(["2026-03-13"]);
    expect(Object.keys(next.log).sort()).toEqual(["2026-03-13", "2026-03-14"]);
  });
});

describe("dailyStreak", () => {
  const log: DailyLog = {
    "2026-03-10": result(40),
    "2026-03-12": result(41),
    "2026-03-13": result(42),
    "2026-03-14": result(43),
  };

  it("counts the days played in a row up to today", () => {
    // 12, 13, 14; the 11th was missed
    expect(dailyStreak(log, "2026-03-14")).toBe(3);
  });

  it("keeps the streak alive until today is over", () => {
    // Not played yet on the 15th: the run of 12, 13, 14 still stands.
    expect(dailyStreak(log, "2026-03-15")).toBe(3);
    // A whole day missed: it is gone.
    expect(dailyStreak(log, "2026-03-16")).toBe(0);
  });

  it("is zero before the first day played", () => {
    expect(dailyStreak({}, "2026-03-14")).toBe(0);
  });
});

describe("sanitizeDaily", () => {
  it("keeps only well-formed days", () => {
    expect(
      sanitizeDaily({
        "2026-03-14": { wpm: 50, accuracy: 97, at: 5 },
        "not a day": { wpm: 50, accuracy: 97, at: 5 },
        "2026-03-13": { wpm: "fast" },
        "2026-03-12": null,
      }),
    ).toEqual({ "2026-03-14": { wpm: 50, accuracy: 97, at: 5 } });
    expect(sanitizeDaily(undefined)).toEqual({});
    expect(sanitizeDaily("x")).toEqual({});
  });
});
