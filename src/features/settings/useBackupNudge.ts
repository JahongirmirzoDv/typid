"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getDays } from "@/store/db";
import { useProgress } from "@/store/progress";
import { onSyncSwitch, readSync } from "@/store/syncState";
import { backupNudge, stepsDone, type BackupNudge } from "./data";

/** What this learner should hear about keeping their progress safe, or null. */
export function useBackupNudge(): BackupNudge | null {
  const ready = useProgress((s) => s.hydrated);
  const lastBackupAt = useProgress((s) => s.lastBackupAt);
  const lessons = useProgress((s) => s.lessons);
  const units = useProgress((s) => s.units);
  // Every run gives points: after each, today may have become one more day of practice.
  const xp = useProgress((s) => s.xp);
  const synced = useSyncExternalStore(onSyncSwitch, () => readSync() !== null, () => false);
  // Read once per visit; a reminder does not need to tick.
  const [now] = useState(() => Date.now());
  const [daysPractised, setDaysPractised] = useState(0);

  // For everybody else the days do not matter, and the database is left alone.
  const waiting = ready && lastBackupAt === null && !synced && stepsDone(lessons, units) > 0;
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    getDays()
      .then((days) => live && setDaysPractised(days.filter((day) => day.runs > 0).length))
      // Without them there is no reminder.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [waiting, xp]);

  return ready ? backupNudge({ lastBackupAt, synced, daysPractised, lessons, units, now }) : null;
}
