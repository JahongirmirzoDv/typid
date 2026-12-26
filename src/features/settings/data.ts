/** Small pure helpers for the "Your data" section. */
import { placeKey } from "@/features/learn/scoring";
import { shouldRemindBackup, type Backup } from "@/store/backup";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** How many lessons are marked done in a saved `lessons` map. */
export function lessonsDone(lessons: unknown): number {
  if (!isRecord(lessons)) return 0;
  return Object.values(lessons).filter((l) => isRecord(l) && l.done === true).length;
}

export interface BackupNudge {
  /** What is true now: "You have learned a lot and have no backup yet." */
  fact: string;
  /** What to do about it: "Download one now so it cannot be lost." */
  ask: string;
}

/**
 * The words that ask for a backup, or null when none is due. When one is due
 * is decided by `shouldRemindBackup` in src/store/backup.ts. `lessons` is the
 * saved `lessons` map.
 */
export function backupNudge(a: {
  lastBackupAt: number | null;
  firstSeenAt: number | null;
  lessons: unknown;
  now: number;
}): BackupNudge | null {
  const { lastBackupAt, firstSeenAt, now } = a;
  if (!shouldRemindBackup({ lastBackupAt, firstSeenAt, lessonsDone: lessonsDone(a.lessons), now })) return null;
  return lastBackupAt === null
    ? { fact: "You have learned a lot and have no backup yet.", ask: "Download one now so it cannot be lost." }
    : { fact: "Your last backup is more than a month old.", ask: "Download a new one so it stays up to date." };
}

export interface BackupSummary {
  /** When the backup was made, or null if the file does not say. */
  madeAt: number | null;
  hasSettings: boolean;
  lessons: number;
  results: number;
}

/** What a backup file holds, for the "are you sure" question before restoring it. */
export function summarizeBackup(backup: Backup): BackupSummary {
  const results = backup.data?.tables?.results;
  return {
    madeAt: typeof backup.exportedAt === "number" && Number.isFinite(backup.exportedAt) ? backup.exportedAt : null,
    hasSettings: isRecord(backup.settings),
    lessons: isRecord(backup.progress) ? lessonsDone(backup.progress.lessons) : 0,
    results: Array.isArray(results) ? results.length : 0,
  };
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
