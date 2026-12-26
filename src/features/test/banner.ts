/** Decides what the slim banner above the test says: start the course, or carry on with it. */

/** As much of a course unit as the banner needs. */
export interface UnitRef {
  id: string;
  title: string;
}

export interface LearnBanner {
  kind: "start" | "continue";
  text: string;
  href: string;
}

/** True once the learner has touched any unit or lesson of the course. */
export function hasCourseProgress(progress: { units: object; lessons: object }): boolean {
  return Object.keys(progress.units).length > 0 || Object.keys(progress.lessons).length > 0;
}

/**
 * The first unit not yet learned, looking from `startId` onwards (from the
 * beginning when it is `null` or unknown). `null` when nothing is left from
 * there on. A learner who said they already type is placed part-way into the
 * course, and their "Continue" must not send them back to unit one.
 */
export function firstUnitAhead(
  units: readonly UnitRef[],
  completed: ReadonlySet<string>,
  startId: string | null,
): string | null {
  const start = startId === null ? -1 : units.findIndex((u) => u.id === startId);
  return units.slice(Math.max(0, start)).find((u) => !completed.has(u.id))?.id ?? null;
}

/**
 * - A visitor with no course progress is invited to start learning.
 * - A learner mid-course is pointed at their next unit. If that unit cannot be
 *   found (the course list is empty or out of date) the link goes to the course page.
 * - A learner who has finished the course sees nothing.
 */
export function learnBanner(input: {
  started: boolean;
  units: readonly UnitRef[];
  /** The id of the next unit to take; `null` when the course is finished or unknown. */
  nextId: string | null;
}): LearnBanner | null {
  if (!input.started) {
    return { kind: "start", text: "New to touch typing? Start learning — it is free.", href: "/learn/" };
  }
  const next = input.nextId === null ? undefined : input.units.find((u) => u.id === input.nextId);
  if (next) return { kind: "continue", text: `Continue: ${next.title}`, href: `/learn/${next.id}/` };
  // No list to look in, or an id it does not know: we cannot tell where they are, so offer the course.
  if (input.units.length === 0 || input.nextId !== null) {
    return { kind: "continue", text: "Continue learning", href: "/learn/" };
  }
  return null;
}
