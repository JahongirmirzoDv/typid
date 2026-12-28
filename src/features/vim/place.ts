/**
 * What was left half done: the place in a unit, a job with some of its notes done, and a
 * round of practice that goes on. Kept in this browser only: none of it is part of the
 * stored progress (docs/VIM.md, "Stored"). A page that is closing can still write here,
 * and no longer to the database. Read it in effects and event handlers. Nothing here
 * throws; without storage it lasts for the visit.
 */
import type { MarkedText } from "@/content/vim/types";
import { safeStorage } from "@/store/storage";
import type { VimDone } from "./scoring";

export const PLACE_KEY = "typid-vim-place";
const VERSION = 1;
/** Half-done units that are remembered, the latest ones. As many jobs, and as many rounds. */
export const PLACES_KEPT = 8;

export interface VimPlace {
  /** Id of the step that is open. */
  step: string;
  /** What was done so far, by step id. The number of entries for `step` is the task to go on with. */
  done: Readonly<Record<string, readonly VimDone[]>>;
  /** Epoch ms. */
  at: number;
}

/** What some notes of a job took. */
export interface NotesDone {
  /** By their number in the list. More than one when one key ticked them together. */
  notes: readonly number[];
  keys: number;
  /** What a good answer takes. */
  par: number;
  rating: "par" | "near" | "long";
}

/** How far a job is. */
export interface JobSoFar {
  /** The text with the cursor in it, as it was when nothing was half typed. */
  text: MarkedText;
  /** What was done, in this order. */
  done: readonly NotesDone[];
  /** Keys pressed since then. */
  keys: number;
}

export interface JobPlace extends JobSoFar {
  /** Notes whose keys were looked at. */
  helped: readonly number[];
  /** Time spent on it, in ms. */
  ms: number;
  /** Epoch ms. */
  at: number;
}

/** A round of practice that would be worth saving if its page were closed now. */
export interface RoundPlace {
  /** A random name, so that it is never saved twice. */
  id: string;
  /** Id of the practice mode. */
  mode: string;
  done: readonly VimDone[];
  /** Epoch ms of the last task. */
  at: number;
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

type Part = "units" | "jobs" | "rounds";
const storage = safeStorage();

function readAll(): Record<Part, Fields> {
  let saved: unknown = null;
  try {
    saved = JSON.parse((storage.getItem(PLACE_KEY) as string | null) ?? "null");
  } catch {
    // Damaged: as if nothing had been kept.
  }
  const part = (name: Part) => (isFields(saved) && saved.v === VERSION && isFields(saved[name]) ? saved[name] : {});
  return { units: part("units"), jobs: part("jobs"), rounds: part("rounds") };
}

function write(name: Part, part: Fields): void {
  const all = { ...readAll(), [name]: part };
  if (Object.values(all).every((one) => Object.keys(one).length === 0)) storage.removeItem(PLACE_KEY);
  else storage.setItem(PLACE_KEY, JSON.stringify({ v: VERSION, ...all }));
}

function find(name: Part, id: string): Fields | null {
  const part = readAll()[name];
  const saved = Object.hasOwn(part, id) ? part[id] : null;
  return isFields(saved) ? saved : null;
}

function keep(name: Part, id: string, place: { at: number }): void {
  const at = (value: unknown) => (isFields(value) && typeof value.at === "number" ? value.at : 0);
  const latest = Object.entries({ ...readAll()[name], [id]: place })
    .sort(([, a], [, b]) => at(b) - at(a))
    .slice(0, PLACES_KEPT);
  write(name, Object.fromEntries(latest));
}

function forget(name: Part, id: string): void {
  const { [id]: gone, ...rest } = readAll()[name];
  if (gone !== undefined) write(name, rest);
}

const isDone = (d: unknown): d is VimDone =>
  isFields(d) &&
  (d.kind === "task" || d.kind === "question" || d.kind === "step") &&
  typeof d.finished === "boolean" &&
  typeof d.right === "boolean" &&
  typeof d.ms === "number";

// ------------------------------------------------------------------- units

/** The place in a unit with these steps, or null to begin at the start. */
export function readPlace(unitId: string, stepIds: readonly string[]): VimPlace | null {
  const saved = find("units", unitId);
  if (!saved || typeof saved.step !== "string" || !stepIds.includes(saved.step)) return null;
  const all = isFields(saved.done) ? saved.done : {};
  const done: Record<string, VimDone[]> = {};
  for (const id of stepIds) {
    const list = Object.hasOwn(all, id) ? all[id] : null;
    if (Array.isArray(list)) done[id] = list.filter(isDone);
  }
  return { step: saved.step, done, at: typeof saved.at === "number" ? saved.at : 0 };
}

export const keepPlace = (unitId: string, place: VimPlace): void => keep("units", unitId, place);
export const forgetPlace = (unitId: string): void => forget("units", unitId);

// -------------------------------------------------------------------- jobs

/** How far a job with so many notes was, or null to begin at the start. */
export function readJobPlace(jobId: string, notes: number): JobPlace | null {
  const saved = find("jobs", jobId);
  if (!saved) return null;
  const isNote = (n: unknown): n is number => isCount(n) && n < notes;
  const isPart = (d: unknown): d is NotesDone =>
    isFields(d) && Array.isArray(d.notes) && d.notes.length > 0 && d.notes.every(isNote) && isCount(d.keys) && isCount(d.par) && (d.rating === "par" || d.rating === "near" || d.rating === "long");
  const { text, done, keys, helped, ms, at } = saved;
  if (typeof text !== "string" || !Array.isArray(done) || !done.every(isPart) || !isCount(keys) || !Array.isArray(helped) || !helped.every(isNote) || !isTime(ms) || !isTime(at)) return null;
  return { text, done, keys, helped, ms, at };
}

export const keepJobPlace = (jobId: string, place: JobPlace): void => keep("jobs", jobId, place);
export const forgetJobPlace = (jobId: string): void => forget("jobs", jobId);

// ------------------------------------------------------------------ rounds

/** The rounds that go on now, in any tab, and those whose page was closed. */
export function readRoundPlaces(): RoundPlace[] {
  return Object.entries(readAll().rounds).flatMap(([id, saved]) =>
    isFields(saved) && typeof saved.mode === "string" && Array.isArray(saved.done) && isTime(saved.at) ? [{ id, mode: saved.mode, done: saved.done.filter(isDone), at: saved.at }] : [],
  );
}

export const keepRoundPlace = ({ id, ...place }: RoundPlace): void => keep("rounds", id, place);
export const forgetRoundPlace = (id: string): void => forget("rounds", id);

/** For after an erase or a restore: nothing of the learner who was here before reopens in the middle, or is saved. */
export function forgetVimPlaces(): void {
  storage.removeItem(PLACE_KEY);
}
