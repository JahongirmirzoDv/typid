/**
 * How far a learner is through the course, worked out from the course list
 * and the saved unit progress. Pure: both are passed in.
 */
import type { StageId } from "@/content/curriculum/types";
import type { CourseTotals } from "./totals";

/** As much of a stage as is needed here. */
export interface StageRef {
  id: StageId;
  /** True for the stages of the core path. */
  core: boolean;
}

/** As much of a unit as is needed here. */
export interface UnitRef {
  id: string;
  stage: StageId;
}

export interface CourseFacts extends CourseTotals {
  /** True when the last unit of the course, the final exam, is passed. */
  finalExamPassed: boolean;
}

/**
 * A unit counts once its key check is passed. A stage is completed when every
 * unit in it counts; the core path when every core stage is; the course when
 * every stage is. `stages` and `units` must be in course order.
 */
export function courseFacts(
  stages: readonly StageRef[],
  units: readonly UnitRef[],
  progress: Readonly<Record<string, { checkPassed: boolean } | undefined>>,
): CourseFacts {
  const done = (id: string) => progress[id]?.checkPassed === true;

  const stagesCompleted = stages
    .filter((s) => {
      const own = units.filter((u) => u.stage === s.id);
      return own.length > 0 && own.every((u) => done(u.id));
    })
    .map((s) => s.id);

  const completed = new Set(stagesCompleted);
  const core = stages.filter((s) => s.core);
  const last = units.at(-1);

  return {
    unitsCompleted: units.filter((u) => done(u.id)).length,
    stagesCompleted,
    coreComplete: core.length > 0 && core.every((s) => completed.has(s.id)),
    courseComplete: stages.length > 0 && stages.every((s) => completed.has(s.id)),
    finalExamPassed: last !== undefined && done(last.id),
  };
}
