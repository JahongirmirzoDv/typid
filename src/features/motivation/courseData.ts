import type { Progress } from "@/store/progress";
import { courseFacts, type CourseFacts, type StageRef, type UnitRef } from "./course";

/** As much of the course as this feature needs. */
export interface Course {
  /** Reads a learner's place in the course from their saved unit progress. */
  facts(units: Progress["units"]): CourseFacts;
  /** Ids of the units that end in a timed test: the checkpoints and the final exam. */
  checkpointIds: ReadonlySet<string>;
}

interface Outline {
  stages: readonly StageRef[];
  units: readonly (UnitRef & { kind: string })[];
}

let outline: Promise<Outline> | null = null;

/**
 * The course outline, fetched as its own chunk the first time it is needed, so
 * pages that only show a typing test do not carry it.
 */
function loadOutline(): Promise<Outline> {
  if (outline) return outline;
  const loading = import("@/content/curriculum").then((m) => ({ stages: m.STAGES, units: m.UNIT_LIST }));
  outline = loading;
  // A failed download is tried again next time rather than remembered.
  loading.catch(() => {
    if (outline === loading) outline = null;
  });
  return loading;
}

function courseFrom({ stages, units }: Outline): Course {
  return {
    facts: (progress) => courseFacts(stages, units, progress),
    checkpointIds: new Set(units.filter((u) => u.kind === "checkpoint").map((u) => u.id)),
  };
}

/**
 * Loads the course. Never rejects: if the outline cannot be loaded the course
 * is empty, so nothing is claimed that cannot be checked.
 */
export async function loadCourse(): Promise<Course> {
  try {
    return courseFrom(await loadOutline());
  } catch {
    return courseFrom({ stages: [], units: [] });
  }
}
