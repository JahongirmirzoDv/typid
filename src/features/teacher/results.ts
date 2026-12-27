/**
 * How a pupil is doing in an assignment, and the file they hand in. The file
 * holds the lessons of the assignment and nothing else that is saved in the
 * browser. Pure: saved progress, saved results and the clock come in as
 * arguments.
 */
import { unitMeta, type UnitMeta } from "@/content/curriculum";
import { showsSpeed, type Stars } from "@/features/learn/scoring";
import { cleanLabel } from "@/lib/linkCode";
import type { ResultRow } from "@/store/db";
import type { Progress, UnitProgress } from "@/store/progress";
import type { Assignment, StarsAsked } from "./assignment";

export const NAME_MAX = 40;

/** Raise it when an older copy of the site could no longer make sense of a new file. */
export const RESULTS_VERSION = 1;
/** Says what the file is. A backup file calls itself "typid", so neither can be taken for the other. */
export const RESULTS_MARK = "typid-assignment-results";

/** How far a pupil has got in one lesson. */
export interface LessonState {
  /** The course unit's id. */
  id: string;
  stars: Stars;
  learned: boolean;
  /** Best accuracy, up to 100; null for a lesson never finished, and where nothing was measured. */
  accuracy: number | null;
  /** Best speed; null where the course does not show one. */
  wpm: number | null;
}

/** One lesson as the file holds it. */
export interface LessonResult extends LessonState {
  /** When it was last done; null when it never was. */
  lastAt: number | null;
  /** Minutes spent in it, with one decimal. */
  minutes: number;
}

export interface ResultsFile {
  what: typeof RESULTS_MARK;
  version: number;
  /** `stars` is what the teacher asked for, so that the table can tell which lessons are done. */
  assignment: { id: string; title: string; stars: StarsAsked };
  name: string;
  madeAt: number;
  lessons: LessonResult[];
}

/** False for a lesson that only shows things or has keys to press: the course stores 100% for those. */
export function measuresAccuracy(unit: Pick<UnitMeta, "kind">): boolean {
  return unit.kind !== "intro" && unit.kind !== "editing";
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** One lesson's state from its saved progress. A restored backup may hold anything, so odd values read as nothing. */
export function lessonState(id: string, saved: UnitProgress | undefined): LessonState {
  const unit = unitMeta(id);
  const stars = saved?.stars;
  const accuracy = saved?.bestAccuracy;
  const wpm = saved?.bestWpm;
  // The course stores an accuracy of 0 when every scored step was skipped: nothing was measured, so there is none to show.
  const measured = unit !== undefined && measuresAccuracy(unit) && isNumber(accuracy) && accuracy > 0;
  return {
    id,
    stars: stars === 1 || stars === 2 || stars === 3 ? stars : 0,
    learned: saved?.checkPassed === true,
    accuracy: measured ? Math.min(100, accuracy) : null,
    wpm: unit && showsSpeed(unit.stage) && isNumber(wpm) && wpm > 0 ? wpm : null,
  };
}

/** Whether a lesson is done as the teacher asked: learned, with at least that many stars. */
export function isDone(lesson: Pick<LessonState, "stars" | "learned">, asked: StarsAsked): boolean {
  return lesson.learned && lesson.stars >= asked;
}

/** The parts of a saved result that say how long was spent in which lesson. */
export type LessonRow = Pick<ResultRow, "at" | "kind" | "info" | "durationMs">;

/** Puts together what a pupil hands in. Work done before the assignment was opened counts. */
export function buildResults({
  assignment,
  name,
  progress,
  rows,
  at,
}: {
  assignment: Pick<Assignment, "id" | "title" | "stars" | "units">;
  name: string;
  progress: Pick<Progress, "units" | "lessons">;
  /** Saved results; only those of the assignment's lessons are used. */
  rows: readonly LessonRow[];
  at: number;
}): ResultsFile {
  const lessons = assignment.units.map((id): LessonResult => {
    const own = rows.filter((r) => r.kind === "lesson" && r.info?.unit === id);
    const ms = own.reduce((sum, r) => sum + (isNumber(r.durationMs) ? Math.max(0, r.durationMs) : 0), 0);
    // The steps of a lesson are saved under its id and a number: "home-fj.3".
    const steps = Object.entries(progress.lessons).filter(([step]) => step.startsWith(`${id}.`));
    const times = [...own.map((r) => r.at), ...steps.map(([, step]) => step?.at), progress.units[id]?.completedAt].filter(isNumber);
    return {
      ...lessonState(id, progress.units[id]),
      lastAt: times.length > 0 ? Math.max(...times) : null,
      minutes: Math.round(ms / 6000) / 10,
    };
  });
  const { id, title, stars } = assignment;
  return {
    what: RESULTS_MARK,
    version: RESULTS_VERSION,
    assignment: { id, title, stars },
    name: cleanLabel(name, NAME_MAX),
    madeAt: at,
    lessons,
  };
}

/** The file's text, laid out so that anyone who opens it can read what is in it. */
export function resultsText(file: ResultsFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Letters and digits of any alphabet, in small letters, with hyphens for everything between them. */
export function fileSlug(text: string): string {
  const slug = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-");
  // Forty letters of three bytes each, twice, still fit in the 255 bytes a file name may have.
  return [...slug.replace(/^-+/, "")].slice(0, 40).join("").replace(/-+$/, "");
}

/** "typid-ada-week-3.json". */
export function resultsFileName(name: string, title: string): string {
  const parts = [name, title].map(fileSlug).filter((part) => part !== "");
  return `typid-${parts.length > 0 ? parts.join("-") : "results"}.json`;
}
