/**
 * "No, I am someone else": the progress of the learner who was here before
 * goes into a file, and only then out of this browser (`cleanStart.ts`).
 */
import { loadToday } from "@/features/motivation/today";
import { alone, endRound } from "@/features/sync/lock";
import { createBackup } from "@/store/backup";
import { db, exportData, localDay, type DataBackup, type KvRow } from "@/store/db";
import { PROGRESS_KEY, useProgress, type Progress } from "@/store/progress";
import { UNDER_WAY, clearDatabase, clearTheRest } from "./cleanStart";
import type { StoredAssignment } from "./saved";

/** True when a learner did something here before. A first visit alone is not progress. */
export function holdsProgress({ units, lessons, xp, badges }: Pick<Progress, "units" | "lessons" | "xp" | "badges">): boolean {
  return xp > 0 || [units, lessons, badges].some((one) => Object.keys(one).length > 0);
}

/** A backup of the learner who was here before, and what was stored when it was made. */
export interface EarlierLearner {
  name: string;
  /** What goes into the file. */
  text: string;
  progress: string | null;
  tables: string;
}

/** "typid-backup-earlier-learner-2026-12-29-0905.json": the time tells two files of one day apart. */
function fileName(at: number): string {
  const time = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `typid-backup-earlier-learner-${localDay(at)}-${two(time.getHours())}${two(time.getMinutes())}.json`;
}

/** The running badge totals (`award.ts`). A page that finds none counts them from the results, so writing them is nothing new. */
const TOTALS_KEY = "motivation.totals";

/** What the tables hold, to tell whether anything was saved since. */
function contents(tables: DataBackup["tables"]): string {
  return JSON.stringify({ ...tables, kv: tables.kv?.filter((row) => (row as KvRow).key !== TOTALS_KEY) });
}

/** Puts everything that is stored into the text of a backup file. */
export async function earlierLearner(at: number): Promise<EarlierLearner> {
  // Another tab may have saved something that this one has not heard of yet.
  await useProgress.persist.rehydrate();
  const progress = localStorage.getItem(PROGRESS_KEY);
  const backup = await createBackup(at);
  return { name: fileName(at), text: JSON.stringify(backup), progress, tables: contents(backup.data?.tables ?? {}) };
}

/**
 * - done: this browser holds the new learner's assignment and nothing else.
 * - changed: something was saved that is not in the file. Nothing was cleared.
 * - failed: the browser would not do it. Nothing was cleared.
 */
export type CleanStart = "done" | "changed" | "failed";

/** Clears this browser for a new learner, if the file holds everything that is stored now. Never throws. */
export async function startClean(file: EarlierLearner, note: StoredAssignment): Promise<CleanStart> {
  const work = async (): Promise<CleanStart> => {
    if (localStorage.getItem(PROGRESS_KEY) !== file.progress) return "changed";
    try {
      localStorage.setItem(UNDER_WAY, String(note.at));
      // Compared and cleared in one step: a run that is saved meanwhile comes before it, and is noticed, or after it.
      const cleared = await db().transaction("rw", db().tables, async () => {
        const { tables } = await exportData();
        if (contents(tables) !== file.tables) return false;
        await clearDatabase(note);
        return true;
      });
      if (cleared) clearTheRest();
      else localStorage.removeItem(UNDER_WAY);
      return cleared ? "done" : "changed";
    } catch {
      localStorage.removeItem(UNDER_WAY);
      return "failed";
    }
  };
  try {
    // One that hangs would keep the new learner waiting.
    endRound();
    const result = await alone(work);
    // The header keeps the minutes of today in memory, and those were the earlier learner's.
    if (result === "done") await loadToday(Date.now());
    return result;
  } catch {
    return "failed";
  }
}
