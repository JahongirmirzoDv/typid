/** What learners are told about syncing. */
import type { SyncProblem } from "./plan";

/** How things stand while sync is off, and what turning it on does. */
export const SYNC_IS_OFF = "Sync is off. What you do here stays on this device.";
export const SYNC_ABOUT =
  "Turn it on and you get a secret code. Enter the code on your other device, and both keep the same progress. Your progress is locked on this device before it is sent. Without the code it cannot be read, not even by the people who run Typid. Settings are not synced.";

/** What went wrong, and what the learner can do about it. */
export const PROBLEMS: Readonly<Record<SyncProblem, string>> = {
  offline: "There was no connection to the site. Typid tries again by itself.",
  often: "There were too many requests from here. Typid tries again in ten minutes.",
  full: "There is no room for new copies right now. Your progress is safe on this device. Typid tries again in an hour.",
  size: "Your progress has grown too large to sync. It is safe on this device. Use a backup file to move it.",
  newer: "Another device has a newer version of Typid. Reload this page to get it here too.",
  removed: "Sync was turned off on another device, and the copy was deleted. Everything on this device is still here.",
  damaged: "The copy could not be opened. Turn sync off everywhere, then turn it on again on the device with the most progress.",
  unavailable: "This address of the site cannot sync.",
  server: "The site could not answer just now. Typid tries again by itself.",
  busy: "Your other devices were syncing at the same time. Typid tries again by itself.",
  storage: "This browser did not let Typid read or save its data. Try a normal window, not a private one.",
};

/**
 * Why a code could not be looked up. Said in the dialog that takes the code,
 * where nothing tries again by itself: the learner has to press Join again.
 */
export function lookUpProblem(problem: SyncProblem): string {
  switch (problem) {
    case "offline":
      return "There is no connection right now. Check it, then press Join again.";
    case "often":
      return "There were too many requests from here. Wait a few minutes, then press Join again.";
    case "unavailable":
      return PROBLEMS.unavailable;
    case "storage":
      return PROBLEMS.storage;
    default:
      return "The site could not answer just now. Wait a minute, then press Join again.";
  }
}

/** Why sync is still on after the learner asked to delete the copy. Nothing tries that again by itself. */
export function deleteProblem(problem: SyncProblem): string {
  const when = problem === "offline" ? "Try again when you are online." : "Try again in a few minutes.";
  return `The copy could not be deleted. Sync is still on. ${when}`;
}
