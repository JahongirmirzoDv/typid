"use client";

import { knownKeysFor } from "@/features/onboarding/start";
import { useMemo } from "react";
import { UNIT_LIST, firstUnitFor, knownKeysAfter, nextUnitId, unitMeta, type UnitMeta } from "@/content/curriculum";
import { useProgress, type Profile, type Progress, type UnitProgress } from "@/store/progress";

/**
 * Where the learner is in the course: which units count as learned, what
 * comes next, which keys they know, and the totals. Plain functions take the
 * saved unit progress; `useCourse` reads it from the store for components.
 */

/** A unit as the course index lists it (no steps: those are built per lesson page). */
export type CourseUnit = UnitMeta;

type Units = Progress["units"];

/** Ids of the units that count as learned (key check or final quiz passed), in course order. */
export function completedUnitIds(units: Units): string[] {
  return UNIT_LIST.filter((u) => units[u.id]?.checkPassed === true).map((u) => u.id);
}

/**
 * The unit "Continue" opens: the first in course order that is not learned
 * yet, or null when all are. Someone who said they already type starts further
 * in (`firstUnitFor`); the units before that point are offered last, not first.
 */
export function nextUnit(units: Units, profile: Profile | null = null): CourseUnit | null {
  const done = new Set(completedUnitIds(units));
  const start = UNIT_LIST.findIndex((u) => u.id === firstUnitFor(profile));
  const ahead = UNIT_LIST.slice(Math.max(0, start)).find((u) => !done.has(u.id));
  if (ahead) return ahead;
  const id = nextUnitId(done);
  return id === null ? null : (unitMeta(id) ?? null);
}

/**
 * The unit to offer when unit `id` has just been finished: the one that
 * follows it in the course, or, when that one is already learned (or `id` was
 * the last), wherever "Continue" points. Null when there is nothing left.
 */
export function unitAfter(id: string, units: Units, profile: Profile | null = null): CourseUnit | null {
  const at = UNIT_LIST.findIndex((u) => u.id === id);
  const following = at >= 0 ? UNIT_LIST[at + 1] : undefined;
  if (following && units[following.id]?.checkPassed !== true) return following;
  const next = nextUnit(units, profile);
  return next && next.id !== id ? next : null;
}

/** The characters the learner has been taught so far, in course order (Space included). */
export function knownKeys(units: Units): string[] {
  return knownKeysAfter(completedUnitIds(units));
}

export interface CourseCounts {
  /** Units in the course. */
  units: number;
  /** Units that count as learned. */
  learned: number;
  /** Units opened at least once. */
  tried: number;
  stars: number;
  maxStars: number;
  /** Share of the course learned, 0 to 1. */
  fraction: number;
}

export function courseCounts(units: Units): CourseCounts {
  let learned = 0;
  let tried = 0;
  let stars = 0;
  for (const u of UNIT_LIST) {
    const p: UnitProgress | undefined = units[u.id];
    if (!p) continue;
    tried++;
    stars += p.stars;
    if (p.checkPassed) learned++;
  }
  const total = UNIT_LIST.length;
  return { units: total, learned, tried, stars, maxStars: total * 3, fraction: total === 0 ? 0 : learned / total };
}

export interface Course {
  /** False until saved progress has loaded; until then everything reads as a fresh start. */
  ready: boolean;
  /** True once the learner has finished at least one run through any unit. */
  started: boolean;
  /** Saved progress by unit id. */
  progress: Units;
  /** In course order. */
  completedUnitIds: string[];
  /** Null when the whole course is learned. */
  nextUnit: CourseUnit | null;
  /** Characters taught so far, in course order (Space included). The same list until a key is added. */
  knownKeys: string[];
  counts: CourseCounts;
}

/**
 * The first of these lists for as long as the next ones hold the same. Progress
 * is replaced whenever another tab or device saved some, mostly with nothing
 * new in it, and texts are built from the known keys: a new list is a new text.
 */
function useSameWhileEqual(list: string[]): string[] {
  const json = JSON.stringify(list);
  return useMemo(() => JSON.parse(json) as string[], [json]);
}

/** The learner's place in the course. Reads as a fresh start while prerendering and until progress has loaded. */
export function useCourse(): Course {
  const ready = useProgress((s) => s.hydrated);
  const progress = useProgress((s) => s.units);
  const profile = useProgress((s) => s.profile);
  // Someone who said they already touch-type knows every letter from the start.
  const known = useSameWhileEqual(useMemo(() => knownKeysFor(profile, knownKeys(progress)), [profile, progress]));
  return useMemo(() => {
    const counts = courseCounts(progress);
    return {
      ready,
      started: counts.tried > 0,
      progress,
      completedUnitIds: completedUnitIds(progress),
      nextUnit: nextUnit(progress, profile),
      knownKeys: known,
      counts,
    };
  }, [ready, progress, profile, known]);
}
