import Dexie, { type Table } from "dexie";
import { type KeyStat, updateKeyStat } from "@/engine/adaptive";
import { keySamples, missedWords, pairSamples } from "@/engine/keystats";
import { type KeyKnowledge, newKnowledge, recordPress } from "@/engine/mastery";
import type { SessionRecord, Stats } from "@/engine/types";

/**
 * Everything the site remembers beyond settings and course progress lives
 * here, in the browser's IndexedDB. Every row carries `updatedAt` so a future
 * cloud sync can merge two devices by "newest wins".
 */

export const DATA_VERSION = 1;

export type RunKind = "test" | "lesson" | "practice" | "recall" | "game";

export interface ResultRow {
  id: string;
  /** Epoch ms when the run ended. */
  at: number;
  kind: RunKind;
  /** What was run: "time-30", "words-25", a lesson id, a practice-mode id, a game id. */
  mode: string;
  wpm: number;
  raw: number;
  accuracy: number;
  consistency: number | null;
  durationMs: number;
  /** correct, incorrect, extra, missed */
  chars: [number, number, number, number];
  /** Per-second series for the result chart. Left out for short drills. */
  seconds?: { burst: number[]; wpm: number[]; errors: number[] };
  /** Free-form details: word tier, punctuation, quote id, layout… */
  info?: Record<string, string | number | boolean>;
  failed?: boolean;
  updatedAt: number;
}

export interface KeyStatRow extends KeyStat {
  layout: string;
  key: string;
  updatedAt: number;
}

export interface PairStatRow extends KeyStat {
  layout: string;
  pair: string;
  updatedAt: number;
}

export interface KnowledgeRow extends KeyKnowledge {
  layout: string;
  updatedAt: number;
}

export interface MissedWordRow {
  word: string;
  count: number;
  lastAt: number;
}

export interface DayRow {
  /** "YYYY-MM-DD" in the learner's local time. */
  day: string;
  activeMs: number;
  runs: number;
  /** Characters typed. */
  chars: number;
  xp: number;
}

export interface TextRow {
  id: string;
  title: string;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface BookmarkRow {
  bookId: string;
  page: number;
  updatedAt: number;
}

export interface ScoreRow {
  id: string;
  game: string;
  score: number;
  at: number;
  info?: Record<string, string | number>;
}

export interface KvRow {
  key: string;
  value: unknown;
  updatedAt: number;
}

class TypidDB extends Dexie {
  results!: Table<ResultRow, string>;
  keyStats!: Table<KeyStatRow, [string, string]>;
  pairStats!: Table<PairStatRow, [string, string]>;
  knowledge!: Table<KnowledgeRow, [string, string]>;
  missedWords!: Table<MissedWordRow, string>;
  days!: Table<DayRow, string>;
  texts!: Table<TextRow, string>;
  bookmarks!: Table<BookmarkRow, string>;
  scores!: Table<ScoreRow, string>;
  kv!: Table<KvRow, string>;

  constructor() {
    super("typid");
    this.version(1).stores({
      results: "id, at, kind, mode",
      keyStats: "[layout+key], layout",
      pairStats: "[layout+pair], layout",
      knowledge: "[layout+key], layout",
      missedWords: "word, count",
      days: "day",
      texts: "id, updatedAt",
      bookmarks: "bookId",
      scores: "id, game",
      kv: "key",
    });
  }
}

let instance: TypidDB | null = null;

/** The database, opened on first use. Call only in the browser (effects, event handlers). */
export function db(): TypidDB {
  instance ??= new TypidDB();
  return instance;
}

const TABLES = [
  "results",
  "keyStats",
  "pairStats",
  "knowledge",
  "missedWords",
  "days",
  "texts",
  "bookmarks",
  "scores",
  "kv",
] as const;
type TableName = (typeof TABLES)[number];

/** "YYYY-MM-DD" for an instant, in the device's local time. */
export function localDay(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * A random id in UUID form. Browsers offer `crypto.randomUUID` only on https
 * and localhost; a page opened over plain http (a phone on the home network)
 * still has `crypto.getRandomValues`, so the id is built from that.
 */
function uid(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = c.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 1
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isQuotaError(e: unknown): boolean {
  const name = (e as { name?: string; inner?: { name?: string } } | null)?.name;
  const inner = (e as { inner?: { name?: string } } | null)?.inner?.name;
  return name === "QuotaExceededError" || inner === "QuotaExceededError";
}

/**
 * Runs a write; if the browser's storage is full, frees space by dropping the
 * per-second chart data of all but the newest 200 results, then tries once more.
 */
async function writing<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!isQuotaError(e)) throw e;
    const d = db();
    const old = await d.results.orderBy("at").reverse().offset(200).toArray();
    await d.results.bulkPut(old.map(({ seconds: _drop, ...rest }) => rest));
    return fn();
  }
}

// ---------------------------------------------------------------- results

export interface SaveRunInput {
  kind: RunKind;
  mode: string;
  stats: Stats;
  /** Epoch ms when the run ended. */
  at: number;
  /** Local calendar day of the run; worked out from `at` when omitted. */
  day?: string;
  info?: ResultRow["info"];
  failed?: boolean;
  /** Experience points earned, added to the day's total. */
  xp?: number;
  /** Keep the per-second series for the result chart. Default: only for tests. */
  keepSeconds?: boolean;
}

/** Saves one finished run and adds it to that day's activity. */
export async function saveRun(input: SaveRunInput): Promise<ResultRow> {
  const { stats } = input;
  const row: ResultRow = {
    id: uid(),
    at: input.at,
    kind: input.kind,
    mode: input.mode,
    wpm: stats.wpm,
    raw: stats.raw,
    accuracy: stats.accuracy,
    consistency: stats.consistency,
    durationMs: stats.durationMs,
    chars: [stats.chars.correct, stats.chars.incorrect, stats.chars.extra, stats.chars.missed],
    info: input.info,
    failed: input.failed || undefined,
    updatedAt: input.at,
  };
  if (input.keepSeconds ?? input.kind === "test") {
    row.seconds = {
      burst: stats.perSecond.map((s) => s.burst),
      wpm: stats.perSecond.map((s) => s.wpm),
      errors: stats.perSecond.map((s) => s.errors),
    };
  }
  const typed = stats.chars.correct + stats.chars.incorrect + stats.chars.extra;
  const day = input.day ?? localDay(input.at);
  const d = db();
  await writing(() =>
    d.transaction("rw", d.results, d.days, async () => {
      await d.results.put(row);
      const cur = (await d.days.get(day)) ?? { day, activeMs: 0, runs: 0, chars: 0, xp: 0 };
      await d.days.put({
        day,
        activeMs: cur.activeMs + stats.durationMs,
        runs: cur.runs + 1,
        chars: cur.chars + typed,
        xp: cur.xp + (input.xp ?? 0),
      });
    }),
  );
  return row;
}

/** Results, newest first, optionally narrowed to a kind or a mode. */
export async function recentResults(q: { kind?: RunKind; mode?: string; limit?: number } = {}): Promise<ResultRow[]> {
  let rows = await db().results.orderBy("at").reverse().toArray();
  if (q.kind) rows = rows.filter((r) => r.kind === q.kind);
  if (q.mode) rows = rows.filter((r) => r.mode === q.mode);
  return q.limit ? rows.slice(0, q.limit) : rows;
}

/** The fastest completed result for a mode, or undefined if it was never run. */
export async function bestResult(mode: string): Promise<ResultRow | undefined> {
  const rows = (await db().results.where("mode").equals(mode).toArray()).filter((r) => !r.failed);
  return rows.reduce<ResultRow | undefined>((best, r) => (!best || r.wpm > best.wpm ? r : best), undefined);
}

export async function deleteResult(id: string): Promise<void> {
  await db().results.delete(id);
}

/** Activity per day, oldest first. */
export async function getDays(): Promise<DayRow[]> {
  return db().days.orderBy("day").toArray();
}

/** Adds experience points to a day without recording a run. */
export async function addDayXp(day: string, xp: number): Promise<void> {
  const d = db();
  await d.transaction("rw", d.days, async () => {
    const cur = (await d.days.get(day)) ?? { day, activeMs: 0, runs: 0, chars: 0, xp: 0 };
    await d.days.put({ ...cur, xp: cur.xp + xp });
  });
}

// ---------------------------------------------------- per-key learning stats

export interface LearnOptions {
  /**
   * Count the words that were submitted wrong as missed words. Default true.
   * Pass false when the run's text was not real words (letter groups, numbers,
   * sums, code, web addresses): "My missed words" is for words.
   */
  missedWords?: boolean;
}

/**
 * Feeds one run into the per-key and per-pair statistics for a layout, and
 * counts the words that were submitted wrong. Call after every typed run.
 */
export async function learnFromRun(
  record: SessionRecord,
  stats: Stats,
  layout: string,
  at: number,
  options: LearnOptions = {},
): Promise<void> {
  const keys = keySamples(record.log);
  const pairs = pairSamples(record.log);
  const missed = options.missedWords === false ? [] : missedWords(stats);
  if (keys.length === 0 && missed.length === 0) return;
  const d = db();
  await writing(() =>
    d.transaction("rw", d.keyStats, d.pairStats, d.missedWords, async () => {
      const keyRows = new Map<string, KeyStatRow>();
      for (const row of await d.keyStats.where("layout").equals(layout).toArray()) keyRows.set(row.key, row);
      for (const s of keys) {
        const next = updateKeyStat(keyRows.get(s.key), { ms: s.ms, correct: s.correct }, at);
        keyRows.set(s.key, { ...next, layout, key: s.key, updatedAt: at });
      }
      await d.keyStats.bulkPut([...keyRows.values()]);

      const pairRows = new Map<string, PairStatRow>();
      for (const row of await d.pairStats.where("layout").equals(layout).toArray()) pairRows.set(row.pair, row);
      for (const s of pairs) {
        const next = updateKeyStat(pairRows.get(s.pair), { ms: s.ms, correct: true }, at);
        pairRows.set(s.pair, { ...next, layout, pair: s.pair, updatedAt: at });
      }
      await d.pairStats.bulkPut([...pairRows.values()]);

      for (const word of missed) {
        const cur = await d.missedWords.get(word);
        await d.missedWords.put({ word, count: (cur?.count ?? 0) + 1, lastAt: at });
      }
    }),
  );
}

/**
 * Counts a run's keystrokes towards the Fluency light of keys the learner has
 * already been taught. Tests and practice have no on-screen hints, so every
 * press there is an unhinted one. Keys with no knowledge yet are left alone:
 * a key is introduced by a lesson or a recall round, never by a test.
 */
export async function learnFluencyFromRun(record: SessionRecord, layout: string, at: number): Promise<void> {
  const samples = keySamples(record.log).filter((s) => s.key.trim() !== "");
  if (samples.length === 0) return;
  const day = localDay(at);
  const d = db();
  await writing(() =>
    d.transaction("rw", d.knowledge, async () => {
      const rows = new Map<string, KnowledgeRow>();
      for (const row of await d.knowledge.where("layout").equals(layout).toArray()) rows.set(row.key, row);
      const changed = new Map<string, KnowledgeRow>();
      for (const s of samples) {
        const row = changed.get(s.key) ?? rows.get(s.key);
        if (!row) continue;
        const { layout: _l, updatedAt: _u, ...k } = row;
        changed.set(s.key, { ...recordPress(k, { correct: s.correct, hinted: false }, day), layout, updatedAt: at });
      }
      if (changed.size > 0) await d.knowledge.bulkPut([...changed.values()]);
    }),
  );
}

function toStat(row: KeyStat): KeyStat {
  return { n: row.n, emaMs: row.emaMs, emaErr: row.emaErr, lastSeen: row.lastSeen };
}

/** Per-key statistics for a layout, keyed by character. */
export async function getKeyStats(layout: string): Promise<Record<string, KeyStat>> {
  const out: Record<string, KeyStat> = {};
  for (const row of await db().keyStats.where("layout").equals(layout).toArray()) out[row.key] = toStat(row);
  return out;
}

/** Per-pair statistics for a layout, keyed by the two letters. */
export async function getPairStats(layout: string): Promise<Record<string, KeyStat>> {
  const out: Record<string, KeyStat> = {};
  for (const row of await db().pairStats.where("layout").equals(layout).toArray()) out[row.pair] = toStat(row);
  return out;
}

/** Words submitted wrong, most often first. */
export async function getMissedWords(limit?: number): Promise<MissedWordRow[]> {
  const rows = await db().missedWords.orderBy("count").reverse().toArray();
  return limit ? rows.slice(0, limit) : rows;
}

/** Lowers a missed word's count after it was practised correctly; removes it at zero. */
export async function forgiveMissedWord(word: string): Promise<void> {
  const d = db();
  const cur = await d.missedWords.get(word);
  if (!cur) return;
  if (cur.count <= 1) await d.missedWords.delete(word);
  else await d.missedWords.put({ ...cur, count: cur.count - 1 });
}

// ------------------------------------------------------------ key knowledge

/** What the learner knows about each key of a layout (the mastery map). */
export async function getKnowledge(layout: string): Promise<KeyKnowledge[]> {
  const rows = await db().knowledge.where("layout").equals(layout).toArray();
  return rows.map(({ layout: _l, updatedAt: _u, ...k }) => k);
}

/**
 * Applies `change` to one key's knowledge, creating it first if the key is new,
 * and saves the result. Returns the saved knowledge.
 */
export async function updateKnowledge(
  layout: string,
  key: string,
  at: number,
  change: (k: KeyKnowledge) => KeyKnowledge,
): Promise<KeyKnowledge> {
  const d = db();
  return writing(() =>
    d.transaction("rw", d.knowledge, async () => {
      const row = await d.knowledge.get([layout, key]);
      const current: KeyKnowledge = row
        ? (({ layout: _l, updatedAt: _u, ...k }) => k)(row)
        : newKnowledge(key, at);
      const next = change(current);
      await d.knowledge.put({ ...next, layout, updatedAt: at });
      return next;
    }),
  );
}

// ------------------------------------------------------ texts, books, games

export async function listTexts(): Promise<TextRow[]> {
  return db().texts.orderBy("updatedAt").reverse().toArray();
}

export async function saveText(input: { id?: string; title: string; text: string }, at: number): Promise<TextRow> {
  const d = db();
  const existing = input.id ? await d.texts.get(input.id) : undefined;
  const row: TextRow = {
    id: existing?.id ?? uid(),
    title: input.title,
    text: input.text,
    createdAt: existing?.createdAt ?? at,
    updatedAt: at,
  };
  await writing(() => d.texts.put(row));
  return row;
}

export async function deleteText(id: string): Promise<void> {
  await db().texts.delete(id);
}

export async function getBookmark(bookId: string): Promise<number> {
  return (await db().bookmarks.get(bookId))?.page ?? 0;
}

export async function setBookmark(bookId: string, page: number, at: number): Promise<void> {
  await db().bookmarks.put({ bookId, page, updatedAt: at });
}

export async function saveScore(game: string, score: number, at: number, info?: ScoreRow["info"]): Promise<ScoreRow> {
  const row: ScoreRow = { id: uid(), game, score, at, info };
  await writing(() => db().scores.put(row));
  return row;
}

/** A game's best scores, highest first. */
export async function topScores(game: string, limit: number): Promise<ScoreRow[]> {
  const rows = await db().scores.where("game").equals(game).toArray();
  return rows.sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function getValue<T>(key: string): Promise<T | undefined> {
  return (await db().kv.get(key))?.value as T | undefined;
}

export async function setValue(key: string, value: unknown, at: number): Promise<void> {
  await writing(() => db().kv.put({ key, value, updatedAt: at }));
}

// ------------------------------------------------------------------- backup

export interface DataBackup {
  version: number;
  tables: Partial<Record<TableName, unknown[]>>;
}

/** Every row of every table, as plain JSON. */
export async function exportData(): Promise<DataBackup> {
  const d = db();
  const tables: DataBackup["tables"] = {};
  for (const name of TABLES) tables[name] = await d.table(name).toArray();
  return { version: DATA_VERSION, tables };
}

/**
 * Replaces the stored data with a backup. Tables the backup does not mention,
 * or that are not arrays, are left empty rather than trusted. Returns how many
 * rows were restored per table.
 */
export async function importData(backup: DataBackup): Promise<Record<string, number>> {
  const d = db();
  const counts: Record<string, number> = {};
  const source = (backup && typeof backup === "object" && backup.tables) || {};
  await d.transaction("rw", TABLES.map((n) => d.table(n)), async () => {
    for (const name of TABLES) {
      const rows = (source as Record<string, unknown>)[name];
      await d.table(name).clear();
      if (!Array.isArray(rows)) {
        counts[name] = 0;
        continue;
      }
      const usable = rows.filter((r) => r && typeof r === "object");
      await d.table(name).bulkPut(usable);
      counts[name] = usable.length;
    }
  });
  return counts;
}

/** Deletes all stored data. */
export async function wipeData(): Promise<void> {
  const d = db();
  await d.transaction("rw", TABLES.map((n) => d.table(n)), async () => {
    for (const name of TABLES) await d.table(name).clear();
  });
}

/** Asks the browser not to evict our data. Safe to call more than once. */
export async function requestPersistence(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
