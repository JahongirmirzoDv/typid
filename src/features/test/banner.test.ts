import { describe, expect, it } from "vitest";
import { firstUnitAhead, hasCourseProgress, learnBanner } from "./banner";

const UNITS = [
  { id: "home-fj", title: "F and J" },
  { id: "home-dk", title: "D and K" },
];

describe("hasCourseProgress", () => {
  it("is false for a fresh visitor", () => {
    expect(hasCourseProgress({ units: {}, lessons: {} })).toBe(false);
  });

  it("is true once any unit or lesson has been touched", () => {
    expect(hasCourseProgress({ units: { "home-fj": {} }, lessons: {} })).toBe(true);
    expect(hasCourseProgress({ units: {}, lessons: { "home-fj.1": {} } })).toBe(true);
  });
});

describe("hasCourseProgress and Vim", () => {
  it("is false for somebody who has only done Vim units: they are still invited to the typing course", () => {
    expect(hasCourseProgress({ units: { "vim-modes": {}, "vim-start-check": {} }, lessons: {} })).toBe(false);
    expect(hasCourseProgress({ units: { "vim-modes": {}, "home-fj": {} }, lessons: {} })).toBe(true);
  });
});

describe("learnBanner", () => {
  it("offers practice, and no question, to somebody who said that they can type", () => {
    const practice = { kind: "practice", text: "Today's practice", href: "/today/" };
    expect(learnBanner({ started: false, profile: "experienced", units: UNITS, nextId: null })).toEqual(practice);
    // Somebody who types with their own fingers is not new to typing either.
    expect(learnBanner({ started: false, profile: "relearner", units: UNITS, nextId: null })).toEqual(practice);
  });

  it("invites a new visitor to start the course", () => {
    expect(learnBanner({ started: false, profile: null, units: UNITS, nextId: "home-fj" })).toEqual({
      kind: "start",
      text: "New to touch typing? Start learning — it is free.",
      href: "/learn/",
    });
  });

  it("still invites a new visitor when the course list is empty", () => {
    expect(learnBanner({ started: false, profile: null, units: [], nextId: null })?.href).toBe("/learn/");
    expect(learnBanner({ started: false, profile: "new", units: [], nextId: null })?.kind).toBe("start");
  });

  it("sends a learner to today's session, where reviews come before the next unit", () => {
    expect(learnBanner({ started: true, profile: "new", units: UNITS, nextId: "home-dk" })).toEqual({
      kind: "continue",
      text: "Continue today's session",
      href: "/today/",
    });
  });

  it("never sends a learner mid-course straight to a unit, past the reviews that are due", () => {
    for (const unit of UNITS) {
      expect(learnBanner({ started: true, profile: "new", units: UNITS, nextId: unit.id })?.href).toBe("/today/");
    }
  });

  it("falls back to the course page when the next unit is not in the list", () => {
    expect(learnBanner({ started: true, profile: "new", units: [], nextId: null })).toEqual({
      kind: "continue",
      text: "Continue learning",
      href: "/learn/",
    });
    expect(learnBanner({ started: true, profile: "new", units: UNITS, nextId: "gone" })?.href).toBe("/learn/");
  });

  it("shows nothing once the course is finished", () => {
    expect(learnBanner({ started: true, profile: "new", units: UNITS, nextId: null })).toBeNull();
  });
});

describe("firstUnitAhead", () => {
  const COURSE = [
    { id: "a", title: "A" },
    { id: "b", title: "B" },
    { id: "c", title: "C" },
    { id: "d", title: "D" },
  ];

  it("is the first unit not yet learned, from the start of the course", () => {
    expect(firstUnitAhead(COURSE, new Set(), null)).toBe("a");
    expect(firstUnitAhead(COURSE, new Set(["a", "c"]), null)).toBe("b");
  });

  it("starts from where the learner was placed, not from unit one", () => {
    // Someone who already types was started at c: a and b wait until the rest is done.
    expect(firstUnitAhead(COURSE, new Set(), "c")).toBe("c");
    expect(firstUnitAhead(COURSE, new Set(["c"]), "c")).toBe("d");
  });

  it("is null when nothing is left from the starting point on", () => {
    expect(firstUnitAhead(COURSE, new Set(["c", "d"]), "c")).toBeNull();
    expect(firstUnitAhead(COURSE, new Set(["a", "b", "c", "d"]), null)).toBeNull();
  });

  it("starts from the beginning when the starting unit is unknown", () => {
    expect(firstUnitAhead(COURSE, new Set(["a"]), "nope")).toBe("b");
    expect(firstUnitAhead([], new Set(), "a")).toBeNull();
  });
});
