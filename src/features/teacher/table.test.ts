import { describe, expect, it } from "vitest";
import type { StarsAsked } from "./assignment";
import type { LessonResult, ResultsFile } from "./results";
import { groupFiles, groupToCsv, tableFileName } from "./table";

const AT = Date.UTC(2026, 11, 27, 12);
const HOUR = 3_600_000;

const lesson = (id: string, stars: 0 | 1 | 2 | 3, patch: Partial<LessonResult> = {}): LessonResult => ({
  id,
  stars,
  learned: stars > 0,
  accuracy: stars > 0 ? 97 : null,
  wpm: null,
  lastAt: stars > 0 ? AT - HOUR : null,
  minutes: stars > 0 ? 6.4 : 0,
  ...patch,
});

function handIn(name: string, lessons: LessonResult[], patch: { at?: number; id?: string; title?: string; stars?: StarsAsked } = {}): ResultsFile {
  return {
    what: "typid-assignment-results",
    version: 1,
    assignment: { id: patch.id ?? "3k.1abc", title: patch.title ?? "Week 3", stars: patch.stars ?? 1 },
    name,
    madeAt: patch.at ?? AT,
    lessons,
  };
}

const BOTH = [lesson("home-fj", 3), lesson("home-dk", 1)];
const ONE = [lesson("home-fj", 2), lesson("home-dk", 0)];

describe("groupFiles", () => {
  it("makes one row for each pupil, sorted by name, and counts the pupils who are finished", () => {
    const [group, ...rest] = groupFiles([handIn("sam", BOTH), handIn("Zoë", ONE), handIn("Ada", BOTH), handIn("Émile", ONE)]);
    expect(rest).toEqual([]);
    expect(group).toMatchObject({ id: "3k.1abc", title: "Week 3", stars: 1, units: ["home-fj", "home-dk"], finished: 2, replaced: [] });
    expect(group.rows.map((r) => [r.name, r.done, r.finished])).toEqual([
      ["Ada", 2, true],
      ["Émile", 1, false],
      ["sam", 2, true],
      ["Zoë", 1, false],
    ]);
  });

  it("sorts numbers in names as numbers", () => {
    const [group] = groupFiles(["Pupil 10", "Pupil 9", "Pupil 1"].map((name) => handIn(name, ONE)));
    expect(group.rows.map((r) => r.name)).toEqual(["Pupil 1", "Pupil 9", "Pupil 10"]);
  });

  it("adds up the minutes of a pupil's lessons", () => {
    // 6.4 + 3.3 = 9.7, without the 9.700000000000001 of floating point.
    const [group] = groupFiles([handIn("Ada", [lesson("home-fj", 3), lesson("home-dk", 1, { minutes: 3.3 })])]);
    expect(group.rows[0].minutes).toBe(9.7);
  });

  it("counts a lesson as done only with the stars the teacher asked for", () => {
    const [group] = groupFiles([handIn("Ada", BOTH, { stars: 2 }), handIn("Sam", [lesson("home-fj", 2), lesson("home-dk", 3)], { stars: 2 })]);
    expect(group.rows.map((r) => [r.name, r.done, r.finished])).toEqual([
      ["Ada", 1, false],
      ["Sam", 2, true],
    ]);
    expect(group.finished).toBe(1);
  });

  it("counts the newer of two files with the same name, and says whose were replaced", () => {
    const older = handIn("ada ", ONE, { at: AT - HOUR });
    const newer = handIn("Ada", BOTH);
    for (const files of [[older, newer], [newer, older]]) {
      const [group] = groupFiles(files);
      expect(group.rows).toHaveLength(1);
      expect(group.rows[0]).toMatchObject({ name: "Ada", done: 2, madeAt: AT });
      expect(group.replaced).toEqual(["Ada"]);
    }
  });

  it("says nothing when the very same file was opened twice", () => {
    const [group] = groupFiles([handIn("Ada", BOTH), handIn("Ada", BOTH)]);
    expect(group.rows).toHaveLength(1);
    expect(group.replaced).toEqual([]);
  });

  it("keeps the files of another assignment apart, under their own title, the bigger set first", () => {
    const files = [
      handIn("Ada", BOTH, { id: "2z.old", title: "Week 2" }),
      handIn("Ada", BOTH),
      handIn("Sam", ONE),
    ];
    const groups = groupFiles(files);
    expect(groups.map((g) => [g.title, g.rows.length])).toEqual([
      ["Week 3", 2],
      ["Week 2", 1],
    ]);
    expect(groups.every((g) => g.replaced.length === 0)).toBe(true);
  });

  it("keeps two assignments with the same title apart, and marks them", () => {
    const groups = groupFiles([handIn("Ada", BOTH), handIn("Sam", BOTH, { id: "9x.new" }), handIn("Kim", BOTH, { id: "7y.x", title: "Week 1" })]);
    expect(groups.map((g) => [g.title, g.sameTitle])).toEqual([
      ["Week 1", false],
      ["Week 3", true],
      ["Week 3", true],
    ]);
  });

  it("does not let one changed file change the table of the others", () => {
    const changed = handIn("Mal", [lesson("home-fj", 3), lesson("home-dk", 3), lesson("home-sl", 3)], { title: "Silly", stars: 3 });
    const [group] = groupFiles([changed, handIn("Ada", BOTH), handIn("Sam", BOTH)]);
    expect(group).toMatchObject({ title: "Week 3", stars: 1, units: ["home-fj", "home-dk"], finished: 3 });
    expect(group.rows.find((r) => r.name === "Mal")?.done).toBe(2);
  });

  it("counts the lessons this copy of the site does not have, though they get no column", () => {
    const [group] = groupFiles([
      handIn("Ada", [...BOTH, lesson("brand-new-lesson", 0)]),
      handIn("Sam", [...BOTH, lesson("brand-new-lesson", 2)]),
    ]);
    expect(group).toMatchObject({ units: ["home-fj", "home-dk"], unknown: 1, finished: 1 });
    expect(group.rows.map((r) => [r.name, r.lessons.length, r.done, r.finished, r.minutes])).toEqual([
      // 6.4 + 6.4 = 12.8 minutes, and 6.4 more in the lesson only Sam did: 19.2.
      ["Ada", 2, 2, false, 12.8],
      ["Sam", 2, 3, true, 19.2],
    ]);
  });

  it("knows from the teacher's own assignment how many of its lessons are not here", () => {
    const mine = { id: "3k.1abc", title: "Week 3", stars: 1 as const, units: ["home-fj", "home-dk"], unknown: 1 };
    const more = [lesson("brand-new-lesson", 2), lesson("made-up", 2)];
    const [group] = groupFiles([handIn("Ada", BOTH), handIn("Mal", [...ONE, ...more]), handIn("Sam", [...BOTH, more[0]])], [mine]);
    expect(group).toMatchObject({ unknown: 1, finished: 1 });
    // Mal's file has a lesson too many. Only one is missing here, so only one counts: 1 + 1 = 2 of 3.
    expect(group.rows.map((r) => [r.name, r.done, r.finished])).toEqual([
      ["Ada", 2, false],
      ["Mal", 2, false],
      ["Sam", 3, true],
    ]);
  });

  it("does not count a lesson that is not in the teacher's own assignment", () => {
    const mine = { id: "3k.1abc", title: "Week 3", stars: 1 as const, units: ["home-fj", "home-dk"], unknown: 0 };
    const [group] = groupFiles([handIn("Mal", [...ONE, lesson("made-up", 3)])], [mine]);
    expect(group).toMatchObject({ unknown: 0, finished: 0 });
    expect(group.rows[0]).toMatchObject({ done: 1, finished: false, minutes: 6.4 });
  });

  it("goes by the teacher's own assignment where this browser still has it", () => {
    const mine = { id: "3k.1abc", title: "Week 3", stars: 1 as const, units: ["home-fj", "home-dk"], unknown: 0 };
    const changed = [handIn("Mal", [lesson("home-fj", 3)], { title: "Silly" })];
    const [group] = groupFiles(changed, [mine]);
    expect(group).toMatchObject({ title: "Week 3", units: ["home-fj", "home-dk"], finished: 0 });
    // The lesson the file leaves out is not done.
    expect(group.rows[0].lessons).toEqual([lesson("home-fj", 3), null]);
  });

  it("has nothing to show for no files", () => {
    expect(groupFiles([])).toEqual([]);
  });
});

describe("groupToCsv", () => {
  const stamp = (at: number) => new Date(at).toISOString().slice(0, 16).replace("T", " ");

  it("writes one line for each pupil, with the stars, accuracy and last day of each lesson", () => {
    const [group] = groupFiles([handIn("Zoë", ONE), handIn("Ada", BOTH)]);
    expect(groupToCsv(group, stamp).split("\r\n")).toEqual([
      "\ufeffname,lessons done,lessons,minutes,handed in,6 F and J: stars,6 F and J: accuracy,6 F and J: last done,7 D and K: stars,7 D and K: accuracy,7 D and K: last done",
      "Ada,2,2,12.8,2026-12-27 12:00,3,97,2026-12-27 11:00,1,97,2026-12-27 11:00",
      "Zoë,1,2,6.4,2026-12-27 12:00,2,97,2026-12-27 11:00,0,,",
      "",
    ]);
  });

  it("has the best speed too for a lesson that shows one", () => {
    const [group] = groupFiles([handIn("Ada", [lesson("fluency-top-100", 3, { wpm: 24.456 })])]);
    const [head, ada] = groupToCsv(group, stamp).split("\r\n");
    expect(head).toContain("Top 100 words: accuracy,44 Top 100 words: speed (wpm),");
    expect(ada).toContain(",3,97,24.46,");
  });

  it("does not let a name run as a formula or break the table", () => {
    const [group] = groupFiles([handIn('=HYPERLINK("http://x","y")', ONE), handIn("Ada, B", ONE), handIn("@sum", ONE)]);
    const names = groupToCsv(group, stamp).split("\r\n").slice(1, 4);
    expect(names.some((line) => line.startsWith("'@sum,"))).toBe(true);
    expect(names.some((line) => line.startsWith('"\'=HYPERLINK(""http://x"",""y"")",'))).toBe(true);
    expect(names.some((line) => line.startsWith('"Ada, B",'))).toBe(true);
  });

  it("counts the lessons this copy of the site does not have", () => {
    const [group] = groupFiles([handIn("Ada", [...BOTH, lesson("brand-new-lesson", 0)])]);
    const [head, ada] = groupToCsv(group, stamp).split("\r\n");
    expect(head).not.toContain("brand-new-lesson");
    expect(ada).toMatch(/^Ada,2,3,12\.8,/);
  });

  it("leaves the cells of a missing lesson empty", () => {
    const mine = { id: "3k.1abc", title: "Week 3", stars: 1 as const, units: ["home-fj", "home-dk"], unknown: 0 };
    const [group] = groupFiles([handIn("Ada", [lesson("home-fj", 3)])], [mine]);
    expect(groupToCsv(group, stamp).split("\r\n")[1]).toBe("Ada,1,2,6.4,2026-12-27 12:00,3,97,2026-12-27 11:00,,,");
  });
});

describe("tableFileName", () => {
  it("names the assignment", () => {
    expect(tableFileName("Week 3: home row")).toBe("typid-week-3-home-row.csv");
    expect(tableFileName("!!!")).toBe("typid-results.csv");
  });
});
