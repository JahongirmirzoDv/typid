"use client";

import { useEffect, useState } from "react";
import type { Profile } from "@/store/progress";
import { firstUnitAhead, type UnitRef } from "./banner";

/** As much of the course as the test page needs: the unit titles, and which unit comes next. */
export interface Course {
  units: readonly UnitRef[];
  /** The unit "Continue" opens for this learner, or `null` when the course is finished. */
  nextId(completed: ReadonlySet<string>, profile: Profile | null): string | null;
}

const NO_COURSE: Course = { units: [], nextId: () => null };

/**
 * The course outline, fetched as its own chunk and only when asked for, so a
 * visitor who just wants a typing test never downloads it. `null` while it
 * loads; an empty course if it cannot be loaded.
 */
export function useCourseOutline(enabled: boolean): Course | null {
  const [course, setCourse] = useState<Course | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    import("@/content/curriculum")
      .then(({ UNIT_LIST, firstUnitFor, nextUnitId }) => {
        if (!live) return;
        const units = UNIT_LIST ?? [];
        setCourse({
          units,
          // Onwards from where this learner was placed; once that stretch is done, whatever is left.
          nextId: (completed, profile) => firstUnitAhead(units, completed, firstUnitFor(profile)) ?? nextUnitId(completed),
        });
      })
      .catch(() => {
        if (live) setCourse(NO_COURSE);
      });
    return () => {
      live = false;
    };
  }, [enabled]);

  return course;
}
