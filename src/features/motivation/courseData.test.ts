import { describe, expect, it } from "vitest";
import { STAGES, UNIT_LIST, unitsOfStage } from "@/content/curriculum";
import { DEFAULT_PROGRESS, mergeUnit, type Progress } from "@/store/progress";
import { loadCourse } from "./courseData";

const passed = (ids: readonly string[]): Progress["units"] =>
  Object.fromEntries(ids.map((id) => [id, mergeUnit(undefined, { stars: 1, checkPassed: true, accuracy: 96, wpm: 20, at: 1 })]));

describe("loadCourse, on the real course", () => {
  it("finds nothing completed for a new learner", async () => {
    const course = await loadCourse();
    expect(course.facts(DEFAULT_PROGRESS.units)).toEqual({
      unitsCompleted: 0,
      stagesCompleted: [],
      coreComplete: false,
      courseComplete: false,
      finalExamPassed: false,
    });
  });

  it("completes a stage when all of its units are passed", async () => {
    const course = await loadCourse();
    const home = unitsOfStage("home").map((u) => u.id);
    expect(course.facts(passed(home)).stagesCompleted).toEqual(["home"]);
    expect(course.facts(passed(home.slice(1))).stagesCompleted).toEqual([]);
  });

  it("completes the core path with stages 0 to 4, and the course with all twelve", async () => {
    const course = await loadCourse();
    const core = STAGES.filter((s) => s.core).flatMap((s) => unitsOfStage(s.id).map((u) => u.id));
    expect(course.facts(passed(core))).toMatchObject({ coreComplete: true, courseComplete: false, finalExamPassed: false });
    const all = course.facts(passed(UNIT_LIST.map((u) => u.id)));
    expect(all).toMatchObject({ unitsCompleted: UNIT_LIST.length, coreComplete: true, courseComplete: true });
    expect(all.stagesCompleted).toEqual(STAGES.map((s) => s.id));
  });

  it("takes the final exam to be the last unit of the course", async () => {
    const course = await loadCourse();
    expect(UNIT_LIST.at(-1)?.id).toBe("mastery-final-exam");
    expect(course.facts(passed(["mastery-final-exam"])).finalExamPassed).toBe(true);
  });

  it("knows the checkpoints, whose timed tests count towards a certificate", async () => {
    const { checkpointIds } = await loadCourse();
    expect(checkpointIds.has("mastery-final-exam")).toBe(true);
    expect(checkpointIds.has("home-fj")).toBe(false);
    expect(checkpointIds.size).toBe(UNIT_LIST.filter((u) => u.kind === "checkpoint").length);
  });
});
