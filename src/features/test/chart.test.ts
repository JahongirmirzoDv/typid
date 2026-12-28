import { describe, expect, it } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { describeRun, layoutChart, linePath, nearestIndex, niceTicks, secondTicks, toSeries, withoutMistakes, type RunSeries } from "./chart";

const SERIES: RunSeries = { wpm: [50, 60, 70], burst: [60, 60, 80], errors: [0, 2, 1] };

describe("niceTicks", () => {
  it("rounds the top of the axis up to a clean number", () => {
    // 87 / 5 = 17.4 -> step 20 -> top 100
    expect(niceTicks(87)).toEqual([0, 20, 40, 60, 80, 100]);
    // 142 / 5 = 28.4 -> step 50 -> top 150
    expect(niceTicks(142)).toEqual([0, 50, 100, 150]);
  });

  it("lets the largest value sit exactly on the top tick", () => {
    // 60 / 5 = 12 -> step 20 -> top 60
    expect(niceTicks(60)).toEqual([0, 20, 40, 60]);
  });

  it("still gives an axis when every value is zero", () => {
    // Nothing typed: the axis runs to 10 so the grid does not collapse. 10 / 5 = 2 -> step 2.
    expect(niceTicks(0)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it("uses fewer ticks when asked", () => {
    // 87 / 3 = 29 -> step 50 -> top 100
    expect(niceTicks(87, 3)).toEqual([0, 50, 100]);
  });
});

describe("secondTicks", () => {
  it("labels every second of a short run", () => {
    expect(secondTicks(4, 6)).toEqual([1, 2, 3, 4]);
  });

  it("picks a clean step that fits the room", () => {
    // 30 s with room for 6 labels: step 5 gives 6 labels
    expect(secondTicks(30, 6)).toEqual([5, 10, 15, 20, 25, 30]);
    // 15 s with room for 8: step 2 gives 7 labels
    expect(secondTicks(15, 8)).toEqual([2, 4, 6, 8, 10, 12, 14]);
    // 120 s with room for 6: step 20 gives 6 labels
    expect(secondTicks(120, 6)).toEqual([20, 40, 60, 80, 100, 120]);
  });

  it("gives nothing for an empty run", () => {
    expect(secondTicks(0, 6)).toEqual([]);
  });
});

describe("linePath", () => {
  it("joins points with straight segments", () => {
    expect(linePath([{ x: 0, y: 0 }, { x: 10, y: 5 }, { x: 20, y: 2.5 }])).toBe("M0,0L10,5L20,2.5");
  });

  it("rounds to two decimals", () => {
    expect(linePath([{ x: 1 / 3, y: 2 / 3 }])).toBe("M0.33,0.67");
  });

  it("is empty for no points", () => {
    expect(linePath([])).toBe("");
  });
});

describe("layoutChart", () => {
  const layout = layoutChart(SERIES, 400);

  it("spreads the seconds evenly across the plot, inset from its edges", () => {
    const { plot, xs, inset } = layout;
    expect(xs).toHaveLength(3);
    expect(xs[0]).toBeCloseTo(plot.x + inset);
    expect(xs[2]).toBeCloseTo(plot.x + plot.w - inset);
    expect(xs[1]).toBeCloseTo((xs[0] + xs[2]) / 2);
  });

  it("scales speed from zero at the bottom to a clean top", () => {
    const { plot } = layout;
    // Largest value 80 -> ticks 0, 20, 40, 60, 80
    expect(layout.yMax).toBe(80);
    expect(layout.yTicks.map((t) => t.value)).toEqual([0, 20, 40, 60, 80]);
    expect(layout.yTicks[0].y).toBeCloseTo(plot.y + plot.h);
    expect(layout.yTicks[4].y).toBeCloseTo(plot.y);
    // 60 of 80 is three quarters of the way up.
    expect(layout.wpmPoints[1].y).toBeCloseTo(plot.y + plot.h * 0.25);
    expect(layout.rawPoints[2].y).toBeCloseTo(plot.y);
  });

  it("draws both lines through every second", () => {
    expect(layout.wpmPath.split("L")).toHaveLength(3);
    expect(layout.rawPath.startsWith("M")).toBe(true);
  });

  it("puts mistakes on their own strip under the plot, with their own scale", () => {
    const strip = layout.strip!;
    expect(strip.y).toBeGreaterThan(layout.plot.y + layout.plot.h);
    expect(layout.errorMax).toBe(2);
    // Seconds 2 and 3 had mistakes; second 1 had none and gets no bar.
    expect(layout.errorBars.map((b) => b.index)).toEqual([1, 2]);
    const [two, one] = layout.errorBars;
    // 2 of 2 fills the strip; 1 of 2 fills half of it.
    expect(two.h).toBeCloseTo(strip.h);
    expect(one.h).toBeCloseTo(strip.h / 2);
    // Bars stand on the strip's baseline.
    expect(two.y + two.h).toBeCloseTo(strip.y + strip.h);
    expect(one.y + one.h).toBeCloseTo(strip.y + strip.h);
    // Bars are centred on their second and never thicker than 24 px.
    expect(two.x + two.w / 2).toBeCloseTo(layout.xs[1]);
    expect(two.w).toBeLessThanOrEqual(24);
  });

  it("leaves the strip out when there were no mistakes", () => {
    const clean = layoutChart({ ...SERIES, errors: [0, 0, 0] }, 400);
    expect(clean.strip).toBeNull();
    expect(clean.errorBars).toEqual([]);
    expect(clean.height).toBeLessThan(layout.height);
  });

  it("keeps everything inside the drawing", () => {
    const { plot, width, height } = layout;
    expect(plot.x).toBeGreaterThan(0);
    expect(plot.x + plot.w).toBeLessThanOrEqual(width);
    expect(layout.axisY).toBeLessThanOrEqual(height);
  });

  it("widens the left margin so long axis labels are never cut off", () => {
    // Top tick 150: three digits fit in the usual margin.
    const usual = layoutChart({ wpm: [140], burst: [142], errors: [0] }, 400);
    // Top tick 20,000: five digits need more room than three.
    const huge = layoutChart({ wpm: [14000], burst: [19000], errors: [0] }, 400);
    expect(usual.plot.x).toBe(layout.plot.x);
    expect(huge.plot.x).toBeGreaterThan(usual.plot.x);
    // About 7 px a digit at the label size, plus the gap between label and plot.
    expect(huge.plot.x).toBeGreaterThanOrEqual(5 * 7 + 8);
    expect(huge.plot.x + huge.plot.w).toBeLessThanOrEqual(huge.width);
  });

  it("centres a run of one second", () => {
    const one = layoutChart({ wpm: [40], burst: [40], errors: [0] }, 300);
    expect(one.xs).toEqual([one.plot.x + one.plot.w / 2]);
  });

  it("copes with an empty run and with a very narrow space", () => {
    const empty = layoutChart({ wpm: [], burst: [], errors: [] }, 400);
    expect(empty.xs).toEqual([]);
    expect(empty.wpmPath).toBe("");
    const narrow = layoutChart(SERIES, 10);
    expect(narrow.plot.w).toBeGreaterThan(0);
  });

  it("labels fewer seconds when there is less room", () => {
    const long: RunSeries = {
      wpm: Array.from({ length: 60 }, () => 50),
      burst: Array.from({ length: 60 }, () => 50),
      errors: Array.from({ length: 60 }, () => 0),
    };
    const wide = layoutChart(long, 900).xTicks.length;
    const slim = layoutChart(long, 320).xTicks.length;
    expect(slim).toBeLessThan(wide);
    expect(slim).toBeGreaterThan(1);
  });
});

describe("nearestIndex", () => {
  const layout = layoutChart(SERIES, 400);

  it("snaps a position to the closest second", () => {
    expect(nearestIndex(layout, layout.xs[1] + 3)).toBe(1);
    expect(nearestIndex(layout, layout.xs[0] - 50)).toBe(0);
    expect(nearestIndex(layout, layout.xs[2] + 50)).toBe(2);
  });

  it("is -1 when there is nothing to point at", () => {
    expect(nearestIndex(layoutChart({ wpm: [], burst: [], errors: [] }, 400), 100)).toBe(-1);
  });
});

describe("describeRun", () => {
  it("sums the run up in words", () => {
    expect(describeRun(SERIES)).toBe(
      "Speed over 3 seconds. You finished at 70 wpm. Your fastest second was second 3 at 80 wpm, and your slowest was second 1 at 60 wpm. You made 3 mistakes, most of them in second 2.",
    );
  });

  it("says so when there were no mistakes", () => {
    expect(describeRun({ wpm: [40, 44], burst: [40, 48], errors: [0, 0] })).toBe(
      "Speed over 2 seconds. You finished at 44 wpm. Your fastest second was second 2 at 48 wpm, and your slowest was second 1 at 40 wpm. You made no mistakes.",
    );
  });

  it("uses the singular for one second and one mistake", () => {
    expect(describeRun({ wpm: [36], burst: [36], errors: [1] })).toBe(
      "Speed over 1 second. You finished at 36 wpm. You made 1 mistake.",
    );
  });

  it("says that most mistakes were in one second only when they were", () => {
    // Two of five is the most in any one second, but not most of them.
    const spread = describeRun({ wpm: [40, 40, 40, 40], burst: [40, 40, 40, 40], errors: [2, 1, 1, 1] });
    expect(spread).toContain("You made 5 mistakes.");
    // Three of five are.
    const bunched = describeRun({ wpm: [40, 40, 40], burst: [40, 40, 40], errors: [3, 1, 1] });
    expect(bunched).toContain("You made 5 mistakes, most of them in second 1.");
  });

  it("says nothing about mistakes where nobody can know them", () => {
    const free = withoutMistakes({ wpm: [40, 44], burst: [40, 48], errors: [0, 0] });
    expect(describeRun(free)).toBe(
      "Speed over 2 seconds. You finished at 44 wpm. Your fastest second was second 2 at 48 wpm, and your slowest was second 1 at 40 wpm.",
    );
    expect(layoutChart(free, 400)).toMatchObject({ strip: null, errorBars: [], errorMax: 0 });
  });

  it("counts a letter left out as one mistake, the way the result does", () => {
    const s = session("the morning was quiet");
    type(s, "the mrning was quiet");
    const stats = computeStats(s.record());
    // The r, n, i, n and g of "mrning" and the Space after it are six wrong presses by their place in the word.
    expect(stats.keystrokes.incorrect).toBe(6);
    expect(describeRun(toSeries(stats.perSecond))).toContain("You made 1 mistake.");
  });

  it("has something to say about an empty run", () => {
    expect(describeRun({ wpm: [], burst: [], errors: [] })).toBe("There is nothing to chart for this run.");
  });
});
