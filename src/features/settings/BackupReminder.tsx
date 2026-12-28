"use client";

import { Download, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { noteReminderClosed, reminderClosedAt } from "./deviceNotes";
import { useBackupNudge } from "./useBackupNudge";

/** The "Your data" section of the settings page, and two rows of it: `sectionAnchor` and `rowLabelId` in rows.tsx. */
const DATA_SETTINGS = "/settings/#settings-data";
const BACKUP_ROW = "/settings/#setting-backup-label";
const SYNC_ROW = "/settings/#setting-sync-label";

const HIDE_KEY = "typid.settings.backupReminderHidden";
/** How long the first reminder rests after it was closed. */
const REST_MS = 14 * 86_400_000;

// "Hidden for this visit" lives in sessionStorage, with a variable as a
// fallback for browsers that block it (the same way as the test's banner).
let hiddenInMemory = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isHidden(): boolean {
  if (hiddenInMemory) return true;
  try {
    return window.sessionStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
}

function hide(): void {
  hiddenInMemory = true;
  try {
    window.sessionStorage.setItem(HIDE_KEY, "1");
  } catch {
    // Storage is blocked: the variable above still hides it until the page is reloaded.
  }
  listeners.forEach((l) => l());
}

function isResting(): boolean {
  const closedAt = reminderClosedAt();
  return closedAt !== null && Date.now() - closedAt < REST_MS;
}

function rest(): void {
  noteReminderClosed(Date.now());
  listeners.forEach((l) => l());
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="rounded-sm text-main underline underline-offset-4 hover:opacity-80">
      {children}
    </Link>
  );
}

/**
 * A slim line under the header for a learner whose progress nothing keeps safe
 * yet, or whose backup is old, on every page but Settings, which says the same
 * under "Your data". It links to the tools for it, steps back while someone is
 * typing, and goes away by itself once a backup is made or sync is on. Closed,
 * the first kind rests for two weeks and the other for the rest of the visit.
 *
 * Render once in the root layout, between <Header /> and <main>.
 */
export function BackupReminder() {
  const nudge = useBackupNudge();
  const hidden = useSyncExternalStore(subscribe, isHidden, () => false);
  const resting = useSyncExternalStore(subscribe, isResting, () => false);
  const onSettings = usePathname().startsWith("/settings");
  const first = nudge?.kind === "first";
  const shown = nudge !== null && !onSettings && !(first ? resting : hidden);

  // Always in the page, so screen readers announce the line when it appears.
  return (
    <div role="status" className="fade-while-typing no-print mx-auto w-full max-w-6xl px-4 sm:px-8">
      {shown && (
        <div className="mb-3 flex items-center gap-2 rounded-theme bg-surface py-1 pl-3 pr-1 text-sm text-text">
          <Download aria-hidden size={16} className="shrink-0 text-main" />
          <p className="min-w-0 flex-1 py-1">
            {nudge.fact}{" "}
            {first ? (
              <>
                <TextLink href={BACKUP_ROW}>Save a backup</TextLink> or <TextLink href={SYNC_ROW}>turn on sync</TextLink>.
              </>
            ) : (
              <TextLink href={DATA_SETTINGS}>Make a backup</TextLink>
            )}
          </p>
          <button
            type="button"
            onClick={first ? rest : hide}
            aria-label={first ? "Close this reminder" : "Hide this message for now"}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-sub hover:bg-surface-2 hover:text-text"
          >
            <X aria-hidden size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
