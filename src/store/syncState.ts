/**
 * What this device remembers about syncing: the code, and where it stands with
 * the learner's other devices. Kept apart from progress and settings, because
 * it belongs to this browser: it is in no backup and is never sent anywhere.
 *
 * The part that belongs to the database (`joinData` in db.ts) is kept there,
 * so that both are written, or lost, together.
 */
import type { Past } from "@/features/sync/round";
import type { Progress } from "./progress";
import { safeStorage } from "./storage";

export const SYNC_KEY = "typid.sync";
/**
 * `dirty`, by itself: "no" when there is nothing to send. Any tab notes a change at any time, and each hears
 * a moment late of what the others write. If it wrote the whole state for that, it could put back an old
 * `past`, and what a round had just brought here would be counted once more.
 */
const DIRTY_KEY = "typid.sync.dirty";
/** Why sync is off when that was not decided here: "removed" when it was ended on another device. */
export const ENDED_KEY = "typid.sync.ended";

export interface SyncState {
  /** The secret that joins the learner's devices (`features/sync/code.ts`). */
  code: string;
  /** This device's own name among them: random, and new each time sync is turned on. */
  device: string;
  /** What the progress last had in common with the shared copy. */
  past: Past<Progress> | null;
  /** The version of the shared copy this device last saw. */
  version: string | null;
  /** When a round last ended well, epoch ms. */
  syncedAt: number | null;
  /** True when something was saved here since then. */
  dirty: boolean;
  /** When everything here was last compared with the copy, and not only what was noted as changed. */
  comparedAt: number | null;
  /** True once this device has met the shared copy, or stored it. */
  met: boolean;
  /** What was stored here at the end of the last round, in short (`fingerprint` in engine.ts). */
  mark: string | null;
}

const storage = safeStorage();

/** The state, or `null` while sync is off. */
export function readSync(): SyncState | null {
  let value: Partial<SyncState> | null;
  try {
    value = JSON.parse(storage.getItem(SYNC_KEY) as string | null ?? "null") as Partial<SyncState> | null;
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  if (typeof value.code !== "string" || value.code.length !== 24 || typeof value.device !== "string") return null;
  return {
    code: value.code,
    device: value.device,
    past: value.past ?? null,
    version: typeof value.version === "string" ? value.version : null,
    syncedAt: typeof value.syncedAt === "number" ? value.syncedAt : null,
    dirty: storage.getItem(DIRTY_KEY) !== "no",
    comparedAt: typeof value.comparedAt === "number" ? value.comparedAt : null,
    met: value.met === true,
    mark: typeof value.mark === "string" ? value.mark : null,
  };
}

const switched = new Set<() => void>();
const tellSwitched = () => [...switched].forEach((listener) => listener());

/** Calls `listener` when sync is turned on or off, here or in another tab. Returns a function that stops listening. */
export function onSyncSwitch(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === SYNC_KEY || e.key === null) listener();
  };
  switched.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    switched.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const write = (state: Omit<SyncState, "dirty">) => storage.setItem(SYNC_KEY, JSON.stringify(state));

/** Turns sync on with a code. The device starts with no past: what is here and what is there are put together. */
export function startSync(code: string): void {
  const device = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");
  storage.removeItem(ENDED_KEY);
  storage.removeItem(DIRTY_KEY);
  write({ code, device, past: null, version: null, syncedAt: null, comparedAt: null, met: false, mark: null });
  tellSwitched();
}

/**
 * Changes parts of the state. Does nothing once sync is off. Everything but
 * `dirty` is for the round, or whatever else holds the lock on syncing, and for
 * a backup that takes the place of what was here.
 */
export function updateSync({ dirty, ...change }: Partial<Omit<SyncState, "code">>): void {
  const state = readSync();
  if (!state) return;
  const { dirty: noted, ...rest } = state;
  // Should the page be closed in between, a change is better noted for nothing than not at all.
  if (dirty === true && !noted) storage.setItem(DIRTY_KEY, "yes");
  if (Object.keys(change).length > 0) write({ ...rest, ...change });
  if (dirty === false && noted) storage.setItem(DIRTY_KEY, "no");
}

/**
 * Turns sync off on this device. What is stored here, and the shared copy,
 * stay as they are. `why` is kept when the learner did not do it here, so that
 * they can be told.
 */
export function stopSync(why?: "removed"): void {
  if (why) storage.setItem(ENDED_KEY, why);
  else storage.removeItem(ENDED_KEY);
  storage.removeItem(SYNC_KEY);
  storage.removeItem(DIRTY_KEY);
  tellSwitched();
}

/** True when sync is off here because it was ended, and the copy deleted, on another device. */
export function endedElsewhere(): boolean {
  return readSync() === null && storage.getItem(ENDED_KEY) === "removed";
}

/** For when other data took the place of what was here: the next round starts with no past. */
export function forgetPast(): void {
  updateSync({ past: null, version: null, dirty: true });
}
