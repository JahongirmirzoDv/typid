"use client";

import { Download, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useProgress } from "@/store/progress";
import { backupNudge } from "./data";

/** The "Your data" section of the settings page: `sectionAnchor("data")` in rows.tsx. */
const DATA_SETTINGS = "/settings/#settings-data";

const HIDE_KEY = "typid.settings.backupReminderHidden";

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

/**
 * A slim line under the header for a learner who is due a backup, on every
 * page but Settings, which says the same under "Your data". It links to the
 * backup tools, steps back while someone is typing, can be hidden for the rest
 * of the visit, and goes away by itself once a backup is made.
 *
 * Render once in the root layout, between <Header /> and <main>.
 */
export function BackupReminder() {
  const ready = useProgress((s) => s.hydrated);
  const lastBackupAt = useProgress((s) => s.lastBackupAt);
  const firstSeenAt = useProgress((s) => s.firstSeenAt);
  const lessons = useProgress((s) => s.lessons);
  const units = useProgress((s) => s.units);
  const hidden = useSyncExternalStore(subscribe, isHidden, () => false);
  const onSettings = usePathname().startsWith("/settings");
  // Read once per visit; a reminder does not need to tick.
  const [now] = useState(() => Date.now());
  const nudge = ready && !hidden && !onSettings ? backupNudge({ lastBackupAt, firstSeenAt, lessons, units, now }) : null;

  // Always in the page, so screen readers announce the line when it appears.
  return (
    <div role="status" className="fade-while-typing no-print mx-auto w-full max-w-6xl px-4 sm:px-8">
      {nudge && (
        <div className="mb-3 flex items-center gap-2 rounded-theme bg-surface py-1 pl-3 pr-1 text-sm text-text">
          <Download aria-hidden size={16} className="shrink-0 text-main" />
          <p className="min-w-0 flex-1 py-1">
            {nudge.fact}{" "}
            <Link href={DATA_SETTINGS} className="rounded-sm text-main underline underline-offset-4 hover:opacity-80">
              Make a backup
            </Link>
          </p>
          <button
            type="button"
            onClick={hide}
            aria-label="Hide this message for now"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-sub hover:bg-surface-2 hover:text-text"
          >
            <X aria-hidden size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
