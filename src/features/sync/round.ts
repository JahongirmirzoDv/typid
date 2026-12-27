/**
 * One round of syncing: fetch the copy the devices share, put it together with
 * what is on this one, and store the result. Pure logic: where things are kept
 * and how they travel is behind `LocalPort` and `RemotePort`.
 *
 * HOW NOTHING IS LOST OR COUNTED TWICE
 *
 * Every device remembers what it last had in common with the copy (its past),
 * and `merge.ts` carries over only what changed since. Three things could make
 * that memory wrong, and each has its answer here:
 *
 * 1. Two devices store at the same time. The server takes a copy only from a
 *    device that names the version it started from. The other one is told so,
 *    fetches again and puts the two together.
 * 2. The server stored a copy, but its answer never came back. The device
 *    keeps what it sent (`sent`), and every copy says which was the last one
 *    it holds from each device (`seen`). So the next round can tell whether
 *    the lost one arrived, even after other devices have built on it.
 * 3. The copy was removed and another device started a new one. A new copy is
 *    a new line; a past from another line does not count.
 *
 * And three things that go wrong with memories themselves:
 *
 * 4. A crash can take back what the browser had not written to the disk yet,
 *    and a copied browser profile gives two computers one memory and one name.
 *    Either way the copy holds something of this device's making that it does
 *    not remember (`known`). Then its past is not trusted, and a computer that
 *    finds another under its name takes a new one.
 * 5. The server can go back to an older copy after an accident. Copies count
 *    up (`turn`); one that is older than what this device has seen is met as
 *    if for the first time, so nothing it lacks is taken for deleted.
 * 6. Rows that are damaged are left out of a copy, and then nothing is deleted
 *    for being missing from it.
 */
import type { DayRow } from "@/store/db";
import { sanitizeProgress, type Progress } from "@/store/progress";
import { soundTables } from "@/store/rows";
import { mergeProgress, mergeTables, same, sameTables, asSent, type Tables } from "./merge";

/** What a copy says about itself. */
interface Marks {
  /** This copy's own name. */
  rev: string;
  /** Which line of copies it belongs to. */
  line: string;
  /** How many copies came before it in its line. */
  turn: number;
  /** For each device, the last copy of its making that this one contains. */
  seen: Record<string, string>;
}

/** The copy the devices share. */
export interface Snapshot extends Marks {
  app: "typid-sync";
  version: 1;
  savedAt: number;
  progress: Progress;
  tables: Tables;
  /** False when damaged rows were left out while reading it. Not part of what is stored. */
  sound?: boolean;
}

/** What a device remembers of its last round, for its tables and for its progress. */
export interface Past<T> {
  line: string | null;
  /** The `turn` of the latest copy it has seen. */
  turn: number;
  /** The last copy of this device's own making that `base` contained; `null` when there was none. */
  known: string | null;
  /** The copy it last put together with its own. */
  base: T | null;
  /** The copy it made after that and tried to store. */
  sent: { rev: string; value: T } | null;
}

/** The past of a device that has not synced yet. */
export const NEVER_MET: Past<never> = { line: null, turn: 0, known: null, base: null, sent: null };

const seenFrom = (theirs: Snapshot | null, device: string): string | null => (theirs && Object.hasOwn(theirs.seen, device) ? theirs.seen[device] : null);

/** True when `theirs` holds something of this device's making that it does not remember: see 4 above. */
function isStranger(past: Past<unknown>, theirs: Snapshot, device: string): boolean {
  const seen = seenFrom(theirs, device);
  return past.line === theirs.line && seen !== past.known && seen !== (past.sent?.rev ?? null);
}

/** What this device and `theirs` last had in common; `null` when there is nothing, or nothing that can be trusted. */
function common<T>(past: Past<T>, theirs: Snapshot, device: string): T | null {
  if (past.line !== theirs.line || theirs.turn < past.turn || theirs.sound === false || isStranger(past, theirs, device)) return null;
  if (past.sent && seenFrom(theirs, device) === past.sent.rev) return past.sent.value;
  return past.base;
}

/** The names a round gives to the copy it makes. */
export interface Stamp {
  /** The name this device had when the round began. */
  device: string;
  /** Its name from now on: another one when a second computer goes by the first. */
  name: string;
  marks: Marks;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The first half: the browser database. Run it, and store `merged` and `past`, in one transaction. */
export function joinTables(
  past: Past<Tables>,
  mine: Tables,
  theirs: Snapshot | null,
  names: { rev: string; device: string; line: string; spare: string },
): { merged: Tables; sent: Tables; past: Past<Tables>; stamp: Stamp; changed: boolean } {
  const { rev, device } = names;
  const name = theirs && isStranger(past, theirs, device) ? names.spare : device;
  const marks: Marks = {
    rev,
    line: theirs?.line ?? names.line,
    // Above what this device has seen as well, so that a copy that went back in time is overtaken.
    turn: Math.max(theirs?.turn ?? 0, past.line === theirs?.line ? past.turn : 0) + 1,
    seen: { ...theirs?.seen, [name]: rev },
  };
  const merged = theirs ? mergeTables(common(past, theirs, device), mine, theirs.tables) : mine;
  const sent = asSent(merged);
  return {
    merged,
    sent,
    past: { line: marks.line, turn: marks.turn - 1, known: seenFrom(theirs, name), base: theirs?.tables ?? null, sent: { rev, value: sent } },
    stamp: { device, name, marks },
    changed: !theirs || !sameTables(sent, theirs.tables),
  };
}

/** The second half: the learner's progress. `days` are the days as the first half merged them. */
export function joinProgress(
  past: Past<Progress>,
  mine: Progress,
  theirs: Snapshot | null,
  days: readonly DayRow[],
  { device, name, marks }: Stamp,
): { merged: Progress; past: Past<Progress>; changed: boolean } {
  const shared = theirs && common(past, theirs, device);
  // The first visit is noted once and never taken back. Without it, this is not a learner
  // who has less than before but a browser that lost its storage.
  const lost = shared !== null && shared.firstSeenAt !== null && mine.firstSeenAt === null;
  const merged = theirs ? mergeProgress(lost ? null : shared, mine, theirs.progress, days, past.line !== theirs.line) : mine;
  return {
    merged,
    past: { line: marks.line, turn: marks.turn - 1, known: seenFrom(theirs, name), base: theirs?.progress ?? null, sent: { rev: marks.rev, value: merged } },
    changed: !theirs || !same(merged, theirs.progress),
  };
}

export interface LocalPort {
  /** Puts `theirs` together with what is stored here, stores that, and gives the copy to send. */
  join(theirs: Snapshot | null): Promise<{ next: Snapshot; changed: boolean }>;
  /** Resolves when nobody is typing. Putting together and locking take long enough to hold up a key. */
  quiet(): Promise<void>;
}

export interface RemotePort {
  /** The shared copy and its version, or `null` when there is none. */
  fetch(): Promise<{ version: string; snapshot: Snapshot } | null>;
  /** Stores a copy made from `version` (`null`: from nothing). "conflict" when that is no longer the latest. */
  store(next: Snapshot, version: string | null): Promise<"stored" | "conflict">;
}

const TRIES = 5;

/** Runs one round. Throws when the network, the server or the browser's storage fails; nothing is lost then. */
export async function syncRound(local: LocalPort, remote: RemotePort): Promise<"stored" | "same"> {
  for (let i = 0; i < TRIES; i++) {
    const found = await remote.fetch();
    await local.quiet();
    const { next, changed } = await local.join(found?.snapshot ?? null);
    if (!changed) return "same";
    await local.quiet();
    if ((await remote.store(next, found?.version ?? null)) === "stored") return "stored";
  }
  throw new Error("Your other devices are busy. This is tried again soon.");
}

/** Checks an opened copy. It was locked with the learner's own code, but maybe by another version of the site. */
export function readSnapshot(value: unknown): Snapshot {
  if (!isRecord(value) || value.app !== "typid-sync" || typeof value.version !== "number") throw new Error("This is not a copy of Typid progress.");
  if (value.version > 1) throw new NewerCopyError();
  const { rev, line, turn, seen, tables } = value;
  if (typeof rev !== "string" || typeof line !== "string" || !Number.isSafeInteger(turn) || !isRecord(seen) || !isRecord(tables)) throw new Error("This is not a copy of Typid progress.");
  return {
    app: "typid-sync",
    version: 1,
    savedAt: typeof value.savedAt === "number" ? value.savedAt : 0,
    rev,
    line,
    turn: turn as number,
    seen: Object.fromEntries(Object.entries(seen).filter((e): e is [string, string] => typeof e[1] === "string")),
    progress: sanitizeProgress(value.progress),
    ...(soundTables(tables) as { tables: Tables; sound: boolean }),
  };
}

/** The copy was made by a later version of the site than this page is. */
export class NewerCopyError extends Error {
  constructor() {
    super("Your progress was saved by a newer version of Typid. Reload the page.");
    this.name = "NewerCopyError";
  }
}
