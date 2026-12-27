"use client";

/**
 * Syncing as the rest of the site sees it: turn it on, turn it off, run a
 * round. When rounds run by themselves is in `watch.ts`; what a round does is
 * in `round.ts`.
 */
import { loadToday } from "@/features/motivation/today";
import { SYNC_MARK_KEY, clearPast, countOf, countRows, joinData, type DataChanges, type DayRow, type KvRow } from "@/store/db";
import { DEFAULT_PROGRESS, PROGRESS_KEY, sanitizeProgress, useProgress, type Progress } from "@/store/progress";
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
  if (state) return;
  // Turned off in another tab: a round of this one may wait for an answer, and hold up all others.
  underWay?.abort();
  // What this device had in common with the others is a second copy of everything. A page that
  // was closed right after sync was turned off may have left it behind.
  void clearPast().catch(() => undefined);
}

/**
 * True while someone is typing or answering against the clock. Nobody does in
 * a page that is out of view, whatever was left open there.
 */
export const isBusy = (ui: { typing: boolean; handsOn: boolean }): boolean =>
  (ui.typing || ui.handsOn) && !(typeof document !== "undefined" && document.hidden);

/** Sync was turned off, or turned on with another code, while a round was under way. */
class StoppedError extends Error {}

/** Resolves when nobody is typing. Fails once the round is `ended`: it would hold up the rounds of all tabs meanwhile. */
function quiet(ended: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (!ended.aborted && isBusy(useUi.getState())) return;
      stop();
      ended.removeEventListener("abort", check);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", check);
      if (ended.aborted) reject(new StoppedError());
      else resolve();
    };
    const stop = useUi.subscribe(check);
    ended.addEventListener("abort", check);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", check);
    check();
  });
}

const randomName = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");

function currentProgress(): Progress {
  const state = useProgress.getState() as unknown as Record<string, unknown>;
  return Object.fromEntries(Object.keys(DEFAULT_PROGRESS).map((key) => [key, state[key]])) as unknown as Progress;
}

/**
 * Takes in what another tab has saved: the browser tells this one about it a
 * moment later, and a round in that moment would go by what is out of date.
 */
function catchUp(): void {
  const saved = useProgress.persist.getOptions().storage?.getItem(PROGRESS_KEY) as { state: unknown } | null | undefined;
  // Loading it hands every part of the page new objects, so only when there is something new.
  if (saved && !same(sanitizeProgress(saved.state), currentProgress())) void useProgress.persist.rehydrate();
}

/** This browser's side of a round. */
function here(code: string, name: string, ended: AbortSignal): LocalPort {
  let device = name;
  const stillOn = () => {
    const state = readSync();
    if (state?.code !== code || state.device !== device) throw new StoppedError();
    return state;
  };
  return {
    quiet: () => quiet(ended),
    async join(theirs) {
      stillOn();
      const names = { rev: randomName(), device, line: randomName(), spare: randomName() };
      const tables = await joinData((all, memory) => {
        const { mark, past } = (memory as { mark: string; past: Past<Tables> } | undefined) ?? { mark: null, past: NEVER_MET };
        const notes = (all.kv ?? []) as KvRow[];
        const found = notes.find((row) => row.key === SYNC_MARK_KEY)?.value;
        const mine: Tables = { ...all, kv: notes.filter((row) => row.key !== SYNC_MARK_KEY) };
        const joined = joinTables(past, mine, theirs, { ...names, forgot: mark !== null && found !== mark });
        const changes = changesTo(mine, joined.merged) as DataChanges;
        const wrote = Object.keys(changes.put).length + Object.keys(changes.drop).length > 0;
        // A new one whenever rows are written: a backup that an old tab made earlier holds the one before.
        const kept = typeof found === "string" && !wrote ? found : randomName();
        const note: KvRow = { key: SYNC_MARK_KEY, value: kept, updatedAt: 0 };
        if (kept !== found) changes.put.kv = [...(changes.put.kv ?? []), note];
        const counts = countOf({ ...joined.merged, kv: [...(joined.merged.kv ?? []), note] });
        return { ...changes, past: { mark: kept, past: joined.past }, result: { ...joined, wrote, counts } };
      });

      // From there to the end nothing waits. So no run can earn anything in between, and no other
      // tab can put a backup in place of what was just read.
      const state = stillOn();
      let joined: ReturnType<typeof joinProgress>;
      bringing = true;
      try {
        catchUp();
        const mine = currentProgress();
        joined = joinProgress(state.past ?? NEVER_MET, mine, theirs, (tables.merged.days ?? []) as DayRow[], tables.stamp);
        if (!same(joined.merged, mine)) useProgress.getState().replace(joined.merged);
      } finally {
        bringing = false;
      }
      const changed = tables.changed || joined.changed;
      device = tables.stamp.name;
      // Until it is stored, what is new here stays noted, also when nobody had noted it before.
      updateSync({ past: joined.past, device, mark: fingerprint(tables.counts), ...(changed ? { dirty: true } : null), ...(theirs ? { met: true } : null) });

      if (tables.wrote) {
        useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 }));
        void loadToday(Date.now());
      }
      const next: Snapshot = { app: "typid-sync", version: 1, savedAt: Date.now(), ...tables.stamp.marks, tables: tables.sent, progress: joined.merged };
      return { next, changed };
    },
  };
}

/**
 * What is stored here, in a few letters. Changes are noted as they happen
 * (`watch.ts`), but only where that code runs: not in a tab of an older
 * version, or on a page where it did not arrive. This shows them afterwards.
 */
function fingerprint(counts: readonly number[]): string {
  const text = JSON.stringify([counts, currentProgress()]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${(h >>> 0).toString(36)}.${text.length}`;
}

/** Counts what is saved here, so that a change made during a round is not taken for sent. */
let changes = 0;
/** True for the moment in which a round puts progress in place that came from another device. */
let bringing = false;

/** Notes that something was saved here. False when it was a round that brought it: that is nothing to send. */
export function noteChange(): boolean {
  if (bringing) return false;
  changes++;
  if (readSync()?.dirty === false) updateSync({ dirty: true });
  return true;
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

/** Ends the request that is under way, when sync is turned off meanwhile. */
let underWay: AbortController | null = null;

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
  const stop = new AbortController();
  underWay = stop;
  try {
    // Before that, everything the learner earned would look lost.
    if (!useProgress.getState().hydrated) await useProgress.persist.rehydrate();
    const remote = connect(await keysOf(state.code), { fresh: !state.met, stop: stop.signal });
    const compared = state.comparedAt !== null && Date.now() - state.comparedAt < COMPARE_MS;
    const asItWas = compared && !state.dirty && state.mark === fingerprint(await countRows());
    await syncRound(here(state.code, state.device, stop.signal), remote, asItWas ? state.version : null);
    // Turned off, or on again with another code, in the meantime: this round is of no interest any more.
    if (stop.signal.aborted || readSync()?.code !== state.code) return null;
    const syncedAt = Date.now();
    // Without a version there was nothing new, and the copy was not even fetched.
    // The past is gone when a backup took the place of everything meanwhile, maybe in another tab.
    const dirty = changes !== started || readSync()?.past === null;
    updateSync({ syncedAt, met: true, ...(remote.version === null ? null : { version: remote.version, comparedAt: syncedAt }), dirty });
    useSyncStatus.setState({ syncedAt, problem: null, failures: 0 });
    return null;
  } catch (error) {
    if (error instanceof StoppedError || stop.signal.aborted) return null;
    const problem = problemOf(error);
    if (problem === "removed") {
      stopSync("removed");
      useSyncStatus.setState({ ...OFF, working: true, problem });
      await clearPast().catch(() => undefined);
      return problem;
    }
    useSyncStatus.setState((s) => ({ problem, failures: s.failures + 1 }));
    return problem;
  } finally {
    if (underWay === stop) underWay = null;
  }
}

/**
 * Runs a round now. Gives what went wrong, or `null`. Never throws. `fully`:
 * compares everything with the copy, also when no change was noted.
 */
export function syncNow({ fully = false }: { fully?: boolean } = {}): Promise<SyncProblem | null> {
  return oneAtATime(() => {
    if (fully) updateSync({ comparedAt: null });
    return round();
  });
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
    // Needs no network and waits for nothing: a round that is under way is ended.
    leave();
    underWay?.abort();
    // Now, in case the page is closed in a moment, and again after a round that was just writing it.
    await clearPast().catch(() => undefined);
    void oneAtATime(clearPast).catch(() => undefined);
    useSyncStatus.setState((s) => ({ working: s.on && s.working }));
    return null;
  }
  return oneAtATime(async () => {
    const state = readSync();
    if (state) await connect(await keysOf(state.code)).remove();
    leave();
    // The copy is gone and sync is off. What cannot be cleared here now is cleared later (`loadStatus`).
    await clearPast().catch(() => undefined);
    return null;
  }).catch(problemOf);
}

/** Whether there is a shared copy for a code. */
export async function lookUp(code: string): Promise<"found" | "none" | SyncProblem> {
  try {
    return (await connect(await deriveKeys(code), { fresh: true }).exists()) ? "found" : "none";
  } catch (error) {
    return problemOf(error);
  }
}
