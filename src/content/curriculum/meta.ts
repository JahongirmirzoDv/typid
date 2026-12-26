/**
 * The course as a list: everything about a unit except its steps. Light enough
 * for client pages (the course map, "Continue", the practice hub) to import;
 * the steps themselves come from `build.ts`, on the server.
 */
import type { Profile } from "@/store/progress";
import type { StageId, UnitKind } from "./types";
import { UNIT_DEFS } from "./units";

/** A unit without its steps. */
export interface UnitMeta {
  /** URL slug, e.g. "home-fj". */
  id: string;
  stage: StageId;
  /** 1-based position in the whole course. */
  number: number;
  title: string;
  summary: string;
  kind: UnitKind;
  /** Characters first taught in this unit. */
  newKeys: string[];
  /** Rough time to complete, in minutes. */
  minutes: number;
  /** Speed goal in WPM for three stars; null before the Fluency stage. */
  speedGoal: number | null;
}

/** Every unit, in course order. */
export const UNIT_LIST: readonly UnitMeta[] = UNIT_DEFS.map((def, i) => ({
  id: def.id,
  stage: def.stage,
  number: i + 1,
  title: def.title,
  summary: def.summary,
  kind: def.kind,
  newKeys: [...def.newKeys],
  minutes: def.minutes,
  speedGoal: def.speedGoal ?? null,
}));

const BY_ID: ReadonlyMap<string, UnitMeta> = new Map(UNIT_LIST.map((u) => [u.id, u]));

/** The unit with the given id, or `undefined` when there is none. */
export function unitMeta(id: string): UnitMeta | undefined {
  return BY_ID.get(id);
}

/** The units of one stage, in course order. */
export function unitsOfStage(stage: StageId): UnitMeta[] {
  return UNIT_LIST.filter((u) => u.stage === stage);
}

/**
 * The unit "Continue" should open: the first one in course order that is not
 * completed. `null` once the whole course is done.
 */
export function nextUnitId(completed: ReadonlySet<string>): string | null {
  return UNIT_LIST.find((u) => !completed.has(u.id))?.id ?? null;
}

/**
 * Every character taught by the given units, in course order, with Space
 * last. Unknown ids are ignored. Practice outside the course uses this to keep
 * to keys the learner has met.
 */
export function knownKeysAfter(completedIds: Iterable<string>): string[] {
  const done = new Set(completedIds);
  const keys: string[] = [];
  for (const unit of UNIT_LIST) if (done.has(unit.id)) keys.push(...unit.newKeys);
  keys.push(" ");
  return keys;
}

/**
 * Every character taught before the unit at this 1-based position, in the
 * order it was taught. Space is not listed: it is always allowed.
 */
export function keysTaughtBefore(number: number): string[] {
  return UNIT_LIST.slice(0, Math.max(0, number - 1)).flatMap((u) => u.newKeys);
}

/**
 * Where the course starts for someone, from how they described themselves:
 * - new to typing: the very first unit;
 * - relearning (types already, but not by touch): the home position, skipping the tour;
 * - experienced touch typist: the Fluency stage.
 * Nothing is locked, so this is only where "Continue" points first.
 */
export function firstUnitFor(profile: Profile | null): string {
  if (profile === "relearner") return "keyboard-home-position";
  if (profile === "experienced") return unitsOfStage("fluency")[0].id;
  return UNIT_LIST[0].id;
}
