"use client";

/**
 * Syncing as the rest of the site sees it: turn it on, turn it off, run a
 * round. When rounds run by themselves is in `watch.ts`; what a round does is
 * in `round.ts`.
 */
import { loadToday } from "@/features/motivation/today";
import { clearPast, joinData, type DataChanges, type DayRow } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type Progress } from "@/store/progress";
import { endedElsewhere, readSync, startSync, stopSync, updateSync } from "@/store/syncState";
import { useUi } from "@/store/ui";
import { deriveKeys, type SyncKeys } from "./code";
import { changesTo, same, type Tables } from "./merge";
import type { SyncProblem } from "./plan";
import { SyncError, connect } from "./remote";
import { NEVER_MET, joinProgress, joinTables, syncRound, type LocalPort, type Past, type Snapshot } from "./round";
import { OFF, useSyncStatus } from "./status";

export { useSyncStatus, type SyncStatus } from "./status";

/** Reads from storage whether sync is on. */
export function loadStatus(): void {
  const state = readSync();
  useSyncStatus.setState(state ? { on: true, syncedAt: state.syncedAt } : { ...OFF, problem: endedElsewhere() ? "removed" : null });
}

/**
 * True while someone is typing or answering against the clock. Nobody does in
 * a page that is out of view, whatever was left open there.
 */
export const isBusy = (ui: { typing: boolean; handsOn: boolean }): boolean =>
  (ui.typing || ui.handsOn) && !(typeof document !== "undefined" && document.hidden);

/** Resolves when nobody is typing. */
function quiet(): Promise<void> {
  if (!isBusy(useUi.getState())) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (isBusy(useUi.getState())) return;
      stop();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", check);
      resolve();
    };
    const stop = useUi.subscribe(check);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", check);
  });
}

const randomName = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");

function currentProgress(): Progress {
  const state = useProgress.getState() as unknown as Record<string, unknown>;
  return Object.fromEntries(Object.keys(DEFAULT_PROGRESS).map((key) => [key, state[key]])) as unknown as Progress;
}

/** Sync was turned off, or turned on with another code, while a round was under way. */
class StoppedError extends Error {}

/** This browser's side of a round. */
function here(code: string, name: string): LocalPort {
  let device = name;
  const stillOn = () => {
    const state = readSync();
    if (state?.code !== code || state.device !== device) throw new StoppedError();
    return state;
  };
  return {
    quiet,
    async join(theirs) {
      stillOn();
      const names = { rev: randomName(), device, line: randomName(), spare: randomName() };
      const tables = await joinData((mine, past) => {
        const joined = joinTables((past as Past<Tables> | undefined) ?? NEVER_MET, mine, theirs, names);
        const changes = changesTo(mine, joined.merged) as DataChanges;
        return { ...changes, past: joined.past, result: { ...joined, wrote: Object.keys(changes.put).length + Object.keys(changes.drop).length > 0 } };
      });

      // From here to the end nothing waits, so no run can earn anything in between.
      const state = stillOn();
      const mine = currentProgress();
      const joined = joinProgress(state.past ?? NEVER_MET, mine, theirs, (tables.merged.days ?? []) as DayRow[], tables.stamp);
      if (!same(joined.merged, mine)) useProgress.getState().replace(joined.merged);
      device = tables.stamp.name;
      updateSync({ past: joined.past, device });

      if (tables.wrote) {
        useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 }));
        void loadToday(Date.now());
      }
      const next: Snapshot = { app: "typid-sync", version: 1, savedAt: Date.now(), ...tables.stamp.marks, tables: tables.sent, progress: joined.merged };
      return { next, changed: tables.changed || joined.changed };
    },
  };
}

/** Counts what is saved here, so that a change made during a round is not taken for sent. */
let changes = 0;
export function noteChange(): void {
  changes++;
  if (readSync()?.dirty === false) updateSync({ dirty: true });
}

/** How often everything is compared with the copy, in case a change was missed when it was noted. Otherwise a short question is enough. */
const COMPARE_MS = 24 * 3_600_000;

let known: { code: string; keys: SyncKeys } | null = null;
async function keysOf(code: string): Promise<SyncKeys> {
  if (known?.code !== code) known = { code, keys: await deriveKeys(code) };
  return known.keys;
}

function problemOf(error: unknown): SyncProblem {
  if (error instanceof SyncError) return error.problem;
  return error instanceof Error && error.message.includes("busy") ? "busy" : "storage";
}

let turn: Promise<unknown> = Promise.resolve();
let waiting = 0;

/**
 * One piece of work at a time, in all tabs of this browser. "Working" is shown
 * from the moment it is asked for: while it waits for its turn, the time of the
 * last round is old news.
 */
function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  waiting++;
  useSyncStatus.setState({ working: true });
  const next = turn
    .then(() => (locks ? (locks.request("typid.sync", work) as Promise<T>) : work()))
    // Not shown any more once sync is off: what still ends then is of no interest.
    .finally(() => useSyncStatus.setState((s) => ({ working: --waiting > 0 && s.on })));
  turn = next.catch(() => undefined);
  return next;
}

async function round(): Promise<SyncProblem | null> {
  const state = readSync();
  if (!state) return null;
  const started = changes;
  const triedAt = Date.now();
  useSyncStatus.setState({ on: true, triedAt });
  try {
    // Before that, everything the learner earned would look lost.
    if (!useProgress.getState().hydrated) await useProgress.persist.rehydrate();
    const remote = connect(await keysOf(state.code), state.syncedAt === null);
    const compared = state.comparedAt !== null && Date.now() - state.comparedAt < COMPARE_MS;
    const nothingNew = compared && !state.dirty && state.version !== null && (await remote.isStill(state.version));
    if (!nothingNew) await syncRound(here(state.code, state.device), remote);
    const syncedAt = Date.now();
    updateSync({ syncedAt, ...(nothingNew ? null : { version: remote.version, comparedAt: syncedAt }), dirty: changes !== started });
    if (readSync()) useSyncStatus.setState({ syncedAt, problem: null, failures: 0 });
    return null;
  } catch (error) {
    if (error instanceof StoppedError) return null;
    const problem = problemOf(error);
    if (problem === "removed") {
      stopSync("removed");
      useSyncStatus.setState({ ...OFF, working: true, problem });
      await clearPast().catch(() => undefined);
      return problem;
    }
    useSyncStatus.setState((s) => ({ problem, failures: s.failures + 1 }));
    return problem;
  }
}

/** Runs a round now. Gives what went wrong, or `null`. Never throws. */
export function syncNow(): Promise<SyncProblem | null> {
  return oneAtATime(round);
}

/** Turns sync on with a code, new or from another device, and runs the first round. */
export function turnOn(code: string): Promise<SyncProblem | null> {
  return oneAtATime(async () => {
    // No past: whatever is here and whatever is there are put together.
    await joinData(() => ({ put: {}, drop: {}, past: undefined, result: null }));
    startSync(code);
    useSyncStatus.setState({ ...OFF, working: true, on: true });
    return round();
  }).catch(() => "storage" as const);
}

/**
 * Turns sync off on this device; what is stored here stays. With `removeCopy`
 * the shared copy is removed first, and if that fails sync stays on, so that
 * the learner can try again.
 */
export async function turnOff({ removeCopy }: { removeCopy: boolean }): Promise<SyncProblem | null> {
  const leave = () => {
    stopSync();
    useSyncStatus.setState(OFF);
  };
  if (!removeCopy) {
    // Needs no network and waits for nothing: a round that is under way notices that sync is off, and stops.
    leave();
    void oneAtATime(clearPast).catch(() => undefined);
    useSyncStatus.setState({ working: false });
    return null;
  }
  return oneAtATime(async () => {
    const state = readSync();
    if (state) await connect(await keysOf(state.code)).remove();
    leave();
    await clearPast();
    return null;
  }).catch(problemOf);
}

/** Whether there is a shared copy for a code. */
export async function lookUp(code: string): Promise<"found" | "none" | SyncProblem> {
  try {
    return (await connect(await deriveKeys(code), true).exists()) ? "found" : "none";
  } catch (error) {
    return problemOf(error);
  }
}
