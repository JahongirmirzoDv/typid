/**
 * The teacher's table: the files that were opened, sorted into one table for
 * each assignment with one row for each pupil, and the same table as a file
 * for a spreadsheet. Pure: no DOM and no clock.
 */
import { unitMeta } from "@/content/curriculum";
import { csvCell, localStamp } from "@/features/settings/csv";
import type { Assignment, StarsAsked } from "./assignment";
import { fileSlug, isDone, type LessonResult, type ResultsFile } from "./results";

export interface PupilRow {
  name: string;
  /** One for each of the group's `units`; null where the file has none. */
  lessons: (LessonResult | null)[];
  /** How many lessons are done as the teacher asked, with those this copy of the site does not have. */
  done: number;
  finished: boolean;
  /** In all its lessons together. */
  minutes: number;
  /** When the file was made. */
  madeAt: number;
}

export interface FileGroup {
  /** The assignment's id. */
  id: string;
  title: string;
  stars: StarsAsked;
  /** Course unit ids. */
  units: readonly string[];
  /** How many more lessons the assignment has that this copy of the site does not. */
  unknown: number;
  /** Sorted by name. */
  rows: PupilRow[];
  /** Pupils with every lesson done. */
  finished: number;
  /** Pupils with more than one file, of which only the newest is in the table. */
  replaced: string[];
  /** True when another assignment among the files has the same title. */
  sameTitle: boolean;
}

/** What an assignment asks for, as the table needs it. */
export type Known = Pick<Assignment, "id" | "title" | "stars" | "units" | "unknown">;

const NAMES = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** Two spellings of one name: capitals and outer spaces make no difference. */
const nameKey = (name: string) => name.normalize("NFC").trim().toLowerCase();

const isHere = (lesson: LessonResult) => unitMeta(lesson.id) !== undefined;

/**
 * What the assignment asked for, as its files say. They all should say the
 * same; when one was changed, what most of them say counts, so that one file
 * cannot change the table of the whole class.
 */
function askedBy(files: readonly ResultsFile[]): Known {
  const votes = new Map<string, { known: Known; count: number }>();
  for (const file of files) {
    const units = file.lessons.filter(isHere).map((l) => l.id);
    const known: Known = { ...file.assignment, units, unknown: file.lessons.length - units.length };
    const key = JSON.stringify(known);
    const vote = votes.get(key) ?? { known, count: 0 };
    votes.set(key, { ...vote, count: vote.count + 1 });
  }
  return [...votes.values()].reduce((best, vote) => (vote.count > best.count ? vote : best)).known;
}

function toRow(file: ResultsFile, { units, unknown, stars }: Known): PupilRow {
  const lessons = units.map((id) => file.lessons.find((l) => l.id === id) ?? null);
  // These cannot be shown, but a pupil who has not done them is not finished.
  const elsewhere = file.lessons.filter((l) => !isHere(l)).slice(0, unknown);
  const all = [...lessons, ...elsewhere];
  const done = all.filter((l) => l !== null && isDone(l, stars)).length;
  const minutes = all.reduce((sum, l) => sum + (l?.minutes ?? 0), 0);
  return {
    name: file.name,
    lessons,
    done,
    finished: done === units.length + unknown,
    minutes: Math.round(minutes * 10) / 10,
    madeAt: file.madeAt,
  };
}

/**
 * Sorts the files by assignment and by pupil. `known` holds the assignments
 * this browser still remembers making: their own lessons count, whatever a
 * file says. The assignment with the most pupils comes first.
 */
export function groupFiles(files: readonly ResultsFile[], known: readonly Known[] = []): FileGroup[] {
  const byAssignment = new Map<string, ResultsFile[]>();
  for (const file of files) byAssignment.set(file.assignment.id, [...(byAssignment.get(file.assignment.id) ?? []), file]);

  const groups = [...byAssignment].map(([id, all]): FileGroup => {
    const newest = new Map<string, ResultsFile>();
    const replaced = new Set<string>();
    for (const file of all) {
      const key = nameKey(file.name);
      const held = newest.get(key);
      if (held && JSON.stringify(held) !== JSON.stringify(file)) replaced.add(key);
      if (!held || file.madeAt >= held.madeAt) newest.set(key, file);
    }
    const asked = known.find((a) => a.id === id) ?? askedBy([...newest.values()]);
    const rows = [...newest.values()].map((file) => toRow(file, asked)).sort((a, b) => NAMES.compare(a.name, b.name));
    return {
      id,
      title: asked.title,
      stars: asked.stars,
      units: asked.units,
      unknown: asked.unknown,
      rows,
      finished: rows.filter((r) => r.finished).length,
      replaced: rows.filter((r) => replaced.has(nameKey(r.name))).map((r) => r.name),
      sameTitle: false,
    };
  });
  return groups
    .map((group) => ({ ...group, sameTitle: groups.some((other) => other !== group && other.title === group.title) }))
    .sort((a, b) => b.rows.length - a.rows.length || NAMES.compare(a.title, b.title) || (a.id < b.id ? -1 : 1));
}

/** How many lessons the assignment has, with those this copy of the site does not have. */
export function lessonCount(group: Pick<FileGroup, "units" | "unknown">): number {
  return group.units.length + group.unknown;
}

/** "6 F and J". The number comes first, so no heading starts with a sign that a spreadsheet would run as a formula. */
export function lessonLabel(id: string): string {
  const unit = unitMeta(id);
  return unit ? `${unit.number} ${unit.title}` : id;
}

/**
 * The table as a CSV file, one line for each pupil. It starts with a
 * byte-order mark: without one Excel spoils names such as "Zoë".
 */
export function groupToCsv(group: FileGroup, stamp: (at: number) => string = localStamp): string {
  const speeds = group.units.map((_, i) => group.rows.some((row) => typeof row.lessons[i]?.wpm === "number"));
  const head = ["name", "lessons done", "lessons", "minutes", "handed in"];
  group.units.forEach((id, i) => {
    const label = lessonLabel(id);
    head.push(`${label}: stars`, `${label}: accuracy`);
    if (speeds[i]) head.push(`${label}: speed (wpm)`);
    head.push(`${label}: last done`);
  });
  const lines = group.rows.map((row) => {
    const cells: (string | number | null)[] = [row.name, row.done, lessonCount(group), row.minutes, stamp(row.madeAt)];
    row.lessons.forEach((lesson, i) => {
      cells.push(lesson?.stars ?? null, lesson?.accuracy ?? null);
      if (speeds[i]) cells.push(lesson?.wpm ?? null);
      cells.push(typeof lesson?.lastAt === "number" ? stamp(lesson.lastAt) : null);
    });
    return cells;
  });
  return `\ufeff${[head, ...lines].map((cells) => cells.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** "typid-week-3.csv". */
export function tableFileName(title: string): string {
  return `typid-${fileSlug(title) || "results"}.csv`;
}
