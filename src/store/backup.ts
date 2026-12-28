import { DATA_VERSION, exportData, importData, localDay, wipeData, type DataBackup } from "./db";
import { DEFAULT_PROGRESS, PROGRESS_VERSION, sanitizeProgress, useProgress } from "./progress";
import { SETTINGS_VERSION, storedSettings, useSettings } from "./settings";
import { soundTables } from "./rows";
import { forgetPast, stopSync } from "./syncState";

/** Bump when the backup file's own shape changes. */
export const BACKUP_VERSION = 1;

export interface Backup {
  app: "typid";
  version: number;
  exportedAt: number;
  settings?: unknown;
  progress?: unknown;
  data?: DataBackup;
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; reason: string };

/** Checks that a file's text is a Typid backup this version can read. */
export function parseBackup(text: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: "This file is not a Typid backup." };
  }
  const b = value as Partial<Backup> | null;
  if (!b || typeof b !== "object" || b.app !== "typid" || typeof b.version !== "number") {
    return { ok: false, reason: "This file is not a Typid backup." };
  }
  if (b.version > BACKUP_VERSION) {
    return { ok: false, reason: "This backup was made by a newer version of Typid. Reload the site and try again." };
  }
  return { ok: true, backup: b as Backup };
}

export function backupFileName(day: string): string {
  return `typid-backup-${day}.json`;
}

const DAY_MS = 86_400_000;

/**
 * Whether to suggest making a backup. A browser can clear what a site saved
 * (Safari may do so after seven days of use without a visit), so a learner whose
 * progress nothing else keeps hears of it once there is something to lose and
 * they have come back twice. After a first backup it is about a new one, once a month.
 */
export function shouldRemindBackup(a: {
  lastBackupAt: number | null;
  /** Sync keeps a copy of everything. */
  synced: boolean;
  /** Days with any practice, today included. */
  daysPractised: number;
  stepsDone: number;
  now: number;
}): boolean {
  if (a.stepsDone < 5) return false;
  if (a.lastBackupAt !== null) return a.now - a.lastBackupAt >= 30 * DAY_MS;
  return !a.synced && a.daysPractised >= 3;
}

function pick<T extends object>(state: T, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = (state as Record<string, unknown>)[k];
  return out;
}

/** Collects everything the site has stored into one object. */
export async function createBackup(now: number): Promise<Backup> {
  return {
    app: "typid",
    version: BACKUP_VERSION,
    exportedAt: now,
    settings: storedSettings(useSettings.getState()),
    progress: pick(useProgress.getState(), Object.keys(DEFAULT_PROGRESS)),
    data: await exportData(),
  };
}

/** Downloads a backup file and records that a backup was made. */
export async function downloadBackup(now: number): Promise<void> {
  const backup = await createBackup(now);
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = backupFileName(localDay(now));
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  useProgress.getState().patch({ lastBackupAt: now });
}

/**
 * Replaces everything stored with the contents of a backup. The data goes in
 * first: if it cannot be imported, nothing has changed at all.
 */
export async function restoreBackup(backup: Backup): Promise<void> {
  // A file can be damaged, or made by someone else: a row that would break a page stays out.
  const { tables, sound } = soundTables(backup.data?.tables);
  // Nothing in it is whole: better to keep what is here.
  if (!sound && Object.values(tables).every((rows) => rows.length === 0)) throw new Error("This backup is damaged.");
  await importData({ version: DATA_VERSION, tables });
  // With sync on, the next round must not take what the file does not hold for something deleted.
  forgetPast();
  useSettings.getState().replace((backup.settings ?? {}) as never);
  const progress = sanitizeProgress(backup.progress);
  // The file is a backup itself, and it was put together before its own
  // "last backup" could be written into it.
  if (typeof backup.exportedAt === "number" && Number.isFinite(backup.exportedAt)) {
    progress.lastBackupAt = backup.exportedAt;
  }
  useProgress.getState().replace(progress);
}

/**
 * Erases all saved progress, history and settings. Sync is turned off first:
 * an empty device that went on syncing would look like one where everything
 * was deleted, or fill up again from the shared copy.
 */
export async function eraseEverything(): Promise<void> {
  stopSync();
  useSettings.getState().reset();
  useProgress.getState().reset();
  await wipeData();
}

export const STORE_VERSIONS = { settings: SETTINGS_VERSION, progress: PROGRESS_VERSION, data: DATA_VERSION };
