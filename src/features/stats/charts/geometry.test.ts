import { describe, expect, it } from "vitest";
import type { TrendPoint } from "../series";
import { calendarLayout, layoutTrend, nearestIndex, niceRange, tickIndexes } from "./geometry";

function point(i: number, wpm: number, accuracy: number | null, avgWpm = wpm, avgAccuracy = accuracy): TrendPoint {
  return { id: `p${i}`, at: i * 1000, mode: "time-30", wpm, accuracy, avgWpm, avgAccuracy };
}

describe("niceRange", () => {
  it("rounds outwards to clean steps", () => {
    // Span 14 over 4 intervals is 3.5, which rounds up to a step of 5.
    expect(niceRange(38, 52, { minStep: 5 })).toEqual({ lo: 35, hi: 55, step: 5, ticks: [35, 40, 45, 50, 55] });
    // Span 55 over 4 intervals is 13.75, so the step is 20.
    expect(niceRange(5, 60)).toEqual({ lo: 0, hi: 60, step: 20, ticks: [0, 20, 40, 60] });
  });

  it("never goes past a cap", () => {
    // Span 7.8 over 2 intervals is 3.9, so the step is 5.
    expect(niceRange(90.2, 98, { intervals: 2, minStep: 1, max: 100 })).toEqual({
      lo: 90,
      hi: 100,
      step: 5,
      ticks: [90, 95, 100],
    });
    expect(niceRange(97, 100, { intervals: 2, minStep: 1, max: 100 }).hi).toBe(100);
  });

  it("gives a flat series some room", () => {
    expect(niceRange(40, 40, { minStep: 5 })).toEqual({ lo: 40, hi: 45, step: 5, ticks: [40, 45] });
    // Already at the cap, so the room goes underneath.
    expect(niceRange(100, 100, { minStep: 1, max: 100 })).toEqual({ lo: 99, hi: 100, step: 1, ticks: [99, 100] });
  });

  it("never starts below zero", () => {
    expect(niceRange(0, 0, { minStep: 5 }).lo).toBe(0);
    expect(niceRange(1, 9).lo).toBe(0);
  });
});

describe("tickIndexes", () => {
  it("spreads labels evenly and always includes both ends", () => {
    expect(tickIndexes(10, 4)).toEqual([0, 3, 6, 9]);
    expect(tickIndexes(3, 8)).toEqual([0, 1, 2]);
    expect(tickIndexes(100, 2)).toEqual([0, 99]);
  });

  it("handles one point and none", () => {
    expect(tickIndexes(1, 5)).toEqual([0]);
    expect(tickIndexes(0, 5)).toEqual([]);
  });
});

describe("layoutTrend", () => {
  const points = [point(0, 30, 90), point(1, 50, 96, 40, 93), point(2, 40, 94, 40, 93.3)];
  const layout = layoutTrend(points, 400);

  it("stacks the accuracy panel under the speed panel on one x axis", () => {
    expect(layout.width).toBe(400);
    expect(layout.accuracy.x).toBe(layout.speed.x);
    expect(layout.accuracy.w).toBe(layout.speed.w);
    expect(layout.accuracy.y).toBeGreaterThan(layout.speed.y + layout.speed.h);
    // The axis labels fit inside the height, so the card never scrolls.
    expect(layout.height).toBeGreaterThan(layout.axisY);
  });

  it("spaces the tests evenly, a little in from the edges", () => {
    expect(layout.xs).toHaveLength(3);
    expect(layout.xs[0]).toBe(layout.speed.x + layout.inset);
    expect(layout.xs[2]).toBeCloseTo(layout.speed.x + layout.speed.w - layout.inset, 6);
    expect(layout.xs[1]).toBeCloseTo((layout.xs[0] + layout.xs[2]) / 2, 6);
  });

  it("puts faster tests higher", () => {
    const [slow, fast] = layout.wpmDots;
    expect(fast.y).toBeLessThan(slow.y);
    // 30 and 50 wpm on a 30–50 axis: the bottom and the top of the panel.
    expect(layout.speedRange).toMatchObject({ lo: 30, hi: 50 });
    expect(slow.y).toBeCloseTo(layout.speed.y + layout.speed.h, 6);
    expect(fast.y).toBeCloseTo(layout.speed.y, 6);
  });

  it("keeps accuracy on its own scale", () => {
    expect(layout.accuracyRange.hi).toBeLessThanOrEqual(100);
    const [low, high] = layout.accDots.map((dot) => dot!);
    expect(high.y).toBeLessThan(low.y);
    expect(low.y).toBeLessThanOrEqual(layout.accuracy.y + layout.accuracy.h);
    expect(high.y).toBeGreaterThanOrEqual(layout.accuracy.y);
  });

  it("draws the averages as paths through every test", () => {
    expect(layout.avgWpmPath.startsWith("M")).toBe(true);
    expect(layout.avgWpmPath.split("L")).toHaveLength(3);
    expect(layout.avgAccPath.split("L")).toHaveLength(3);
  });

  it("centres a single test", () => {
    const one = layoutTrend([point(0, 42, 95)], 400);
    expect(one.xs).toEqual([one.speed.x + one.speed.w / 2]);
  });

  it("shrinks the dots as tests pile up", () => {
    const many = layoutTrend(
      Array.from({ length: 300 }, (_, i) => point(i, 40 + (i % 7), 95)),
      400,
    );
    expect(many.dotRadius).toBeLessThan(layout.dotRadius);
  });

  it("draws no accuracy where there is none, and joins the line over the gap", () => {
    const mixed = layoutTrend([point(0, 30, null), point(1, 40, 90), point(2, 50, null, 40, 90), point(3, 50, 94, 42, 92)], 400);
    expect(mixed.accDots.map((d) => d !== null)).toEqual([false, true, false, true]);
    expect(mixed.avgAccPoints.map((d) => d !== null)).toEqual([false, true, true, true]);
    expect(mixed.wpmDots).toHaveLength(4);
    // Three places on the line: one move and two lines.
    expect(mixed.avgAccPath.match(/[ML]/g)).toEqual(["M", "L", "L"]);
    const none = layoutTrend([point(0, 30, null), point(1, 40, null)], 400);
    expect(none.avgAccPath).toBe("");
    expect(none.accuracyRange.hi).toBe(100);
  });

  it("survives a very narrow space and an empty list", () => {
    expect(layoutTrend(points, 120).speed.w).toBeGreaterThan(0);
    expect(layoutTrend([], 400).xs).toEqual([]);
  });
});

describe("nearestIndex", () => {
  it("finds the closest position", () => {
    expect(nearestIndex([10, 20, 30], 12)).toBe(0);
    expect(nearestIndex([10, 20, 30], 26)).toBe(2);
    expect(nearestIndex([], 5)).toBe(-1);
  });
});

describe("calendarLayout", () => {
  it("fits the year into a wide card", () => {
    // 53 columns in 1000 px less the weekday labels: (1000 − 30) / 53 = 18.3, capped at a 14 px cell + 3 px gap.
    const wide = calendarLayout(1000, 53);
    expect(wide.cell).toBe(14);
    expect(wide.width).toBeLessThanOrEqual(1000);
  });

  it("keeps cells big enough to see on a phone, and scrolls instead", () => {
    const narrow = calendarLayout(300, 53);
    expect(narrow.cell).toBe(10);
    expect(narrow.width).toBeGreaterThan(300);
  });

  it("places cells on a grid below the month labels", () => {
    const l = calendarLayout(1000, 53);
    expect(l.x(0)).toBe(l.left);
    expect(l.x(1) - l.x(0)).toBe(l.cell + l.gap);
    expect(l.y(0)).toBe(l.top);
    expect(l.height).toBe(l.top + 7 * (l.cell + l.gap) - l.gap);
  });
});
