import { describe, expect, it } from "vitest";
import { activityLevel, calendarGrid, describeCalendar, periodTotals, practisedDays } from "./calendar";

const MIN = 60_000;
const day = (d: string, minutes: number) => ({ day: d, activeMs: minutes * MIN });

describe("activityLevel", () => {
  it("steps up towards the daily goal and past it", () => {
    expect(activityLevel(0, 10)).toBe(0);
    expect(activityLevel(1 * MIN, 10)).toBe(1); // under half the goal
    expect(activityLevel(4.9 * MIN, 10)).toBe(1);
    expect(activityLevel(5 * MIN, 10)).toBe(2); // half the goal
    expect(activityLevel(9.9 * MIN, 10)).toBe(2);
    expect(activityLevel(10 * MIN, 10)).toBe(3); // goal reached
    expect(activityLevel(19 * MIN, 10)).toBe(3);
    expect(activityLevel(20 * MIN, 10)).toBe(4); // twice the goal
  });

  it("falls back to ten minutes when there is no goal", () => {
    expect(activityLevel(10 * MIN, 0)).toBe(3);
  });
});

describe("calendarGrid", () => {
  // 2026-12-26 is a Saturday. 53 weeks back from its Monday (21 Dec) is Monday 22 Dec 2025.
  const grid = calendarGrid(
    [day("2025-12-22", 3), day("2026-06-15", 10), day("2026-12-26", 25), day("2025-12-21", 60), day("2026-12-27", 60)],
    "2026-12-26",
    10,
  );

  it("has 53 columns of seven days, Monday first", () => {
    expect(grid.weeks).toHaveLength(53);
    expect(grid.weeks.every((w) => w.length === 7)).toBe(true);
    expect(grid.weeks[0][0]?.day).toBe("2025-12-22");
    expect(grid.weeks[52][0]?.day).toBe("2026-12-21");
  });

  it("ends on today and leaves the days after it empty", () => {
    expect(grid.weeks[52][5]?.day).toBe("2026-12-26");
    expect(grid.weeks[52][6]).toBeNull();
    // 52 full weeks and six days of the last one.
    expect(grid.weeks.flat().filter(Boolean)).toHaveLength(52 * 7 + 6);
  });

  it("puts each day's practice in its cell", () => {
    expect(grid.weeks[0][0]).toEqual({ day: "2025-12-22", activeMs: 3 * MIN, level: 1, goalMet: false });
    // 15 June 2026 is a Monday, 25 weeks after 22 December 2025.
    expect(grid.weeks[25][0]).toEqual({ day: "2026-06-15", activeMs: 10 * MIN, level: 3, goalMet: true });
    expect(grid.weeks[52][5]).toEqual({ day: "2026-12-26", activeMs: 25 * MIN, level: 4, goalMet: true });
    expect(grid.weeks[1][3]).toEqual({ day: "2026-01-01", activeMs: 0, level: 0, goalMet: false });
  });

  it("counts only the days it shows", () => {
    // 21 Dec 2025 is before the first column and 27 Dec 2026 is tomorrow.
    expect(grid.activeDays).toBe(3);
    expect(grid.goalDays).toBe(2);
    expect(grid.totalMs).toBe(38 * MIN);
    expect(grid.goalMinutes).toBe(10);
  });

  it("labels the column where each month starts", () => {
    expect(grid.months).toEqual([
      { week: 2, label: "Jan" },
      { week: 6, label: "Feb" },
      { week: 10, label: "Mar" },
      { week: 15, label: "Apr" },
      { week: 19, label: "May" },
      { week: 23, label: "Jun" },
      { week: 28, label: "Jul" },
      { week: 32, label: "Aug" },
      { week: 37, label: "Sep" },
      { week: 41, label: "Oct" },
      { week: 45, label: "Nov" },
      { week: 50, label: "Dec" },
    ]);
  });

  it("keeps the first month's label when there is room for it", () => {
    // Monday 30 November 2026 minus 52 weeks is Monday 1 December 2025: December gets its label.
    const g = calendarGrid([], "2026-12-05", 10);
    expect(g.months[0]).toEqual({ week: 0, label: "Dec" });
    expect(g.months[1]).toEqual({ week: 5, label: "Jan" });
  });

  it("can draw fewer weeks", () => {
    const g = calendarGrid([day("2026-12-26", 5)], "2026-12-26", 10, 4);
    expect(g.weeks).toHaveLength(4);
    expect(g.weeks[0][0]?.day).toBe("2026-11-30");
  });
});

describe("practisedDays", () => {
  it("lists the days with practice, newest first", () => {
    const grid = calendarGrid([day("2026-12-01", 3), day("2026-12-26", 25)], "2026-12-26", 10);
    expect(practisedDays(grid).map((c) => c.day)).toEqual(["2026-12-26", "2026-12-01"]);
  });
});

describe("describeCalendar", () => {
  it("sums the year up in words", () => {
    const grid = calendarGrid([day("2026-12-01", 3), day("2026-12-26", 25)], "2026-12-26", 10);
    expect(describeCalendar(grid)).toBe(
      "You practised on 2 of the last 370 days, 28 minutes in all. You reached your goal of 10 minutes on 1 day.",
    );
  });

  it("says so when there is nothing yet", () => {
    expect(describeCalendar(calendarGrid([], "2026-12-26", 10))).toBe("No practice in the last 370 days yet.");
  });
});

describe("periodTotals", () => {
  it("adds up this week (from Monday) and this month", () => {
    const totals = periodTotals(
      [
        day("2026-11-30", 20), // last month
        day("2026-12-20", 10), // Sunday of last week: this month, not this week
        day("2026-12-21", 5), // Monday
        day("2026-12-26", 15), // today
        day("2026-12-27", 99), // tomorrow never counts
      ],
      "2026-12-26",
      10,
    );
    expect(totals.week).toEqual({ activeMs: 20 * MIN, days: 2, goalDays: 1 });
    expect(totals.month).toEqual({ activeMs: 30 * MIN, days: 3, goalDays: 2 });
  });

  it("is all zeros with no practice", () => {
    const totals = periodTotals([], "2026-12-26", 10);
    expect(totals.week).toEqual({ activeMs: 0, days: 0, goalDays: 0 });
    expect(totals.month).toEqual({ activeMs: 0, days: 0, goalDays: 0 });
  });
});
