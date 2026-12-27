/**
 * The assignments this browser remembers: the last few a teacher made, and the
 * one a pupil opened last. Each is stored as the code of its link, so what
 * comes out of storage is checked exactly as a link is. Pure: reading and
 * writing the store is left to the pages.
 */
import { readAssignment, type Assignment } from "./assignment";

/** Where the teacher's last assignments are kept (`getValue` and `setValue` in src/store/db.ts). */
export const TEACHER_KEY = "teacher-assignments";
/** Where the assignment a pupil opened last is kept. */
export const PUPIL_KEY = "assignment";

/** How many of a teacher's assignments are kept. */
export const SAVED_MAX = 8;

/** An assignment as it is stored. */
export interface StoredAssignment {
  /** The code of its link. */
  code: string;
  /** When it was made, or opened. */
  at: number;
}

export interface SavedAssignment extends StoredAssignment {
  assignment: Assignment;
}

/** One stored assignment, or null when what is stored is not one. */
export function readSaved(value: unknown): SavedAssignment | null {
  const { code, at } = (value ?? {}) as Partial<Record<keyof StoredAssignment, unknown>>;
  if (typeof code !== "string" || typeof at !== "number") return null;
  const read = readAssignment(code);
  return read.ok ? { code, at, assignment: read.assignment } : null;
}

/** The stored list, newest first, without anything in it that cannot be read. */
export function readSavedList(value: unknown): SavedAssignment[] {
  return Array.isArray(value) ? value.map(readSaved).filter((saved) => saved !== null) : [];
}

/** The list to store after an assignment was made. */
export function addSaved(value: unknown, code: string, at: number): StoredAssignment[] {
  const made = readSaved({ code, at });
  const others = readSavedList(value).filter((saved) => saved.assignment.id !== made?.assignment.id);
  return [{ code, at }, ...others.map((saved) => ({ code: saved.code, at: saved.at }))].slice(0, SAVED_MAX);
}
