/** When to sync next. Pure: the caller keeps the time and the timers. */

/** Why the last round did not end well. */
export type SyncProblem =
  /** The network or the server could not be reached. */
  | "offline"
  /** Too many requests from here in a short time. */
  | "often"
  /** The server has no room for another first copy. */
  | "full"
  /** The learner's progress is larger than a copy may be. */
  | "size"
  /** The copy was made by a newer version of the site. */
  | "newer"
  /** The copy was removed on another device, so sync was turned off here too. */
  | "removed"
  /** The copy cannot be opened with this code. */
  | "damaged"
  /** This address of the site has no sync service. */
  | "unavailable"
  /** The server is there but could not do its work. */
  | "server"
  /** The other devices kept storing copies at the same moment. */
  | "busy"
  /** The browser would not read or write its own storage. */
  | "storage";

export interface Situation {
  /** Something was saved here that the shared copy does not have. */
  dirty: boolean;
  /** Someone is typing, or answering against the clock. */
  typing: boolean;
  /** The page is not in view. */
  hidden: boolean;
  /** When the page was opened or last came into view; `null` when that does not matter. */
  cameAt: number | null;
  /** The last and the first change since the last round; `null` when they were made in an earlier visit. */
  changedAt: number | null;
  firstChangeAt: number | null;
  syncedAt: number | null;
  /** When a round was last started. */
  triedAt: number | null;
  /** Rounds in a row that did not end well. */
  failures: number;
  problem: SyncProblem | null;
}

const MINUTE = 60_000;
const SETTLE = 20_000;
const LONGEST = 2 * MINUTE;
const LOOK = 10 * MINUTE;
const LOOK_ON_COMING = MINUTE;
const BACK_OFF = [1, 5, 15, 60].map((m) => m * MINUTE);
/** Asking again soon does not help with these. */
const PATIENT: ReadonlySet<SyncProblem> = new Set(["full", "size", "newer", "damaged", "unavailable"]);

/** How long to wait before the next round, in ms. `null`: not now; ask again when something changes. */
export function waitForNext(s: Situation, now: number): number | null {
  // Locking a copy takes a moment, and a moment is noticeable while typing.
  if (s.typing) return null;
  const left = (since: number | null, wait: number) => (since === null ? 0 : Math.max(0, since + wait - now));

  if (s.problem !== null && s.failures > 0) {
    if (s.problem === "often") return left(s.triedAt, 10 * MINUTE);
    return left(s.triedAt, PATIENT.has(s.problem) ? 60 * MINUTE : BACK_OFF[Math.min(s.failures, BACK_OFF.length) - 1]);
  }
  if (s.dirty) return s.hidden ? 0 : Math.min(left(s.changedAt, SETTLE), left(s.firstChangeAt, LONGEST));
  if (s.hidden) return null;
  // Someone who comes from another device wants to see what they did there.
  const justCame = s.cameAt !== null && s.cameAt > (s.syncedAt ?? 0);
  return left(s.syncedAt, justCame ? LOOK_ON_COMING : LOOK);
}
