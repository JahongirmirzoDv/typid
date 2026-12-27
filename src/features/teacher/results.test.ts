import { describe, expect, it } from "vitest";
import { unitMeta } from "@/content/curriculum";
import { buildAllUnits } from "@/content/curriculum/build";
import type { ResultRow } from "@/store/db";
import type { UnitProgress } from "@/store/progress";
import { makeAssignment } from "./assignment";
import { RESULTS_VERSION, buildResults, isDone, lessonState, measuresAccuracy, resultsFileName, resultsText } from "./results";

const AT = Date.UTC(2026, 11, 27, 12);
const MINUTE = 60_000;

const saved = (patch: Partial<UnitProgress> = {}): UnitProgress => ({
  stars: 2,
  checkPassed: true,
  bestAccuracy: 96.5,
  bestWpm: 21,
  attempts: 1,
  completedAt: AT - 5 * MINUTE,
  ...patch,
});
type Row = Pick<ResultRow, "at" | "kind" | "info" | "durationMs">;
const row = (unit: string, minutesAgo: number, durationMs: number, kind: Row["kind"] = "lesson"): Row => ({
  at: AT - minutesAgo * MINUTE,
  kind,
  info: { unit, layout: "qwerty" },
  durationMs,
});

function assignmentOf(units: string[], stars: 1 | 2 | 3 = 1) {
  const made = makeAssignment({ title: "Week 3", note: "Only the teacher's words", due: null, units, stars });
  if (!made.ok) throw new Error(made.problem);
  return made.assignment;
}

describe("lessonState", () => {
  it("reads the stars, the accuracy and whether the lesson is learned from saved progress", () => {
    expect(lessonState("home-fj", saved())).toEqual({ id: "home-fj", stars: 2, learned: true, accuracy: 96.5, wpm: null });
  });

  it("knows a lesson that was never opened", () => {
    expect(lessonState("home-fj", undefined)).toEqual({ id: "home-fj", stars: 0, learned: false, accuracy: null, wpm: null });
  });

  it("keeps the accuracy of a try that was not enough", () => {
    expect(lessonState("home-fj", saved({ stars: 0, checkPassed: false, bestAccuracy: 71 }))).toMatchObject({ stars: 0, learned: false, accuracy: 71 });
  });

  it("gives a speed only where the course shows one: from the Fluency stage on", () => {
    expect(lessonState("fluency-top-100", saved())).toMatchObject({ wpm: 21 });
    expect(lessonState("caps-review", saved())).toMatchObject({ wpm: null });
    expect(lessonState("fluency-top-100", saved({ bestWpm: 0 }))).toMatchObject({ wpm: null });
  });

  it("gives no accuracy for a lesson that measures none, though the course stores 100 for it", () => {
    expect(lessonState("keyboard-tour", saved({ stars: 3, bestAccuracy: 100 }))).toMatchObject({ stars: 3, learned: true, accuracy: null });
  });

  it("gives no accuracy when the scored steps were skipped: the course stores 0 where nothing was measured", () => {
    const skipped = saved({ stars: 0, checkPassed: false, bestAccuracy: 0, bestWpm: 0 });
    expect(lessonState("home-fj", skipped)).toEqual({ id: "home-fj", stars: 0, learned: false, accuracy: null, wpm: null });
  });

  it("is not upset by damaged progress", () => {
    const damaged = { stars: "3", checkPassed: "yes", bestAccuracy: Number.NaN, bestWpm: null } as unknown as UnitProgress;
    expect(lessonState("fluency-top-100", damaged)).toEqual({ id: "fluency-top-100", stars: 0, learned: false, accuracy: null, wpm: null });
  });
});

describe("measuresAccuracy", () => {
  it("is false for exactly the lessons with no scored typing and no key check", () => {
    for (const unit of buildAllUnits()) {
      const measured = unit.steps.some((s) => (s.kind === "type" && s.scored) || s.kind === "check");
      expect(measuresAccuracy(unitMeta(unit.id)!), unit.id).toBe(measured);
    }
  });
});

describe("isDone", () => {
  it("means learned when one star is asked for, and that many stars when more are", () => {
    const two = lessonState("home-fj", saved({ stars: 2 }));
    expect(isDone(two, 1)).toBe(true);
    expect(isDone(two, 2)).toBe(true);
    expect(isDone(two, 3)).toBe(false);
    expect(isDone(lessonState("home-fj", saved({ stars: 3, checkPassed: false })), 1)).toBe(false);
    expect(isDone(lessonState("home-fj", undefined), 1)).toBe(false);
  });
});

describe("buildResults", () => {
  const assignment = assignmentOf(["home-fj", "home-dk"], 2);
  const progress = {
    units: { "home-fj": saved({ stars: 3 }), "home-sl": saved() },
    lessons: {
      "home-fj.2": { done: true, accuracy: 100, wpm: 10, at: AT - 4 * MINUTE },
      "home-dk.1": { done: true, accuracy: 100, wpm: 10, at: AT - 90 * MINUTE },
      "home-sl.1": { done: true, accuracy: 100, wpm: 10, at: AT },
    },
  };
  const rows: Row[] = [
    row("home-fj", 6, 90_000),
    row("home-fj", 3, 96_000),
    row("home-sl", 1, 600_000),
    row("home-fj", 2, 600_000, "practice"),
    { at: AT, kind: "test", durationMs: 30_000 },
  ];
  const file = buildResults({ assignment, name: "  Zoë\n B ", progress, rows, at: AT });

  it("says what it is, for which assignment, from whom and when", () => {
    expect(file).toMatchObject({
      what: "typid-assignment-results",
      version: RESULTS_VERSION,
      assignment: { id: assignment.id, title: "Week 3", stars: 2 },
      name: "Zoë B",
      madeAt: AT,
    });
  });

  it("holds each lesson of the assignment: its state, when it was last done and the minutes spent", () => {
    expect(file.lessons).toEqual([
      // 90 s + 96 s = 186 s = 3.1 minutes; the newest saved run was three minutes ago.
      { id: "home-fj", stars: 3, learned: true, accuracy: 96.5, wpm: null, lastAt: AT - 3 * MINUTE, minutes: 3.1 },
      // Never finished, but a step of it was done an hour and a half ago.
      { id: "home-dk", stars: 0, learned: false, accuracy: null, wpm: null, lastAt: AT - 90 * MINUTE, minutes: 0 },
    ]);
  });

  it("holds nothing else: no other lesson, no note, nothing the browser knows besides", () => {
    expect(Object.keys(file).sort()).toEqual(["assignment", "lessons", "madeAt", "name", "version", "what"]);
    const text = resultsText(file);
    for (const other of ["home-sl", "Only the teacher's words", "qwerty", "practice"]) expect(text).not.toContain(other);
    expect(JSON.parse(text)).toEqual(file);
  });

  it("has no last time for a lesson that was never opened", () => {
    const fresh = buildResults({ assignment, name: "Sam", progress: { units: {}, lessons: {} }, rows: [], at: AT });
    expect(fresh.lessons.map((l) => l.lastAt)).toEqual([null, null]);
  });

  it("does not count time that makes no sense", () => {
    const bad = [row("home-fj", 1, Number.NaN), row("home-fj", 1, -5000), row("home-fj", 1, 60_000)];
    expect(buildResults({ assignment, name: "Sam", progress, rows: bad, at: AT }).lessons[0].minutes).toBe(1);
  });

  it("finds the steps of a lesson by its name and a dot, as the course names them", () => {
    for (const unit of buildAllUnits()) for (const step of unit.steps) expect(step.id.startsWith(`${unit.id}.`), step.id).toBe(true);
  });
});

describe("resultsFileName", () => {
  it("names the pupil and the assignment in letters any system takes", () => {
    expect(resultsFileName("Ada", "Week 3: home row")).toBe("typid-ada-week-3-home-row.json");
    expect(resultsFileName("Zoë O'Brien", "  Übung/1 ")).toBe("typid-zoë-o-brien-übung-1.json");
    expect(resultsFileName("Аня", "Неделя 3")).toBe("typid-аня-неделя-3.json");
    expect(resultsFileName("../..\\x", "a:b*?")).toBe("typid-x-a-b.json");
  });

  it("leaves out a part that has no letters", () => {
    expect(resultsFileName("🎹", "Week 3")).toBe("typid-week-3.json");
    expect(resultsFileName("🎹", "!!!")).toBe("typid-results.json");
  });

  it("stays short enough for a file system: at most 255 bytes", () => {
    const name = resultsFileName("学".repeat(40), "学".repeat(60));
    expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
  });
});
