/**
 * Where the learner stopped in a half-done unit. Kept in this browser only: steps
 * are never part of the stored progress (docs/VIM.md, "Stored"). Read it in effects
 * and event handlers. Nothing here throws; without storage it lasts for the visit.
 */
import { safeStorage } from "@/store/storage";
import type { VimDone } from "./scoring";

export const PLACE_KEY = "typid-vim-place";
const VERSION = 1;
/** Half-done units that are remembered, the latest ones. */
export const PLACES_KEPT = 8;

export interface VimPlace {
  /** Id of the step that is open. */
  step: string;
  /** What was done so far, by step id. The number of entries for `step` is the task to go on with. */
  done: Readonly<Record<string, readonly VimDone[]>>;
  /** Epoch ms. */
  at: number;
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);

const storage = safeStorage();

function readAll(): Fields {
  try {
    const saved: unknown = JSON.parse((storage.getItem(PLACE_KEY) as string | null) ?? "null");
    return isFields(saved) && saved.v === VERSION && isFields(saved.units) ? saved.units : {};
  } catch {
    return {};
  }
}

function writeAll(units: Fields): void {
  if (Object.keys(units).length === 0) storage.removeItem(PLACE_KEY);
  else storage.setItem(PLACE_KEY, JSON.stringify({ v: VERSION, units }));
}

const isDone = (d: unknown): d is VimDone =>
  isFields(d) &&
  (d.kind === "task" || d.kind === "question" || d.kind === "step") &&
  typeof d.finished === "boolean" &&
  typeof d.right === "boolean" &&
  typeof d.ms === "number";

/** The place in a unit with these steps, or null to begin at the start. */
export function readPlace(unitId: string, stepIds: readonly string[]): VimPlace | null {
  const units = readAll();
  const saved = Object.hasOwn(units, unitId) ? units[unitId] : null;
  if (!isFields(saved) || typeof saved.step !== "string" || !stepIds.includes(saved.step)) return null;
  const all = isFields(saved.done) ? saved.done : {};
  const done: Record<string, VimDone[]> = {};
  for (const id of stepIds) {
    const list = Object.hasOwn(all, id) ? all[id] : null;
    if (Array.isArray(list)) done[id] = list.filter(isDone);
  }
  return { step: saved.step, done, at: typeof saved.at === "number" ? saved.at : 0 };
}

export function keepPlace(unitId: string, place: VimPlace): void {
  const at = (value: unknown) => (isFields(value) && typeof value.at === "number" ? value.at : 0);
  const units = Object.entries({ ...readAll(), [unitId]: place })
    .sort(([, a], [, b]) => at(b) - at(a))
    .slice(0, PLACES_KEPT);
  writeAll(Object.fromEntries(units));
}

export function forgetPlace(unitId: string): void {
  const { [unitId]: _gone, ...rest } = readAll();
  writeAll(rest);
}

/** For after an erase or a restore: no unit of the learner who was here before reopens in the middle. */
export function forgetVimPlaces(): void {
  storage.removeItem(PLACE_KEY);
}
