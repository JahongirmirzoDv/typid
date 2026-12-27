/**
 * An assignment: the lessons a teacher picked, with a title, a note and a day
 * to finish by. It travels in the part of a link after the "#", so the teacher
 * and the pupils need no account and the site needs no server. Pure: no DOM
 * and no clock.
 */
import { UNIT_LIST, unitMeta } from "@/content/curriculum";
import { textKey } from "@/features/test/config";
import { cleanLabel, decodeLink, encodeLink } from "@/lib/linkCode";

export const TITLE_MAX = 60;
export const NOTE_MAX = 200;
export const UNITS_MAX = 40;

/** What makes a lesson count as done: 1 is learned, 2 and 3 ask for that many stars. */
export type StarsAsked = 1 | 2 | 3;

/** What the teacher fills in. */
export interface AssignmentDraft {
  title: string;
  /** Empty when there is none. */
  note: string;
  /** The day to finish by, "YYYY-MM-DD"; null when there is none. */
  due: string | null;
  /** Ids of course units. */
  units: readonly string[];
  stars: StarsAsked;
}

export interface Assignment extends AssignmentDraft {
  /** Made from the contents: two links with the same contents are the same assignment. */
  id: string;
  /** How many of its lessons this copy of the site does not have. They are left out of `units`. */
  unknown: number;
}

/** What has to change before there can be a link. */
export type DraftProblem = "title" | "due" | "no-units" | "too-many";

export type MadeAssignment = { ok: true; assignment: Assignment; code: string } | { ok: false; problem: DraftProblem };

export type AssignmentResult =
  | { ok: true; assignment: Assignment }
  /** empty: no code at all. newer: from a later version of the site. no-units: whole, but none of its lessons are here. */
  | { ok: false; reason: "empty" | "newer" | "damaged" | "no-units" };

/** An assignment as a link holds it. The short names keep the link short. */
interface Wire {
  t: string;
  n?: string;
  d?: string;
  /** Left out for 1. */
  s?: StarsAsked;
  u: readonly string[];
}

const DAY_FORM = /^(\d{4})-(\d{2})-(\d{2})$/;
/** The years a class could mean. A year typed as "27" comes out of a date field as 0027. */
const YEAR_MIN = 2020;
const YEAR_MAX = 2100;

/** True for a day of the calendar written "YYYY-MM-DD", in a year a class could mean. */
export function isDay(value: unknown): value is string {
  const parts = typeof value === "string" ? DAY_FORM.exec(value) : null;
  if (!parts) return false;
  const [year, month, date] = parts.slice(1).map(Number);
  if (year < YEAR_MIN || year > YEAR_MAX) return false;
  // A day that does not exist rolls over into the next month.
  const day = new Date(Date.UTC(year, month - 1, date));
  return day.getUTCMonth() === month - 1 && day.getUTCDate() === date;
}

/** Puts an assignment together. `listed` holds every lesson that was asked for, known here or not. */
function assemble(contents: Omit<AssignmentDraft, "units">, listed: readonly string[]): Assignment {
  const { title, note, due, stars } = contents;
  const units = listed.filter((id) => unitMeta(id) !== undefined);
  return {
    // Made from every lesson in the link, so that a pupil whose copy of the site lacks one still hands in to the same assignment.
    id: textKey(JSON.stringify([title, note, due, stars, listed])),
    title,
    note,
    due,
    units,
    stars,
    unknown: listed.length - units.length,
  };
}

/** Checks what the teacher filled in and turns it into an assignment and the code of its link. */
export function makeAssignment(draft: AssignmentDraft): MadeAssignment {
  const title = cleanLabel(draft.title, TITLE_MAX);
  const note = cleanLabel(draft.note, NOTE_MAX);
  const picked = new Set(draft.units);
  const units = UNIT_LIST.filter((u) => picked.has(u.id)).map((u) => u.id);
  if (title === "") return { ok: false, problem: "title" };
  if (draft.due !== null && !isDay(draft.due)) return { ok: false, problem: "due" };
  if (units.length === 0) return { ok: false, problem: "no-units" };
  if (units.length > UNITS_MAX) return { ok: false, problem: "too-many" };

  const wire: Wire = { t: title, u: units };
  if (note !== "") wire.n = note;
  if (draft.due !== null) wire.d = draft.due;
  if (draft.stars !== 1) wire.s = draft.stars;
  return { ok: true, assignment: assemble({ title, note, due: draft.due, stars: draft.stars }, units), code: encodeLink(wire) };
}

/**
 * Reads the code of a link: `location.hash`, or the code on its own. The link
 * may have been written by anyone, so every part of it is checked. Without a
 * title or a proper list of lessons it is no assignment; a note, a day or a
 * number of stars that makes no sense is left out.
 */
export function readAssignment(text: string): AssignmentResult {
  const link = decodeLink(text);
  if (!link.ok) return link;
  const wire = (typeof link.value === "object" && link.value !== null ? link.value : {}) as Partial<Record<keyof Wire, unknown>>;

  const title = cleanLabel(wire.t, TITLE_MAX);
  const names: unknown[] = Array.isArray(wire.u) ? wire.u : [];
  const named = names.every((name): name is string => typeof name === "string");
  if (title === "" || !named || names.length === 0 || names.length > UNITS_MAX) return { ok: false, reason: "damaged" };

  const assignment = assemble(
    {
      title,
      note: cleanLabel(wire.n, NOTE_MAX),
      due: isDay(wire.d) ? wire.d : null,
      stars: wire.s === 2 || wire.s === 3 ? wire.s : 1,
    },
    [...new Set(names)],
  );
  return assignment.units.length > 0 ? { ok: true, assignment } : { ok: false, reason: "no-units" };
}

/** The course's own estimate for these lessons, in minutes. */
export function minutesOf(units: readonly string[]): number {
  return units.reduce((sum, id) => sum + (unitMeta(id)?.minutes ?? 0), 0);
}
