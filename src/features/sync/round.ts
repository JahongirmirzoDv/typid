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
 *    up (`turn`), and each is named after its turn. A device remembers which
 *    was the last one from each of the others. When the copy holds an older
 *    one from any of them, the first device that finds out starts a new line,
 *    and all of them meet as if for the first time: nothing the old copy lacks
 *    is taken for deleted, or added once more. It never goes on with the line
 *    it left (`left`), even if the new one could not be stored at once.
 * 6. Rows that are damaged are left out of a copy, when it is made and when it
 *    is read, and then nothing is deleted for being missing from it.
 * 7. Two devices that meet for the first time may hold the same history, moved
 *    by hand with a backup file. What they have in common is only known once
 *    this device's own copy has arrived. Until then there is no `base`.
 * 8. An old tab of the site can replace what is stored here without knowing of
 *    any of this. `engine.ts` notices (`forgot`), and the past is not used.
 * 9. What was done here can reach the copy without this device: with a backup
 *    that was restored on another one, or from a device that had it from a copy
 *    the server lost. Every result has a random name. When the copy has one that
 *    is new here too, it holds the points for it as well, and the past does not
 *    know that. So it is not used (`cameAnotherWay`).
 */
import type { DayRow } from "@/store/db";
import { sanitizeProgress, type Progress } from "@/store/progress";
import { soundTables } from "@/store/rows";
import { mergeProgress, mergeTables, same, sameTables, asSent, type Tables } from "./merge";

/** What a copy says about itself. */
interface Marks {
  /** This copy's own name: its `turn`, and something random. */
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
  /** The line it left because the server had gone back. Noted with the tables only: the progress follows them. */
  left?: string | null;
  /** What the latest copy it met held from each device. */
  seen: Record<string, string>;
  /** The last copy of this device's own making that `base` contained; `null` when there was none. */
  known: string | null;
  /** The copy it last put together with its own. */
  base: T | null;
  /** The copy it made after that and tried to store. */
  sent: { rev: string; value: T } | null;
}

/** The past of a device that has not synced yet. */
export const NEVER_MET: Past<never> = { line: null, seen: {}, known: null, base: null, sent: null };

const seenFrom = (theirs: Snapshot | null, device: string): string | null => (theirs && Object.hasOwn(theirs.seen, device) ? theirs.seen[device] : null);

/** The `turn` in the name of a copy. 0 when there is none. */
const turnOf = (rev: string | null): number => (rev === null ? 0 : Number.parseInt(rev, 10) || 0);

/** True when `theirs` holds less than this device has seen of the same line: see 5 above. */
const isOlder = (past: Past<unknown>, theirs: Snapshot): boolean =>
  past.line === theirs.line &&
  Object.entries(past.seen).some(([device, rev]) => {
    const now = seenFrom(theirs, device);
    // A line has one copy for each turn. Another one with the same turn was made after the server went back.
    return turnOf(now) < turnOf(rev) || (turnOf(now) === turnOf(rev) && now !== rev);
  });

/** True when `theirs` holds something of this device's making that it does not remember: see 4 above. */
function isStranger(past: Past<unknown>, theirs: Snapshot, device: string): boolean {
  const seen = seenFrom(theirs, device);
  return past.line === theirs.line && seen !== past.known && seen !== (past.sent?.rev ?? null);
}

/** What this device and `theirs` last had in common; `null` when there is nothing, or nothing that can be trusted. */
function common<T>(past: Past<T>, theirs: Snapshot, device: string): T | null {
  if (past.line !== theirs.line || theirs.sound === false || isOlder(past, theirs) || isStranger(past, theirs, device)) return null;
  if (past.sent && seenFrom(theirs, device) === past.sent.rev) return past.sent.value;
  return past.base;
}

/** True when `theirs` has a result or a score of this device that is not in what the two had in common: see 9 above. */
function cameAnotherWay(shared: Tables, own: Tables, theirs: Tables): boolean {
  const ids = (tables: Tables, name: "results" | "scores") => ((tables[name] ?? []) as { id: string }[]).map((row) => row.id);
  return (["results", "scores"] as const).some((name) => {
    const [before, there] = [new Set(ids(shared, name)), new Set(ids(theirs, name))];
    return ids(own, name).some((id) => there.has(id) && !before.has(id));
  });
}

/** The names a round gives to the copy it makes. */
export interface Stamp {
  /** The name this device had when the round began. */
  device: string;
  /** Its name from now on: another one when a second computer goes by the first. */
  name: string;
  marks: Marks;
  /** The last copy of this device's making that `theirs` contained. */
  known: string | null;
  /** Nothing this device remembers can be used in this round. */
  stranger: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * The first half: the browser database. Run it, and store `merged` and `past`,
 * in one transaction. The names are random, but for `device`.
 */
export function joinTables(
  past: Past<Tables>,
  mine: Tables,
  theirs: Snapshot | null,
  names: { rev: string; device: string; line: string; spare: string; forgot?: boolean },
): { merged: Tables; sent: Tables; past: Past<Tables>; stamp: Stamp; changed: boolean } {
  const { device } = names;
  const name = theirs && isStranger(past, theirs, device) ? names.spare : device;
  const wentBack = theirs !== null && (theirs.line === past.left || isOlder(past, theirs));
  const goesOn = theirs !== null && !wentBack;
  const turn = goesOn ? theirs.turn + 1 : 1;
  const rev = `${turn}~${names.rev}`;
  const marks: Marks = { rev, line: goesOn ? theirs.line : names.line, turn, seen: { ...(goesOn ? theirs.seen : null), [name]: rev } };

  // Every row is checked when a copy is read. One that would not pass is better left out here.
  const own = soundTables(mine).tables as Tables;
  const met = theirs && !wentBack && !names.forgot ? common(past, theirs, device) : null;
  const shared = theirs && met && !cameAnotherWay(met, own, theirs.tables) ? met : null;
  const stranger = wentBack || names.forgot === true || shared !== met;
  const merged = theirs ? mergeTables(shared, own, theirs.tables) : own;
  const sent = asSent(merged);
  const alike = theirs !== null && sameTables(sent, theirs.tables);
  const known = goesOn ? seenFrom(theirs, name) : null;
  return {
    merged,
    sent,
    past: {
      line: marks.line,
      left: wentBack ? theirs.line : (past.left ?? null),
      seen: goesOn ? theirs.seen : {},
      known,
      base: goesOn && (shared !== null || alike) ? theirs.tables : null,
      sent: { rev, value: sent },
    },
    stamp: { device, name, marks, known, stranger },
    // A new line has to be stored, or the next round would meet the old one again.
    changed: !alike || wentBack,
  };
}

/** The second half: the learner's progress. `days` are the days as the first half merged them. */
export function joinProgress(
  past: Past<Progress>,
  mine: Progress,
  theirs: Snapshot | null,
  days: readonly DayRow[],
  { device, marks, known, stranger }: Stamp,
): { merged: Progress; past: Past<Progress>; changed: boolean } {
  const remembered = theirs && !stranger ? common(past, theirs, device) : null;
  // The first visit is noted once and never taken back. Without it, this is not a learner
  // who has less than before but a browser that lost its storage.
  const lost = remembered !== null && remembered.firstSeenAt !== null && mine.firstSeenAt === null;
  const shared = lost ? null : remembered;
  // Until something of this device has arrived there, the two are still meeting for the first time.
  const first = shared === null && (past.line !== theirs?.line || (past.known === null && past.base === null));
  const merged = theirs ? mergeProgress(shared, mine, theirs.progress, days, first) : mine;
  const alike = theirs !== null && same(merged, theirs.progress);
  const goesOn = theirs !== null && theirs.line === marks.line;
  return {
    merged,
    past: {
      line: marks.line,
      seen: goesOn ? theirs.seen : {},
      known,
      base: goesOn && (shared !== null || alike) ? theirs.progress : null,
      sent: { rev: marks.rev, value: merged },
    },
    changed: !alike,
  };
}

export interface LocalPort {
  /** Puts `theirs` together with what is stored here, stores that, and gives the copy to send. */
  join(theirs: Snapshot | null): Promise<{ next: Snapshot; changed: boolean }>;
  /** Resolves when nobody is typing. Putting together and locking take long enough to hold up a key. */
  quiet(): Promise<void>;
}

export interface RemotePort {
  /** The shared copy and its version; `null` when there is none, and "still" when its version is `known`. */
  fetch(known: string | null): Promise<{ version: string; snapshot: Snapshot } | "still" | null>;
  /** Stores a copy made from `version` (`null`: from nothing). "conflict" when that is no longer the latest. */
  store(next: Snapshot, version: string | null): Promise<"stored" | "conflict">;
}

const TRIES = 5;

/**
 * Runs one round. `known` is the version of the copy this device has, given
 * only when nothing changed here since: then there is nothing to do if the
 * copy is still that one. Throws when the network, the server or the browser's
 * storage fails; nothing is lost then.
 */
export async function syncRound(local: LocalPort, remote: RemotePort, known: string | null = null): Promise<"stored" | "same"> {
  for (let i = 0; i < TRIES; i++) {
    const found = await remote.fetch(i === 0 ? known : null);
    if (found === "still") return "same";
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
