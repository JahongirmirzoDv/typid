"use client";

/** Runs rounds by themselves: notices what is saved, and picks quiet moments (`plan.ts`). */
import Dexie from "dexie";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { readSync } from "@/store/syncState";
import { useUi } from "@/store/ui";
import { isBusy, noteChange, syncNow, useSyncStatus } from "./engine";
import { waitForNext } from "./plan";

const PROGRESS_KEYS = Object.keys(DEFAULT_PROGRESS) as (keyof typeof DEFAULT_PROGRESS)[];
/** How Dexie names what was written: "idb://typid/results/". */
const DATABASE = "idb://typid/";
const OWN_NOTES = `${DATABASE}sync/`;

/** Starts watching. Returns a function that stops. */
export function watch(): () => void {
  let timer = 0;
  let changedAt: number | null = null;
  let firstChangeAt: number | null = null;
  let cameAt = Date.now();
  let running = false;
  let stopped = false;

  /** Works out anew when the next round is due. Called whenever something it depends on changes. */
  const plan = () => {
    window.clearTimeout(timer);
    const state = readSync();
    if (stopped || running || !state) return;
    const { problem, failures, triedAt } = useSyncStatus.getState();
    const wait = waitForNext(
      { dirty: state.dirty, typing: isBusy(useUi.getState()), hidden: document.hidden, cameAt, changedAt, firstChangeAt, syncedAt: state.syncedAt, triedAt, failures, problem },
      Date.now(),
    );
    if (wait !== null) timer = window.setTimeout(run, wait);
  };

  const run = async () => {
    // Turned off since this was planned.
    if (!readSync()) return;
    running = true;
    changedAt = firstChangeAt = null;
    await syncNow();
    running = false;
    plan();
  };

  const changed = () => {
    if (!readSync()) return;
    noteChange();
    changedAt = Date.now();
    firstChangeAt ??= changedAt;
    plan();
  };

  const stopProgress = useProgress.subscribe((now, before) => {
    // Loading what is saved is not a change to it.
    if (now.hydrated && before.hydrated && PROGRESS_KEYS.some((key) => now[key] !== before[key])) changed();
  });
  const onWrite = (parts: Record<string, unknown>) => {
    if (Object.keys(parts).some((part) => part.startsWith(DATABASE) && !part.startsWith(OWN_NOTES))) changed();
  };
  Dexie.on("storagemutated", onWrite);
  const stopTyping = useUi.subscribe((now, before) => {
    if (isBusy(now) !== isBusy(before)) plan();
  });
  const onOnline = () => {
    // The reason to wait is gone.
    if (useSyncStatus.getState().problem === "offline") useSyncStatus.setState({ problem: null, failures: 0 });
    plan();
  };
  const onVisible = () => {
    if (!document.hidden) cameAt = Date.now();
    plan();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onOnline);
  plan();

  return () => {
    stopped = true;
    window.clearTimeout(timer);
    stopProgress();
    stopTyping();
    Dexie.on.storagemutated.unsubscribe(onWrite);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", onOnline);
  };
}
