import { describe, expect, it } from "vitest";
import { addDays, dayNumber, dayOfNumber, startOfMonth, startOfWeek, weekdayIndex } from "./days";

describe("day arithmetic", () => {
  it("counts days since 1970", () => {
    expect(dayNumber("1970-01-01")).toBe(0);
    expect(dayNumber("1970-01-02")).toBe(1);
    // 2026-12-26 is 20 813 days after 1970-01-01 (56 years, 14 of them leap, plus 359 days).
    expect(dayNumber("2026-12-26")).toBe(56 * 365 + 14 + 359);
  });

  it("gives NaN for something that is not a date", () => {
    expect(dayNumber("2026-02-30")).toBeNaN();
    expect(dayNumber("yesterday")).toBeNaN();
  });

  it("turns a day number back into a day", () => {
    expect(dayOfNumber(0)).toBe("1970-01-01");
    expect(dayOfNumber(dayNumber("2024-02-29"))).toBe("2024-02-29");
  });

  it("adds days across months, years and leap days", () => {
    expect(addDays("2026-12-26", 6)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30"); // a clock-change day in Europe
  });

  it("numbers weekdays from Monday", () => {
    expect(weekdayIndex("1970-01-01")).toBe(3); // a Thursday
    expect(weekdayIndex("2026-12-26")).toBe(5); // a Saturday
    expect(weekdayIndex("2026-12-21")).toBe(0); // a Monday
    expect(weekdayIndex("2026-12-27")).toBe(6); // a Sunday
  });

  it("finds the Monday of a week and the first of a month", () => {
    expect(startOfWeek("2026-12-26")).toBe("2026-12-21");
    expect(startOfWeek("2026-12-21")).toBe("2026-12-21");
    expect(startOfWeek("2027-01-01")).toBe("2026-12-28");
    expect(startOfMonth("2026-12-26")).toBe("2026-12-01");
  });
});
