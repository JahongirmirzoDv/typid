/**
 * What is stored about a learner's Vim: the names of the notes in the `kv` table
 * and what is in them (docs/VIM.md, "Stored"). Pure: `store.ts` reads and writes
 * them, and `sync/merge.ts` puts those of two devices together. Every value is
 * checked when it is read, because it may come from a file or another device.
 */

/** True for the id of a Vim unit. They stand in `progress.units` beside those of the typing course, which never counts them. */
export const isVimUnitId = (id: string): boolean => id.startsWith("vim-");

/** All notes of the Vim course start with this. */
export const VIM_NOTES = "vim.";
/** "vim.skill.word-forward": a `VimKnowledge` (`src/engine/vimSkill.ts`). */
export const SKILL_NOTE = "vim.skill.";
/** "vim.habit.steps-down": a `VimHabitNote`. */
export const HABIT_NOTE = "vim.habit.";
/** "vim.best.golf-swap-lines": a `VimBest`. */
export const BEST_NOTE = "vim.best.";
/** Every day with an Edit of the day: a `VimDaily`. */
export const DAILY_NOTE = "vim.daily";
/** Where the placement put the learner: a `VimPlaced`. The last one counts, on every device. */
export const PLACED_NOTE = "vim.placed";

/** A slow way the coach has seen (`src/content/vim/habits.ts`). */
export interface VimHabitNote {
  id: string;
  /** Tries that showed it. */
  n: number;
  /** How often the short way was taken instead, when the learner was asked to drop it. */
  fixed: number;
  /** Epoch ms of the last time it was seen or dropped. */
  last: number;
}

/** The best answer to a golf hole or a job. */
export interface VimBest {
  keys: number;
  ms: number;
  /** Epoch ms when it was reached. */
  at: number;
  /** For a job: it was only ever done with a look at the keys. */
  helped?: true;
}

/** The first finish of one Edit of the day: the only one that counts. */
export interface VimDailyTry {
  at: number;
  keys: number;
  /** The keys were on the screen. */
  helped: boolean;
}

/** By calendar day, "YYYY-MM-DD". */
export type VimDaily = Readonly<Record<string, VimDailyTry>>;

export interface VimPlaced {
  /** Ids of the stages that hold little new, which "Continue" passes over. */
  stages: readonly string[];
  /** Epoch ms. */
  at: number;
}

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

export function readVimHabit(value: unknown): VimHabitNote | null {
  if (!isFields(value) || typeof value.id !== "string" || value.id === "") return null;
  const { id, n, fixed, last } = value;
  return isCount(n) && isCount(fixed) && isTime(last) ? { id, n, fixed, last } : null;
}

export function readVimBest(value: unknown): VimBest | null {
  if (!isFields(value)) return null;
  const { keys, ms, at, helped } = value;
  return isCount(keys) && keys > 0 && isTime(ms) && isTime(at) ? { keys, ms, at, ...(helped === true && { helped }) } : null;
}

export function readVimDaily(value: unknown): VimDaily {
  if (!isFields(value)) return {};
  const out: Record<string, VimDailyTry> = {};
  for (const [day, one] of Object.entries(value)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !isFields(one)) continue;
    const { at, keys, helped } = one;
    if (isTime(at) && isCount(keys) && typeof helped === "boolean") out[day] = { at, keys, helped };
  }
  return out;
}

export function readVimPlaced(value: unknown): VimPlaced | null {
  if (!isFields(value) || !Array.isArray(value.stages) || !isTime(value.at)) return null;
  return { stages: value.stages.filter((s): s is string => typeof s === "string"), at: value.at };
}

/** Without help before with it, then fewer keys, then less time. Of two that are alike, the one that came first. */
export function betterVimBest(a: VimBest, b: VimBest): VimBest {
  return (Number(b.helped ?? false) - Number(a.helped ?? false) || b.keys - a.keys || b.ms - a.ms || b.at - a.at) >= 0 ? a : b;
}
