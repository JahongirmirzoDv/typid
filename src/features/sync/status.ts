"use client";

/**
 * How syncing stands, for pages that show it or that read stored data again
 * when something arrived. Apart from `engine.ts`, so that such a page does not
 * load the code for syncing for learners who never turn it on.
 */
import { create } from "zustand";
import type { SyncProblem } from "./plan";

export interface SyncStatus {
  on: boolean;
  /** A round is running. */
  working: boolean;
  syncedAt: number | null;
  /** Why the last round did not end well; `null` when it did. */
  problem: SyncProblem | null;
  triedAt: number | null;
  failures: number;
  /** Goes up each time a round changed something stored here: a page that shows stored data reads it again. */
  arrived: number;
}

/** Everything as it is while sync is off. */
export const OFF: Omit<SyncStatus, "arrived"> = { on: false, working: false, syncedAt: null, problem: null, triedAt: null, failures: 0 };

/** What the settings page shows. In memory only. */
export const useSyncStatus = create<SyncStatus>(() => ({ ...OFF, arrived: 0 }));
