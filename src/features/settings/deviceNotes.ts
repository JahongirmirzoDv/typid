/**
 * Two small notes that belong to this browser and not to what was learned: they
 * are in no backup, are never synced, and go when the learner who left them
 * does (`forgetLearner`). Call in event handlers and effects only. Nothing
 * here throws; without storage a note lasts for the visit.
 */
import { safeStorage } from "@/store/storage";

const storage = safeStorage();

/** Ids of the assignments that were opened here by the learner whose progress this is, the latest first. */
const OPENED_KEY = "typid.assignments-opened";
const OPENED_MAX = 30;

export function openedAssignments(): string[] {
  try {
    const ids: unknown = JSON.parse((storage.getItem(OPENED_KEY) as string | null) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function noteOpened(id: string): void {
  const ids = [id, ...openedAssignments().filter((one) => one !== id)];
  storage.setItem(OPENED_KEY, JSON.stringify(ids.slice(0, OPENED_MAX)));
}

/** When the reminder to keep the progress safe was closed, epoch ms. */
const CLOSED_KEY = "typid.reminder-closed";

export function reminderClosedAt(): number | null {
  const at = Number(storage.getItem(CLOSED_KEY) ?? NaN);
  return Number.isFinite(at) ? at : null;
}

export function noteReminderClosed(at: number): void {
  storage.setItem(CLOSED_KEY, String(at));
}

export function forgetDeviceNotes(): void {
  storage.removeItem(OPENED_KEY);
  storage.removeItem(CLOSED_KEY);
}
