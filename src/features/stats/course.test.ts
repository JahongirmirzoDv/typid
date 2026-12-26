import { describe, expect, it } from "vitest";
import { STAGES, UNIT_LIST } from "@/content/curriculum";
import { courseTotals, stageRows } from "./course";

const stages = [
  { id: "home", number: 1, title: "Home row" },
  { id: "top", number: 2, title: "Top row" },
  { id: "empty", number: 3, title: "Nothing here" },
];
const units = [
  { id: "h1", stage: "home" },
  { id: "h2", stage: "home" },
  { id: "h3", stage: "home" },
  { id: "t1", stage: "top" },
  { id: "t2", stage: "top" },
];

describe("stageRows", () => {
  it("counts learned units and stars per stage", () => {
    const rows = stageRows(stages, units, {
      h1: { checkPassed: true, stars: 3 },
      h2: { checkPassed: true, stars: 2 },
      h3: { checkPassed: false, stars: 1 }, // tried, not learned yet: its star still counts
      t1: { checkPassed: false, stars: 0 },
      gone: { checkPassed: true, stars: 3 }, // not a unit of the course
    });
    expect(rows).toEqual([
      { id: "home", number: 1, title: "Home row", done: 2, total: 3, stars: 6, maxStars: 9 },
      { id: "top", number: 2, title: "Top row", done: 0, total: 2, stars: 0, maxStars: 6 },
    ]);
  });

  it("leaves out a stage with no units", () => {
    expect(stageRows(stages, units, {}).map((r) => r.id)).toEqual(["home", "top"]);
  });

  it("covers the real course", () => {
    const rows = stageRows(STAGES, UNIT_LIST, {});
    expect(rows).toHaveLength(STAGES.length);
    expect(rows.reduce((n, r) => n + r.total, 0)).toBe(UNIT_LIST.length);
  });
});

describe("courseTotals", () => {
  it("adds the stages up", () => {
    const rows = stageRows(stages, units, { h1: { checkPassed: true, stars: 3 }, t1: { checkPassed: true, stars: 1 } });
    // 2 of 5 units; 4 of 15 stars.
    expect(courseTotals(rows)).toEqual({ done: 2, total: 5, stars: 4, maxStars: 15, fraction: 0.4 });
  });

  it("is zero for an empty course", () => {
    expect(courseTotals([])).toEqual({ done: 0, total: 0, stars: 0, maxStars: 0, fraction: 0 });
  });
});
