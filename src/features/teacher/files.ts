/**
 * Opening the files pupils handed in. A file is text from someone else: its
 * size is limited, every field is checked and every text is cleaned before
 * anything is shown. Pure: the files come in as names and texts.
 */
import { unitMeta } from "@/content/curriculum";
import { cleanLabel } from "@/lib/linkCode";
import { TITLE_MAX, UNITS_MAX } from "./assignment";
import { NAME_MAX, RESULTS_MARK, RESULTS_VERSION, type LessonResult, type ResultsFile } from "./results";

/** 200 kB. A file with 40 lessons is under 10. */
export const FILE_MAX_BYTES = 200_000;
/** The most files open at once. */
export const FILES_MAX = 100;
const FILE_NAME_MAX = 80;

export type ReadResult = { ok: true; file: ResultsFile } | { ok: false; reason: string };

const NOT_OURS = "This is not a results file from Typid.";
const BACKUP = "This is a backup, not results. Ask for the file from the Your assignment page.";
const NEWER = "This file was made by a newer version of Typid. Reload this page and try again.";
const CHANGED = "Part of this file is missing or was changed. Ask for a new one.";
const NO_LESSONS = "This copy of Typid does not have any of its lessons. Reload this page and try again.";

const ID_FORM = /^[a-z0-9.]{1,20}$/;
/** Typid is younger than 2020, and no clock is right that says 2100. */
const EARLIEST = Date.UTC(2020, 0, 1);
const LATEST = Date.UTC(2100, 0, 1);
/** More than anyone types, and more than anyone spends in one lesson (about 70 days). */
const WPM_MAX = 500;
const MINUTES_MAX = 100_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function within(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && value >= min && value <= max;
}

const isTime = (value: unknown): value is number => within(value, EARLIEST, LATEST);

/** One lesson of a file, or null when any part of it is not as the pupil's page writes it. */
function readLesson(value: unknown): LessonResult | null {
  if (!isRecord(value)) return null;
  const { id, stars, learned, accuracy, wpm, lastAt, minutes } = value;
  if (typeof id !== "string" || typeof learned !== "boolean") return null;
  if (stars !== 0 && stars !== 1 && stars !== 2 && stars !== 3) return null;
  if (accuracy !== null && !within(accuracy, 0, 100)) return null;
  if (wpm !== null && !within(wpm, 0, WPM_MAX)) return null;
  if (lastAt !== null && !isTime(lastAt)) return null;
  if (!within(minutes, 0, MINUTES_MAX)) return null;
  return { id, stars, learned, accuracy, wpm, lastAt, minutes };
}

/** Reads the text of one file. */
export function readResults(text: string): ReadResult {
  const refuse = (reason: string): ReadResult => ({ ok: false, reason });
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\ufeff/, ""));
  } catch {
    return refuse(NOT_OURS);
  }
  if (!isRecord(value)) return refuse(NOT_OURS);
  if (value.app === "typid") return refuse(BACKUP);
  if (value.what !== RESULTS_MARK) return refuse(NOT_OURS);
  if (typeof value.version !== "number") return refuse(CHANGED);
  if (value.version > RESULTS_VERSION) return refuse(NEWER);

  const { assignment, madeAt, lessons } = value;
  const name = cleanLabel(value.name, NAME_MAX);
  if (name === "" || !isTime(madeAt) || !isRecord(assignment)) return refuse(CHANGED);
  const { id, stars } = assignment;
  const title = cleanLabel(assignment.title, TITLE_MAX);
  if (typeof id !== "string" || !ID_FORM.test(id) || title === "") return refuse(CHANGED);
  if (stars !== 1 && stars !== 2 && stars !== 3) return refuse(CHANGED);

  if (!Array.isArray(lessons) || lessons.length === 0 || lessons.length > UNITS_MAX) return refuse(CHANGED);
  const read: LessonResult[] = [];
  for (const entry of lessons) {
    const lesson = readLesson(entry);
    if (!lesson || read.some((other) => other.id === lesson.id)) return refuse(CHANGED);
    read.push(lesson);
  }
  // A lesson this copy of the site does not have stays in: the table has to count it.
  if (!read.some((lesson) => unitMeta(lesson.id))) return refuse(NO_LESSONS);
  return {
    ok: true,
    file: { what: RESULTS_MARK, version: value.version, assignment: { id, title, stars }, name, madeAt, lessons: read },
  };
}

/** A file as a file picker or a drop hands it over. */
export type PickedFile = Pick<File, "name" | "size" | "text">;

export interface OpenedFiles {
  files: ResultsFile[];
  /** The files that could not be read, by name, with the reason. */
  refused: { name: string; reason: string }[];
}

async function readPicked(file: PickedFile): Promise<ReadResult> {
  if (file.size > FILE_MAX_BYTES) return { ok: false, reason: "This file is too big to be a results file." };
  try {
    return readResults(await file.text());
  } catch {
    return { ok: false, reason: "This file could not be opened." };
  }
}

/**
 * Opens the files that were chosen. `held` are the ones open already: a file
 * that is among them is passed over, so a whole folder can be chosen again
 * when more files have come in.
 */
export async function openFiles(picked: readonly PickedFile[], held: readonly ResultsFile[]): Promise<OpenedFiles> {
  const opened: OpenedFiles = { files: [], refused: [] };
  const seen = new Set(held.map((file) => JSON.stringify(file)));
  const refuse = (file: PickedFile, reason: string) =>
    opened.refused.push({ name: cleanLabel(file.name, FILE_NAME_MAX) || "A file with no name", reason });

  for (const file of picked) {
    const result = await readPicked(file);
    if (!result.ok) {
      refuse(file, result.reason);
      continue;
    }
    const key = JSON.stringify(result.file);
    if (seen.has(key)) continue;
    if (seen.size >= FILES_MAX) {
      refuse(file, `${FILES_MAX} files are open already, and that is the most.`);
      continue;
    }
    seen.add(key);
    opened.files.push(result.file);
  }
  return opened;
}
