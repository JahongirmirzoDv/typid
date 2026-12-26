/** Small pure helpers for the "Your data" section. */
import type { Backup } from "@/store/backup";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** How many lessons are marked done in a saved `lessons` map. */
export function lessonsDone(lessons: unknown): number {
  if (!isRecord(lessons)) return 0;
  return Object.values(lessons).filter((l) => isRecord(l) && l.done === true).length;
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
