/**
 * The daily session as a plan: which parts today has, in what order, what each
 * one holds and about how long it takes. Also the small record of the day
 * (which parts are done) that lets a reload carry on where it stopped.
 *
 * Pure: the caller passes in what is due, what the learner knows and the
 * day's saved record. Nothing here reads a clock or the database.
 */
import type { Profile } from "@/store/progress";

/** The most keys reviewed in one session; the rest wait for another day. */
export const REVIEW_CAP = 12;
/** Finding a key, picking its finger and typing a short drill takes about this long. */
export const REVIEW_SECONDS_PER_KEY = 30;
/** Length of the weak-key drill. */
export const WEAK_SECONDS = 120;
/** Length of the real-text part. */
export const TEXT_SECONDS = 60;

export type PartId = "review" | "new" | "weak" | "text" | "recap";

/** The parts of a session, in the order they are done. */
export const PART_ORDER: readonly PartId[] = ["review", "new", "weak", "text", "recap"];

/** A course unit as the session needs it: enough to draw its card. */
export interface PlanUnit {
  id: string;
  title: string;
  newKeys: string[];
  /** Rough time to complete, in minutes. */
  minutes: number;
}

/** How far today's review round has got. */
export interface ReviewProgress {
  /** The keys of the round, most overdue first, fixed when the round starts. */
  keys: string[];
  /** The first go at each key: true when it was remembered with no miss. */
  first: Record<string, boolean>;
  /** Missed keys that have been shown again. */
  again: string[];
}

/** What is kept about a finished part. */
export interface PartDone {
  /** Epoch ms when it was finished or skipped. */
  at: number;
  skipped: boolean;
  /** Speed and accuracy of a typed part. */
  wpm?: number;
  accuracy?: number;
}

/** The record of one day's session, saved so a reload carries on from it. */
export interface DayState {
  /** The local day it belongs to, "YYYY-MM-DD". */
  day: string;
  review: ReviewProgress | null;
  /** The unit offered as today's new keys, fixed when the day's session is first opened. */
  unit: PlanUnit | null;
  done: Partial<Record<PartId, PartDone>>;
}

interface PartBase {
  /** Estimated minutes. */
  minutes: number;
  done: boolean;
}

export type Part =
  | (PartBase & { id: "review"; keys: string[]; /** Keys that are due but not in this round. */ waiting: number })
  | (PartBase & { id: "new"; unit: PlanUnit; /** True when this is the learner's first step into the course. */ first: boolean })
  | (PartBase & { id: "weak"; seconds: number; /** The characters the drill may use. */ keys: string[] })
  | (PartBase & { id: "text"; seconds: number; source: "phrases" | "sentences"; keys: string[] })
  | (PartBase & { id: "recap" });

export interface Plan {
  parts: Part[];
  /** The first part not done yet; null when the session is finished. */
  current: PartId | null;
  /** Estimated minutes for the whole session, and for what is left of it. */
  minutes: number;
  minutesLeft: number;
  goalMinutes: number;
  /** True when the session alone is long enough to reach the daily goal. */
  coversGoal: boolean;
  /** True for a learner who has not begun the course: the page sends them to the start page. */
  start: boolean;
}

export interface PlanInput {
  /** Keys due for review, most overdue first. */
  due: readonly string[];
  /** The unit "Continue" points at; null when the course is finished. */
  nextUnit: PlanUnit | null;
  /** Characters the course has taught so far (a space among them is ignored). */
  knownKeys: readonly string[];
  profile: Profile | null;
  /** The learner's daily goal, in minutes. */
  minutesGoal: number;
  /** Today's record; see `dayStateFrom`. */
  doneToday: DayState;
  /**
   * True once the learner has opened any unit. Left out, it is worked out from
   * the rest: someone who knows a key, or has one due, has started.
   */
  started?: boolean;
}

const LETTERS: readonly string[] = [..."abcdefghijklmnopqrstuvwxyz"];
/** The keys the first stage phrases are written for (see `STAGE_PHRASES` in src/content/phrases.ts). */
export const HOME_KEYS: readonly string[] = [..."fjdksla;"];

/**
 * The characters a session may use: what the course has taught, in course
 * order. Someone who told us they already type gets every letter as well.
 */
export function allowedKeys(knownKeys: readonly string[], profile: Profile | null): string[] {
  const base = profile === "experienced" ? [...LETTERS, ...knownKeys] : knownKeys;
  return [...new Set(base)].filter((key) => key.trim() !== "");
}

/**
 * What the real-text part is made of: stage phrases while the alphabet is
 * still being learned, whole sentences after that, and nothing before the
 * home keys are known (no phrase can be written with fewer).
 */
export function textKind(allowed: readonly string[]): "phrases" | "sentences" | null {
  const has = new Set(allowed);
  if (LETTERS.every((ch) => has.has(ch))) return "sentences";
  return HOME_KEYS.every((ch) => has.has(ch)) ? "phrases" : null;
}

/** Builds the day's session. */
export function planSession(input: PlanInput): Plan {
  const { due, profile, doneToday } = input;
  const done = doneToday.done;
  const allowed = allowedKeys(input.knownKeys, profile);
  const started =
    input.started ??
    (input.knownKeys.some((key) => key.trim() !== "") || due.length > 0 || doneToday.review !== null);
  const parts: Part[] = [];

  const reviewKeys = doneToday.review?.keys ?? due.slice(0, REVIEW_CAP);
  if (reviewKeys.length > 0) {
    const inRound = new Set(reviewKeys);
    parts.push({
      id: "review",
      keys: [...reviewKeys],
      waiting: due.filter((key) => !inRound.has(key)).length,
      minutes: Math.ceil((reviewKeys.length * REVIEW_SECONDS_PER_KEY) / 60),
      done: done.review !== undefined,
    });
  }

  // An experienced typist who has not opened the course is not pushed into it.
  const browsing = profile === "experienced" && !started;
  const unit = doneToday.unit ?? (browsing ? null : input.nextUnit);
  if (unit) parts.push({ id: "new", unit, first: !started, minutes: unit.minutes, done: done.new !== undefined });

  if (allowed.length >= 2 || done.weak) {
    parts.push({ id: "weak", seconds: WEAK_SECONDS, keys: allowed, minutes: WEAK_SECONDS / 60, done: done.weak !== undefined });
  }

  const source = textKind(allowed);
  if (source) {
    parts.push({ id: "text", seconds: TEXT_SECONDS, source, keys: allowed, minutes: TEXT_SECONDS / 60, done: done.text !== undefined });
  }

  parts.push({ id: "recap", minutes: 0, done: done.recap !== undefined });

  const minutes = parts.reduce((sum, p) => sum + p.minutes, 0);
  const minutesLeft = parts.reduce((sum, p) => sum + (p.done ? 0 : p.minutes), 0);
  return {
    parts,
    current: parts.find((p) => !p.done)?.id ?? null,
    minutes,
    minutesLeft,
    goalMinutes: input.minutesGoal,
    coversGoal: minutes >= input.minutesGoal,
    start: !started && profile !== "experienced",
  };
}

// ------------------------------------------------------------ the day's record

/** The key the day's record is saved under (`updateValue` in src/store/db.ts). */
export function stateKey(day: string): string {
  return `today.${day}`;
}

export function freshDay(day: string): DayState {
  return { day, review: null, unit: null, done: {} };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isStrings(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function reviewFrom(v: unknown): ReviewProgress | null {
  if (!isRecord(v) || !isStrings(v.keys) || v.keys.length === 0) return null;
  const first: Record<string, boolean> = {};
  if (isRecord(v.first)) {
    for (const key of v.keys) if (typeof v.first[key] === "boolean") first[key] = v.first[key] as boolean;
  }
  const again = isStrings(v.again) ? v.again.filter((key) => first[key] === false) : [];
  return { keys: [...v.keys], first, again: [...new Set(again)] };
}

function unitFrom(v: unknown): PlanUnit | null {
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.title !== "string") return null;
  if (!isStrings(v.newKeys) || !finite(v.minutes)) return null;
  return { id: v.id, title: v.title, newKeys: [...v.newKeys], minutes: v.minutes };
}

function doneFrom(v: unknown): DayState["done"] {
  const out: DayState["done"] = {};
  if (!isRecord(v)) return out;
  for (const id of PART_ORDER) {
    const d = v[id];
    if (!isRecord(d) || !finite(d.at)) continue;
    const part: PartDone = { at: d.at, skipped: d.skipped === true };
    if (finite(d.wpm)) part.wpm = d.wpm;
    if (finite(d.accuracy)) part.accuracy = d.accuracy;
    out[id] = part;
  }
  return out;
}

/**
 * Today's record from whatever was saved. A record of another day, or one that
 * cannot be read, gives a fresh start: a new day always begins with nothing done.
 */
export function dayStateFrom(saved: unknown, today: string): DayState {
  if (!isRecord(saved) || saved.day !== today) return freshDay(today);
  return { day: today, review: reviewFrom(saved.review), unit: unitFrom(saved.unit), done: doneFrom(saved.done) };
}

/** The record with a part marked as finished (or skipped). */
export function markDone(state: DayState, id: PartId, done: PartDone): DayState {
  return { ...state, done: { ...state.done, [id]: done } };
}

/**
 * The record with today's unit marked as done, when the unit was learned on
 * the record's own day. `completed` says when the unit first counted as
 * learned; null when it has not. A unit already done or skipped is left alone.
 */
export function markUnitLearned(state: DayState, completed: { at: number; day: string } | null): DayState {
  if (!state.unit || state.done.new || !completed || completed.day !== state.day) return state;
  return markDone(state, "new", { at: completed.at, skipped: false });
}

/** The record with today's unit fixed, unless one already is. */
export function pinUnit(state: DayState, unit: PlanUnit): DayState {
  return state.unit ? state : { ...state, unit: { ...unit, newKeys: [...unit.newKeys] } };
}

/** The record with the review round fixed to these keys, unless a round has already begun. */
export function startReview(state: DayState, keys: readonly string[]): DayState {
  return state.review ? state : { ...state, review: { keys: [...keys], first: {}, again: [] } };
}
