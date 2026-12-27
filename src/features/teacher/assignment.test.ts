import { describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { MAX_LINK_CODE, decodeLink, encodeLink } from "@/lib/linkCode";
import {
  NOTE_MAX,
  TITLE_MAX,
  UNITS_MAX,
  isDay,
  makeAssignment,
  minutesOf,
  readAssignment,
  type AssignmentDraft,
} from "./assignment";

const DRAFT: AssignmentDraft = {
  title: "Week 3: home row",
  note: "Ten minutes a day is enough.",
  due: "2027-01-08",
  units: ["home-fj", "home-dk"],
  stars: 1,
};

/** Makes an assignment that has to work, and returns it with the code of its link. */
function make(patch: Partial<AssignmentDraft> = {}) {
  const made = makeAssignment({ ...DRAFT, ...patch });
  if (!made.ok) throw new Error(made.problem);
  return made;
}

/** Reads a link made by hand: whatever someone could put in one. */
const readRaw = (value: unknown) => readAssignment(encodeLink(value));
const readOk = (value: unknown) => {
  const read = readRaw(value);
  if (!read.ok) throw new Error(read.reason);
  return read.assignment;
};

describe("makeAssignment and readAssignment", () => {
  it("bring everything the teacher wrote to the pupil", () => {
    const { assignment, code } = make({ stars: 2 });
    expect(assignment).toMatchObject({ ...DRAFT, stars: 2, unknown: 0 });
    expect(readAssignment(`#${code}`)).toEqual({ ok: true, assignment });
  });

  it("leave the note and the day out when there are none", () => {
    const { assignment, code } = make({ note: "  ", due: null });
    expect(assignment).toMatchObject({ note: "", due: null });
    expect(decodeLink(code)).toEqual({ ok: true, value: { t: DRAFT.title, u: DRAFT.units } });
  });

  it("put the lessons in course order, each one once, whatever order they were picked in", () => {
    expect(make({ units: ["home-dk", "home-fj", "home-dk"] }).assignment.units).toEqual(["home-fj", "home-dk"]);
  });

  it("clean the title and the note", () => {
    const { assignment } = make({ title: "  Week\n3\u202e ", note: "a\tb\u0007" });
    expect(assignment.title).toBe("Week 3");
    expect(assignment.note).toBe("a b");
  });

  it("cut the title to 60 characters and the note to 200", () => {
    const { assignment } = make({ title: "t".repeat(80), note: "n".repeat(300) });
    expect(assignment.title).toHaveLength(TITLE_MAX);
    expect(assignment.note).toHaveLength(NOTE_MAX);
    expect([TITLE_MAX, NOTE_MAX, UNITS_MAX]).toEqual([60, 200, 40]);
  });

  it("say what is missing: a title, a lesson, or room for so many", () => {
    expect(makeAssignment({ ...DRAFT, title: " \u200b " })).toEqual({ ok: false, problem: "title" });
    expect(makeAssignment({ ...DRAFT, units: [] })).toEqual({ ok: false, problem: "no-units" });
    expect(makeAssignment({ ...DRAFT, units: ["no-such-unit"] })).toEqual({ ok: false, problem: "no-units" });
    const all = UNIT_LIST.map((u) => u.id);
    expect(makeAssignment({ ...DRAFT, units: all.slice(0, 40) }).ok).toBe(true);
    expect(makeAssignment({ ...DRAFT, units: all.slice(0, 41) })).toEqual({ ok: false, problem: "too-many" });
  });

  it("refuse a day that is not in the calendar", () => {
    expect(makeAssignment({ ...DRAFT, due: "2027-02-30" })).toEqual({ ok: false, problem: "due" });
  });

  it("refuse a year typed with two digits, which a browser gives as the year 27", () => {
    expect(makeAssignment({ ...DRAFT, due: "0027-01-08" })).toEqual({ ok: false, problem: "due" });
  });

  it("fit in a link even when everything is as long as it can be", () => {
    const longest = [...UNIT_LIST].sort((a, b) => b.id.length - a.id.length).slice(0, 40);
    // Four bytes for each of these characters, and none of them can be left out.
    const { code } = make({ title: "🎹".repeat(60), note: "🎹".repeat(200), units: longest.map((u) => u.id), stars: 3 });
    expect(code.length).toBeLessThan(MAX_LINK_CODE);
    expect(readAssignment(code).ok).toBe(true);
  });
});

describe("the id of an assignment", () => {
  it("is the same for the same contents, here and in the pupil's browser", () => {
    const { assignment, code } = make();
    expect(make().assignment.id).toBe(assignment.id);
    expect(readAssignment(code)).toMatchObject({ assignment: { id: assignment.id } });
    expect(assignment.id).toMatch(/^[a-z0-9.]{4,12}$/);
  });

  it("changes with any part of the contents", () => {
    const ids = [
      make(),
      make({ title: "Week 4" }),
      make({ note: "" }),
      make({ due: null }),
      make({ units: ["home-fj"] }),
      make({ stars: 3 }),
    ].map((m) => m.assignment.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("stays the same where some of the lessons are not known, so the results still belong together", () => {
    const old = readOk({ t: "Week 3", u: ["home-fj", "from-the-future"] });
    const other = readOk({ t: "Week 3", u: ["home-fj"] });
    expect(old.units).toEqual(other.units);
    expect(old.id).not.toBe(other.id);
  });
});

describe("a link that someone else wrote", () => {
  it("is broken when it is empty, cut short, or not an assignment at all", () => {
    expect(readAssignment("")).toEqual({ ok: false, reason: "empty" });
    expect(readAssignment("#")).toEqual({ ok: false, reason: "empty" });
    expect(readAssignment(make().code.slice(0, -9))).toEqual({ ok: false, reason: "damaged" });
    for (const value of [null, 5, "text", [], ["home-fj"], {}, { t: "No lessons" }, { u: ["home-fj"] }, { t: "", u: ["home-fj"] }]) {
      expect(readRaw(value), JSON.stringify(value)).toEqual({ ok: false, reason: "damaged" });
    }
  });

  it("says when it comes from a newer version of the site", () => {
    expect(readAssignment(make().code.replace(/^1\./, "2."))).toEqual({ ok: false, reason: "newer" });
  });

  it("is damaged when its lessons are not a list of 1 to 40 names", () => {
    const names = Array.from({ length: 41 }, (_, i) => `unit-${i}`);
    for (const u of ["home-fj", { 0: "home-fj" }, [], [5], ["home-fj", null], names]) {
      expect(readRaw({ t: "Week 3", u }), JSON.stringify(u)).toEqual({ ok: false, reason: "damaged" });
    }
  });

  it("leaves out lessons this site does not have and counts them", () => {
    const read = readOk({ t: "Week 3", u: ["home-fj", "no-such", "constructor", "home-fj"] });
    expect(read.units).toEqual(["home-fj"]);
    expect(read.unknown).toBe(2);
    // Whatever they are called.
    const odd = readOk({ t: "Week 3", u: ["__proto__", "home-fj", "Home-DK", "home fj <b>", "", "x".repeat(300)] });
    expect(odd.units).toEqual(["home-fj"]);
    expect(odd.unknown).toBe(5);
  });

  it("is broken when none of its lessons are left", () => {
    for (const u of [["no-such"], ["constructor"], ["Home-DK", "<b>"]]) {
      expect(readRaw({ t: "Week 3", u }), JSON.stringify(u)).toEqual({ ok: false, reason: "no-units" });
    }
  });

  it("has its text cleaned, and a day, a note or a number of stars that makes no sense left out", () => {
    const read = readOk({ t: "Week\u202e 3\n", n: 7, d: "next week", s: 9, u: ["home-fj"] });
    expect(read).toMatchObject({ title: "Week 3", note: "", due: null, stars: 1 });
    expect(readOk({ t: "Week 3", d: "2027-13-01", s: "2", u: ["home-fj"] })).toMatchObject({ due: null, stars: 1 });
    for (const d of ["0027-01-08", "0000-01-01", "9999-01-01"]) expect(readOk({ t: "Week 3", d, u: ["home-fj"] }).due, d).toBeNull();
    expect(readOk({ t: "T".repeat(500), n: "N".repeat(900), u: ["home-fj"] }).title).toHaveLength(60);
  });
});

describe("isDay", () => {
  it("knows the calendar", () => {
    for (const day of ["2026-12-27", "2028-02-29", "2027-01-01"]) expect(isDay(day), day).toBe(true);
    // 2027 is not a leap year; April has 30 days.
    for (const day of ["2027-02-29", "2027-04-31", "2027-00-10", "27-1-1", "2027-1-1", "", null, 20270101]) {
      expect(isDay(day), String(day)).toBe(false);
    }
  });

  it("knows only the years a class could mean: 2020 to 2100", () => {
    for (const day of ["2020-01-01", "2100-12-31"]) expect(isDay(day), day).toBe(true);
    for (const day of ["0000-01-01", "0027-01-08", "0099-12-31", "1927-01-08", "2019-12-31", "2101-01-01"]) {
      expect(isDay(day), day).toBe(false);
    }
  });
});

describe("minutesOf", () => {
  it("adds up the minutes the course gives each lesson", () => {
    // F and J takes 9 minutes, D and K takes 10: 9 + 10 = 19.
    expect(minutesOf(["home-fj", "home-dk"])).toBe(19);
    expect(minutesOf([])).toBe(0);
    expect(minutesOf(["no-such"])).toBe(0);
  });
});
