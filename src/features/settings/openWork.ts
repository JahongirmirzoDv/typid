/**
 * For after an erase, a restore or a change of learner, so nothing of the
 * learner who was here before stays on screen or resumes. Call in event
 * handlers and effects only.
 */
import { loadToday } from "@/features/motivation/today";
import { forgetVimPlaces } from "@/features/vim/place";
import { forgetSavedPlaces } from "./data";
import { forgetDeviceNotes } from "./deviceNotes";

/** Forgets every half-done lesson, so none reopens in the middle. */
export function forgetOpenWork(): void {
  try {
    forgetSavedPlaces(window.sessionStorage);
  } catch {
    // Session storage is switched off, so no place was saved.
  }
  forgetVimPlaces();
}

/** The same, and what this browser noted about the learner. */
export function forgetLearner(): void {
  forgetOpenWork();
  forgetDeviceNotes();
}

/** Forgets the learner who was here, and the header reads today's minutes again from what is stored now. */
export async function showStoredData(): Promise<void> {
  forgetLearner();
  await loadToday(Date.now());
}
