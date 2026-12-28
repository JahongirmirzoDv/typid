import { describe, expect, it } from "vitest";
import { dayBefore, dayWords, weeksUntil } from "./days";

describe("weeksUntil", () => {
  it("gives whole weeks from Monday to Sunday, the week of today at the end", () => {
    // 28 December 2026 is a Monday.
    const weeks = weeksUntil("2026-12-28", 3);
    expect(weeks).toHaveLength(3);
    expect(weeks[0][0]).toBe("2026-12-14");
    expect(weeks[2]).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  });

  it("does not lose a day when the clocks change", () => {
    // The clocks change in Europe on 25 October 2026, a Sunday, and in the USA on 1 November.
    expect(weeksUntil("2026-11-01", 2).flat()).toEqual([
      "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25",
      "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01",
    ]);
  });
});

it("names a day in words", () => {
  expect(dayWords("2026-12-28")).toBe("Monday, 28 December");
  expect(dayBefore("2027-01-01")).toBe("2026-12-31");
});
