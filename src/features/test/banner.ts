/** Decides what the slim banner above the test says: start the course, practise today, or carry on with the course. */
import { isVimUnitId } from "@/features/vim/notes";
import type { Profile } from "@/store/progress";

/** As much of a course unit as the banner needs. */
export interface UnitRef {
  id: string;
  title: string;
}

export interface LearnBanner {
  kind: "start" | "practice" | "continue";
  text: string;
  href: string;
}

/** True once the learner has touched any unit or lesson of the typing course. Vim is a course of its own. */
export function hasCourseProgress(progress: { units: object; lessons: object }): boolean {
  return Object.keys(progress.units).some((id) => !isVimUnitId(id)) || Object.keys(progress.lessons).length > 0;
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

/** The daily session: reviews of the keys that are due, then the next unit, a weak-key drill and real text. */
const TODAY = "/today/";

/**
 * - A visitor with no course progress is invited to start learning.
 * - Somebody who said on the start page that they type already is not asked
 *   whether they are new: they are offered today's practice, which fits what
 *   they said and also begins the course for those who want it.
 * - A learner mid-course is sent to today's session, which runs the reviews
 *   that are due before it offers their next unit. A link straight to the unit
 *   would skip those reviews. If the next unit cannot be found (the course
 *   list is empty or out of date) the link goes to the course page.
 * - A learner who has finished the course sees nothing.
 */
export function learnBanner(input: {
  started: boolean;
  /** What the learner said on the start page; `null` when they said nothing. */
  profile: Profile | null;
  units: readonly UnitRef[];
  /** The id of the next unit to take; `null` when the course is finished or unknown. */
  nextId: string | null;
}): LearnBanner | null {
  if (!input.started && input.profile !== null && input.profile !== "new") {
    return { kind: "practice", text: "Today's practice", href: TODAY };
  }
  if (!input.started) {
    return { kind: "start", text: "New to touch typing? Start learning — it is free.", href: "/learn/" };
  }
  const next = input.nextId === null ? undefined : input.units.find((u) => u.id === input.nextId);
  if (next) return { kind: "continue", text: "Continue today's session", href: TODAY };
  // No list to look in, or an id it does not know: we cannot tell where they are, so offer the course.
  if (input.units.length === 0 || input.nextId !== null) {
    return { kind: "continue", text: "Continue learning", href: "/learn/" };
  }
  return null;
}
