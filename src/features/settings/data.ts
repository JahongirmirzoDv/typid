/** Small pure helpers for the "Your data" section. */
import { placeKey } from "@/features/learn/scoring";
import { isVimUnitId } from "@/features/vim/notes";
import { shouldRemindBackup, type Backup } from "@/store/backup";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** How many lessons are marked done in a saved `lessons` map. */
export function lessonsDone(lessons: unknown): number {
  if (!isRecord(lessons)) return 0;
  return Object.values(lessons).filter((l) => isRecord(l) && l.done === true).length;
}

/** The steps of a finished Vim unit are not kept, so each counts as this many lessons here: the least such a unit has. */
const VIM_UNIT_LESSONS = 5;

/** How many units of the Vim course are finished in a saved `units` map. */
function vimUnitsDone(units: unknown): number {
  if (!isRecord(units)) return 0;
  return Object.entries(units).filter(([id, u]) => isVimUnitId(id) && isRecord(u) && u.checkPassed === true).length;
}

export interface BackupNudge {
  /** What is true now: "You have learned a lot and have no backup yet." */
  fact: string;
  /** What to do about it: "Download one now so it cannot be lost." */
  ask: string;
}

/**
 * The words that ask for a backup, or null when none is due. When one is due
 * is decided by `shouldRemindBackup` in src/store/backup.ts. `lessons` and
 * `units` are the saved maps of those names.
 */
export function backupNudge(a: {
  lastBackupAt: number | null;
  firstSeenAt: number | null;
  lessons: unknown;
  units: unknown;
  now: number;
}): BackupNudge | null {
  const { lastBackupAt, firstSeenAt, now } = a;
  const learned = lessonsDone(a.lessons) + VIM_UNIT_LESSONS * vimUnitsDone(a.units);
  if (!shouldRemindBackup({ lastBackupAt, firstSeenAt, lessonsDone: learned, now })) return null;
  return lastBackupAt === null
    ? { fact: "You have learned a lot and have no backup yet.", ask: "Download one now so it cannot be lost." }
    : { fact: "Your last backup is more than a month old.", ask: "Download a new one so it stays up to date." };
}

export interface BackupSummary {
  /** When the backup was made, or null if the file does not say. */
  madeAt: number | null;
  hasSettings: boolean;
  /** Finished steps of the typing course. */
  lessons: number;
  /** Finished units of the Vim course, whose steps are not kept. */
  vimUnits: number;
  results: number;
}

/** What a backup file holds, for the "are you sure" question before restoring it. */
export function summarizeBackup(backup: Backup): BackupSummary {
  const results = backup.data?.tables?.results;
  return {
    madeAt: typeof backup.exportedAt === "number" && Number.isFinite(backup.exportedAt) ? backup.exportedAt : null,
    hasSettings: isRecord(backup.settings),
    lessons: isRecord(backup.progress) ? lessonsDone(backup.progress.lessons) : 0,
    vimUnits: isRecord(backup.progress) ? vimUnitsDone(backup.progress.units) : 0,
    results: Array.isArray(results) ? results.length : 0,
  };
}

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** "your settings, 12 finished lessons, 3 finished Vim units and 40 results": the units only when there are any. */
export function backupHolds({ hasSettings, lessons, vimUnits, results }: BackupSummary): string {
  const parts = hasSettings ? ["your settings"] : [];
  // "0 finished lessons" would read as lost progress to somebody who only learns Vim.
  if (lessons > 0 || vimUnits === 0) parts.push(plural(lessons, "finished lesson", "finished lessons"));
  if (vimUnits > 0) parts.push(plural(vimUnits, "finished Vim unit", "finished Vim units"));
  return `${parts.join(", ")} and ${plural(results, "result", "results")}`;
}

/** "26 December 2026", in the learner's own time zone. */
export function formatDay(at: number): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(at));
}

/** What every unit's saved place starts with in sessionStorage. */
const PLACE_PREFIX = placeKey("");

/**
 * Forgets where the learner stopped in every half-done unit. For after an erase
 * or a restore, so no lesson of the learner who was here before reopens in the
 * middle. Takes the storage as an argument: `window.sessionStorage`.
 */
export function forgetSavedPlaces(store: Pick<Storage, "length" | "key" | "removeItem">): void {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(PLACE_PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}
