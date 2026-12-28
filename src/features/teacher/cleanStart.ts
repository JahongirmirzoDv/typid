/**
 * A clean start for another learner in the same browser, once the first
 * learner's progress is in a file (`newLearner.ts` makes it and asks for this).
 *
 * What is stored lies in two places that cannot be written in one step: the
 * database, and localStorage with the progress and the sync code. So the
 * database goes first, in one step that also puts the new learner's assignment
 * there. If that fails, nothing has changed. Once it is done the rest follows
 * at once, and a note in localStorage says that it has to: if the page is
 * closed in between, the next page brings it to its end. All of it holds the
 * lock on syncing, so no round can bring the first learner's rows back or take
 * the empty database for something deleted.
 */
import { alone } from "@/features/sync/lock";
import { DATA_VERSION, db, importData } from "@/store/db";
import { PROGRESS_KEY, useProgress } from "@/store/progress";
import { stopSync } from "@/store/syncState";
import { forgetLearner, showStoredData } from "@/features/settings/openWork";
import { PUPIL_KEY } from "./keys";
import type { StoredAssignment } from "./saved";

/** Holds the `at` of the new learner's assignment while a clean start is under way, and `DONE` for a moment after it. */
export const UNDER_WAY = "typid.clean-start";
const DONE = "done";

/** The database, empty but for the assignment. In one step: it happens as a whole or not at all. */
export async function clearDatabase(note: StoredAssignment): Promise<void> {
  await importData({ version: DATA_VERSION, tables: { kv: [{ key: PUPIL_KEY, value: note, updatedAt: note.at }] } });
}

/**
 * Everything else of the first learner's. The copy on the site is left alone:
 * their other devices, and their code, still have it. Nothing in here waits.
 */
export function clearTheRest(): void {
  stopSync();
  // Removed first: writing can fail, and what is not there cannot come back.
  localStorage.removeItem(PROGRESS_KEY);
  useProgress.getState().reset();
  forgetLearner();
  try {
    // Two changes, so that other tabs hear that it is done, and not just that it is over.
    localStorage.setItem(UNDER_WAY, DONE);
  } catch {
    // They hear of the empty progress all the same.
  }
  localStorage.removeItem(UNDER_WAY);
}

function underWay(): string | null {
  try {
    return localStorage.getItem(UNDER_WAY);
  } catch {
    // Without storage nothing can have been begun.
    return null;
  }
}

/**
 * Ends what a page that was closed had begun: brings it to its end when the
 * database is already the new learner's, and else leaves everything as it is.
 * True when there is a clean start now.
 */
export async function endCleanStart(): Promise<boolean> {
  if (underWay() === null) return false;
  const cleared = await alone(async () => {
    // Read again: a tab that is still open may just have finished it.
    const at = underWay();
    if (at === null) return false;
    const note = (await db().kv.get(PUPIL_KEY))?.value as Partial<StoredAssignment> | undefined;
    if (typeof note?.code !== "string" || String(note.at) !== at) {
      localStorage.removeItem(UNDER_WAY);
      return false;
    }
    // Once more, for what may have come into it meanwhile.
    await clearDatabase({ code: note.code, at: Number(at) });
    clearTheRest();
    return true;
  });
  if (cleared) await showStoredData();
  return cleared;
}

/** Calls `listener` when another tab has made a clean start. Returns a function that stops listening. */
export function onCleanStart(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === UNDER_WAY && e.newValue === DONE) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
