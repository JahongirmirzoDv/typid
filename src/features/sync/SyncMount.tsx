"use client";

import { useEffect } from "react";
import { onSyncSwitch, readSync } from "@/store/syncState";
import { toast } from "@/ui/toast";

/** How long to wait before the code for syncing is asked for again when it did not arrive. */
const AGAIN_MS = 60_000;

/**
 * Says something that must not be missed: once the page is in view, and no
 * dialog lies over the message. Not at all when sync was turned on again by then.
 */
function tellInView(text: string): void {
  if (readSync() !== null) return;
  const later = () => tellInView(text);
  const dialog = document.querySelector("dialog[open]");
  if (document.hidden) document.addEventListener("visibilitychange", later, { once: true });
  else if (dialog) dialog.addEventListener("close", later, { once: true });
  else toast(text);
}

/**
 * Runs syncing on every page, for learners who turned it on. Only then is the
 * code for it asked for here. The one other place that asks for it is the row
 * on the settings page (`DataRows.tsx`), when that page is opened. Rendered
 * once, in the root layout.
 */
export function SyncMount() {
  useEffect(() => {
    let stop: (() => void) | null = null;
    let load: (() => void) | null = null;
    let stopTelling: (() => void) | null = null;
    let gone = false;
    let starting = false;
    let again = 0;

    const follow = async () => {
      window.clearTimeout(again);
      if (readSync() === null) {
        stop?.();
        stop = null;
        load?.();
        return;
      }
      if (stop || starting) return;
      starting = true;
      try {
        const [{ loadStatus, useSyncStatus }, { watch }, { PROBLEMS }] = await Promise.all([
          import("./engine"),
          import("./watch"),
          import("./messages"),
        ]);
        if (gone) return;
        load = loadStatus;
        // Another device ended it: the learner would go on in the belief that everything is synced.
        stopTelling ??= useSyncStatus.subscribe((now, before) => {
          if (now.problem === "removed" && before.problem !== "removed") tellInView(PROBLEMS.removed);
        });
        loadStatus();
        if (readSync() !== null) stop = watch();
      } catch {
        // The code did not arrive (no connection). Nothing is lost meanwhile.
        if (!gone) again = window.setTimeout(() => void follow(), AGAIN_MS);
      } finally {
        starting = false;
      }
    };

    void follow();
    const stopListening = onSyncSwitch(() => void follow());
    const onOnline = () => void follow();
    window.addEventListener("online", onOnline);
    return () => {
      gone = true;
      window.clearTimeout(again);
      window.removeEventListener("online", onOnline);
      stopListening();
      stopTelling?.();
      stop?.();
    };
  }, []);
  return null;
}
