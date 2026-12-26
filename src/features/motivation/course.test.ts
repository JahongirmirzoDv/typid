import { describe, expect, it } from "vitest";
import { courseFacts, type StageRef, type UnitRef } from "./course";

const STAGES: StageRef[] = [
  { id: "keyboard", core: true },
  { id: "home", core: true },
  { id: "numbers", core: false },
  { id: "mastery", core: false },
];

const UNITS: UnitRef[] = [
  { id: "tour", stage: "keyboard" },
  { id: "posture", stage: "keyboard" },
  { id: "home-fj", stage: "home" },
  { id: "home-dk", stage: "home" },
  { id: "num-47", stage: "numbers" },
  { id: "endurance", stage: "mastery" },
  { id: "final-exam", stage: "mastery" },
];

const passed = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { checkPassed: true }]));
const facts = (progress: Record<string, { checkPassed: boolean }>) => courseFacts(STAGES, UNITS, progress);

describe("courseFacts", () => {
  it("is empty for a learner who has not started", () => {
    expect(facts({})).toEqual({
      unitsCompleted: 0,
      stagesCompleted: [],
      coreComplete: false,
      courseComplete: false,
      finalExamPassed: false,
    });
  });

  it("counts units whose key check is passed", () => {
    expect(facts(passed("tour", "home-fj")).unitsCompleted).toBe(2);
  });

  it("does not count a unit that was opened but not passed", () => {
    expect(facts({ tour: { checkPassed: false } }).unitsCompleted).toBe(0);
  });

  it("ignores saved units the course no longer has", () => {
    expect(facts(passed("tour", "long-gone")).unitsCompleted).toBe(1);
  });

  it("completes a stage only when every one of its units is passed", () => {
    expect(facts(passed("tour")).stagesCompleted).toEqual([]);
    expect(facts(passed("tour", "posture")).stagesCompleted).toEqual(["keyboard"]);
  });

  it("lists completed stages in course order, whatever order they were done in", () => {
    expect(facts(passed("num-47", "tour", "posture")).stagesCompleted).toEqual(["keyboard", "numbers"]);
  });

  it("completes the core path when every core stage is completed", () => {
    expect(facts(passed("tour", "posture", "home-fj")).coreComplete).toBe(false);
    const core = facts(passed("tour", "posture", "home-fj", "home-dk"));
    expect(core.coreComplete).toBe(true);
    expect(core.courseComplete).toBe(false);
  });

  it("completes the course when every stage is completed", () => {
    const all = facts(passed(...UNITS.map((u) => u.id)));
    expect(all).toEqual({
      unitsCompleted: 7,
      stagesCompleted: ["keyboard", "home", "numbers", "mastery"],
      coreComplete: true,
      courseComplete: true,
      finalExamPassed: true,
    });
  });

  it("knows the final exam as the last unit of the course", () => {
    expect(facts(passed("endurance")).finalExamPassed).toBe(false);
    const jumped = facts(passed("final-exam"));
    expect(jumped.finalExamPassed).toBe(true);
    expect(jumped.courseComplete).toBe(false);
  });

  it("completes nothing when the course list is empty", () => {
    expect(courseFacts([], [], passed("tour"))).toEqual({
      unitsCompleted: 0,
      stagesCompleted: [],
      coreComplete: false,
      courseComplete: false,
      finalExamPassed: false,
    });
    // A stage with no units is not a completed stage.
    expect(courseFacts(STAGES, [], {}).stagesCompleted).toEqual([]);
    expect(courseFacts(STAGES, [], {}).coreComplete).toBe(false);
  });
});
