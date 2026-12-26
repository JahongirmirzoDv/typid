/**
 * Finger sweep: one finger is named and the learner types every key it owns,
 * in any order. Pure: `sweepPress` returns a new sweep.
 */
import type { Finger } from "@/content/types";

export interface Sweep {
  finger: Finger;
  /** The keys to find, in keyboard order. */
  owned: readonly string[];
  /** Keys found so far, in the order they were typed. */
  found: readonly string[];
  /** Keys typed that belong to another finger, each listed once. */
  strays: readonly string[];
}

/**
 * - `found`: a key of this finger, typed for the first time.
 * - `again`: a key already found; nothing changes.
 * - `stray`: a key of another finger, typed for the first time.
 * - `strayAgain`: the same wrong key once more; nothing changes.
 */
export type SweepHit = "found" | "again" | "stray" | "strayAgain";

export function startSweep(finger: Finger, owned: readonly string[]): Sweep {
  return { finger, owned, found: [], strays: [] };
}

/** Takes one typed key. */
export function sweepPress(sweep: Sweep, key: string): { sweep: Sweep; hit: SweepHit } {
  if (sweep.owned.includes(key)) {
    if (sweep.found.includes(key)) return { sweep, hit: "again" };
    return { sweep: { ...sweep, found: [...sweep.found, key] }, hit: "found" };
  }
  if (sweep.strays.includes(key)) return { sweep, hit: "strayAgain" };
  return { sweep: { ...sweep, strays: [...sweep.strays, key] }, hit: "stray" };
}

/** The keys not found yet, in keyboard order. */
export function sweepLeft(sweep: Sweep): string[] {
  return sweep.owned.filter((key) => !sweep.found.includes(key));
}

/** True once every key of the finger has been typed. */
export function sweepComplete(sweep: Sweep): boolean {
  return sweep.found.length >= sweep.owned.length;
}
