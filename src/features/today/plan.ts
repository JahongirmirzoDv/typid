/**
 * The daily session as a plan: which parts today has, in what order, what each
 * one holds and about how long it takes. Also the small record of the day
 * (which parts are done) that lets a reload carry on where it stopped.
 *
 * What kind of day it is gets fixed when the day is first opened (`openDay`)
 * and is kept in the record (`DayPlan`). A unit learned meanwhile, a reload or
 * another device then find the same day. Only one thing is decided on the
 * way: new keys wait when the day's reviews show that much was forgotten.
 *
 * Pure: the caller passes in what is due, what the learner knows and the
 * day's saved record. Nothing here reads a clock or the database.
 */
import type { Profile } from "@/store/progress";
import { DRILL_MODES, NO_NUMBERS, chooseDrills, type Drill, type Drills, type TypistNumbers } from "./fast";
import { reviewTally } from "./review";

/** The most keys reviewed in one session; the rest wait for another day. */
export const REVIEW_CAP = 12;
/** The same for the first day after a break, when most keys are due at once. */
export const BACK_REVIEW_CAP = 8;
/** With the last practice this many days ago or more, today is the first day after a break. */
export const BREAK_DAYS = 7;
/** A day this long, in minutes, needs no further unit. */
export const FULL_DAY_MINUTES = 10;
/** New keys wait when less than this share of the day's reviews was remembered... */
export const REMEMBERED_ENOUGH = 0.7;
/** ...and at least this many were answered. */
export const FORGOTTEN_MIN_REVIEWS = 5;
/** Finding a key, picking its finger and typing a short drill takes about this long. */
export const REVIEW_SECONDS_PER_KEY = 30;
/** Length of the weak-key drill. */
export const WEAK_SECONDS = 120;
/** Length of the real-text part. */
export const TEXT_SECONDS = 60;

/** The day's first unit is "new"; a further one has its own id behind "unit:". */
export type UnitPartId = "new" | `unit:${string}`;
export type PartId = UnitPartId | "review" | "weak" | "speed" | "steady" | "text" | "recap";

/** The parts of a session, in the order they are done. Further units follow "new"; no day has all of them. */
export const PART_ORDER: readonly PartId[] = ["review", "new", "weak", "speed", "steady", "text", "recap"];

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

/**
 * - "usual": the course goes on.
 * - "back": the first day after a break, an easy one.
 * - "fast": drills for someone who types already.
 */
export type DayKind = "usual" | "back" | "fast";

/** What the real-text part is made of. "quote" is a passage from a book, typed to its end. */
export type TextSource = "phrases" | "sentences" | "quote";

/** What was fixed when the day was first opened. */
export interface DayPlan {
  /** Epoch ms of that moment. Of two devices that each opened the day, the first one's plan is kept. */
  at: number;
  kind: DayKind;
  /** Days since the last practice, on the first day after a break; null on any other. */
  away: number | null;
  /** The day's units in course order. The first one is the record's `unit` too, which is all that older versions read. */
  units: PlanUnit[];
  /** Whether the day has a weak-key drill, and what its text is. */
  weak: boolean;
  text: TextSource | null;
  /** The drills of a "fast" day; null on any other. */
  drills: Drills | null;
}

/** The record of one day's session, saved so a reload carries on from it. */
export interface DayState {
  /** The local day it belongs to, "YYYY-MM-DD". */
  day: string;
  review: ReviewProgress | null;
  /** The unit offered as today's new keys, fixed when the day's session is first opened. */
  unit: PlanUnit | null;
  /** Null until the day has been opened, and in a record of a version that kept none. */
  plan: DayPlan | null;
  done: Partial<Record<PartId, PartDone>>;
}

interface PartBase {
  /** Estimated minutes. */
  minutes: number;
  done: boolean;
}

export type Part =
  | (PartBase & { id: "review"; keys: string[]; /** Keys that are due but not in this round. */ waiting: number })
  | (PartBase & { id: UnitPartId; unit: PlanUnit; /** True when this is the learner's first step into the course. */ first: boolean })
  | (PartBase & {
      id: "weak";
      seconds: number;
      /** The characters the drill may use. */
      keys: string[];
      /** On the first day after a break: the keys missed in its reviews so far, which the words are chosen for. Null on a day without. */
      missed: string[] | null;
      kind: DayKind;
    })
  | (PartBase & { id: "speed" | "steady"; drill: Drill })
  | (PartBase & { id: "text"; seconds: number; source: "phrases" | "sentences"; keys: string[] })
  | (PartBase & { id: "text"; source: "quote"; drill: Drill })
  | (PartBase & { id: "recap" });

/** The next unit of the course on a day that does not ask for it, and why: it is never more than a click away. */
export interface LaterUnit {
  unit: PlanUnit;
  /** After a break, with much forgotten today, or on a day of drills. */
  why: "back" | "forgot" | "fast";
}

export interface Plan {
  kind: DayKind;
  /** Days since the last practice, on the first day after a break. */
  away: number | null;
  parts: Part[];
  later: LaterUnit | null;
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
  /** The units after that one, in the order the course would offer them. */
  upcoming?: readonly PlanUnit[];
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
  /** Whole days from the last day of practice to this one; null or left out when there was none. */
  daysAway?: number | null;
  /** True for a learner in the middle of the units that teach the letters. */
  learningLetters?: boolean;
  /** The figures the drills of a "fast" day are chosen by. */
  numbers?: TypistNumbers;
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

function hasStarted({ started, knownKeys, due, doneToday }: PlanInput): boolean {
  return started ?? (knownKeys.some((key) => key.trim() !== "") || due.length > 0 || doneToday.review !== null);
}

const reviewMinutes = (keys: number) => Math.ceil((keys * REVIEW_SECONDS_PER_KEY) / 60);

/**
 * What kind of day this is and what it holds, for a day that has not been
 * opened yet. `at` is the moment of opening.
 */
export function openDay(input: PlanInput, at = 0): DayPlan {
  const { doneToday, profile } = input;
  const allowed = allowedKeys(input.knownKeys, profile);
  // An experienced typist who has not opened the course is not pushed into it.
  const browsing = profile === "experienced" && !hasStarted(input);
  const unit = doneToday.unit ?? (browsing ? null : input.nextUnit);
  const usual: DayPlan = {
    at,
    kind: "usual",
    away: null,
    units: unit ? [unit] : [],
    weak: allowed.length >= 2 || doneToday.done.weak !== undefined,
    text: textKind(allowed),
    drills: null,
  };

  // Begun with an older version of the site, here or on another device: it goes on the way it began.
  if (doneToday.unit !== null || doneToday.review !== null || Object.keys(doneToday.done).length > 0) return usual;

  const away = input.daysAway != null && input.daysAway >= BREAK_DAYS ? input.daysAway : null;
  if (away !== null && usual.weak) {
    // Phrases are short and in small letters. They need all the home keys, which someone who types already may never have met here.
    const easy = HOME_KEYS.every((key) => allowed.includes(key)) ? "phrases" : usual.text;
    return { ...usual, kind: "back", away, text: easy };
  }
  if (profile === "experienced" && !input.learningLetters) {
    return { ...usual, kind: "fast", text: "quote", drills: chooseDrills(doneToday.day, input.numbers ?? NO_NUMBERS) };
  }

  const units = [...usual.units];
  let minutes =
    reviewMinutes(Math.min(input.due.length, REVIEW_CAP)) +
    (unit?.minutes ?? 0) +
    (usual.weak ? WEAK_SECONDS / 60 : 0) +
    (usual.text ? TEXT_SECONDS / 60 : 0);
  for (const next of unit ? (input.upcoming ?? []) : []) {
    if (minutes >= FULL_DAY_MINUTES || next.newKeys.length > 0) break;
    units.push(next);
    minutes += next.minutes;
  }
  return { ...usual, away, units };
}

/** True when the day's reviews are done and too few keys were remembered to add new ones. */
function muchForgotten({ review, done }: DayState): boolean {
  const { reviewed, remembered } = reviewTally(review);
  return done.review !== undefined && reviewed >= FORGOTTEN_MIN_REVIEWS && remembered < REMEMBERED_ENOUGH * reviewed;
}

/** The part of the day's unit number `index`, counted from 0. */
const unitPartId = (unit: PlanUnit, index: number): UnitPartId => (index === 0 ? "new" : `unit:${unit.id}`);

/** Builds the day's session. */
export function planSession(input: PlanInput): Plan {
  const { due, profile, doneToday } = input;
  const done = doneToday.done;
  const allowed = allowedKeys(input.knownKeys, profile);
  const started = hasStarted(input);
  const day = doneToday.plan ?? openDay(input);
  const parts: Part[] = [];

  const reviewKeys = doneToday.review?.keys ?? due.slice(0, day.kind === "back" ? BACK_REVIEW_CAP : REVIEW_CAP);
  if (reviewKeys.length > 0) {
    const inRound = new Set(reviewKeys);
    parts.push({
      id: "review",
      keys: [...reviewKeys],
      waiting: due.filter((key) => !inRound.has(key)).length,
      minutes: reviewMinutes(reviewKeys.length),
      done: done.review !== undefined,
    });
  }

  const [unit] = day.units;
  const forgot = day.kind === "usual" && unit !== undefined && unit.newKeys.length > 0 && muchForgotten(doneToday);
  // A unit that was learned all the same, or skipped on another device, is shown as what it is.
  const holds = unit !== undefined && done.new === undefined && (day.kind !== "usual" || forgot);
  day.units.forEach((u, i) => {
    const id = unitPartId(u, i);
    if (done[id] === undefined && (holds || day.kind !== "usual")) return;
    parts.push({ id, unit: u, first: i === 0 && !started, minutes: u.minutes, done: done[id] !== undefined });
  });

  if (day.weak) {
    const missed =
      day.kind === "back" && reviewKeys.length > 0 ? reviewTally(doneToday.review).missed.filter((key) => allowed.includes(key)) : null;
    parts.push({
      id: "weak",
      seconds: WEAK_SECONDS,
      keys: allowed,
      missed,
      kind: day.kind,
      minutes: WEAK_SECONDS / 60,
      done: done.weak !== undefined,
    });
  }
  for (const id of ["speed", "steady"] as const) {
    if (day.drills) parts.push({ id, drill: day.drills[id], minutes: day.drills[id].minutes, done: done[id] !== undefined });
  }
  if (day.text === "quote") {
    if (day.drills) parts.push({ id: "text", source: day.text, drill: day.drills.text, minutes: day.drills.text.minutes, done: done.text !== undefined });
  } else if (day.text) {
    parts.push({ id: "text", seconds: TEXT_SECONDS, source: day.text, keys: allowed, minutes: TEXT_SECONDS / 60, done: done.text !== undefined });
  }

  parts.push({ id: "recap", minutes: 0, done: done.recap !== undefined });

  const minutes = parts.reduce((sum, p) => sum + p.minutes, 0);
  const minutesLeft = parts.reduce((sum, p) => sum + (p.done ? 0 : p.minutes), 0);
  return {
    kind: day.kind,
    away: day.away,
    parts,
    later: holds ? { unit, why: day.kind === "usual" ? "forgot" : day.kind } : null,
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
  return { day, review: null, unit: null, plan: null, done: {} };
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

function drillFrom(v: unknown): Drill | null {
  if (!isRecord(v) || typeof v.mode !== "string" || !DRILL_MODES.includes(v.mode) || typeof v.why !== "string") return null;
  if (!finite(v.minutes) || !finite(v.words) || !isRecord(v.options) || !isStrings(Object.values(v.options))) return null;
  return { mode: v.mode, options: { ...v.options } as Record<string, string>, minutes: v.minutes, words: v.words, why: v.why };
}

const KINDS: readonly unknown[] = ["usual", "back", "fast"] satisfies DayKind[];
const TEXTS: readonly unknown[] = ["phrases", "sentences", "quote", null] satisfies (TextSource | null)[];

/** The day's plan, or null when any of it is missing or odd: half a plan would be another day than the one that was opened. */
function planFrom(v: unknown): DayPlan | null {
  if (!isRecord(v) || !finite(v.at) || !KINDS.includes(v.kind) || !Array.isArray(v.units)) return null;
  if (typeof v.weak !== "boolean" || !TEXTS.includes(v.text) || !(v.away === null || finite(v.away))) return null;
  const units = v.units.map(unitFrom).filter((unit) => unit !== null);
  if (units.length < v.units.length) return null;
  let drills: Drills | null = null;
  if (v.kind === "fast") {
    if (!isRecord(v.drills)) return null;
    const [speed, steady, text] = [v.drills.speed, v.drills.steady, v.drills.text].map(drillFrom);
    if (!speed || !steady || !text) return null;
    drills = { speed, steady, text };
  }
  return { at: v.at, kind: v.kind as DayKind, away: v.away, units, weak: v.weak, text: v.text as TextSource | null, drills };
}

function doneFrom(v: unknown): DayState["done"] {
  const out: DayState["done"] = {};
  if (!isRecord(v)) return out;
  const units = Object.keys(v).filter((id): id is UnitPartId => id.startsWith("unit:"));
  for (const id of [...PART_ORDER, ...units]) {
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
  return {
    day: today,
    review: reviewFrom(saved.review),
    unit: unitFrom(saved.unit),
    plan: planFrom(saved.plan),
    done: doneFrom(saved.done),
  };
}

/** The record with a part marked as finished (or skipped). */
export function markDone(state: DayState, id: PartId, done: PartDone): DayState {
  return { ...state, done: { ...state.done, [id]: done } };
}

/** The parts that are units of the course, with their units. */
function unitParts(state: DayState): [UnitPartId, PlanUnit][] {
  const units = state.plan?.units ?? (state.unit ? [state.unit] : []);
  return units.map((unit, i) => [unitPartId(unit, i), unit]);
}

/**
 * The record with today's units marked as done, where they were learned on
 * the record's own day. `completed` says when a unit first counted as
 * learned; null when it has not. A unit already done or skipped is left alone.
 */
export function markLearned(state: DayState, completed: (unitId: string) => { at: number; day: string } | null): DayState {
  let next = state;
  for (const [id, unit] of unitParts(state)) {
    const learned = next.done[id] ? null : completed(unit.id);
    if (learned?.day === state.day) next = markDone(next, id, { at: learned.at, skipped: false });
  }
  return next;
}

/** The record with every unit that is not done yet marked as skipped: each builds on the one before it. */
export function skipUnits(state: DayState, at: number): DayState {
  return unitParts(state).reduce((next, [id]) => (next.done[id] ? next : markDone(next, id, { at, skipped: true })), state);
}

/** The record with the day's plan fixed at `at`, unless it already is. */
export function pinPlan(state: DayState, input: Omit<PlanInput, "doneToday">, at: number): DayState {
  if (state.plan) return state;
  const plan = openDay({ ...input, doneToday: state }, at);
  return { ...state, plan, unit: plan.units[0] ?? null };
}

/** The record with the review round fixed to these keys, unless a round has already begun. */
export function startReview(state: DayState, keys: readonly string[]): DayState {
  return state.review ? state : { ...state, review: { keys: [...keys], first: {}, again: [] } };
}
