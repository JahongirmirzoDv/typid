/**
 * Puts the progress of two devices together. Pure: no storage and no clock.
 *
 * Every merge has three sides. `base` is what the two devices last had in
 * common, `mine` is this device now, `theirs` is the copy the other devices
 * wrote. What changed on one side since `base` is carried over to the other:
 *
 * - Things with an id (results, scores) are kept if either side added them and
 *   dropped if either side deleted them.
 * - Things that are counted (points, typing time, presses) get what both sides
 *   counted since `base`: theirs + (mine - base). So nothing is counted twice.
 * - Of two versions of one thing (a text, a bookmark) the newer one stays.
 * - Nothing a learner earned is taken away: lights, stars, badges, bests.
 *
 * The first time two devices meet there is no `base` (`null`). Then nothing
 * counts as deleted, and of two counts the larger one stays. Adding them would
 * be wrong for anyone who once moved to the second device with a backup file:
 * everything in it would count twice.
 */
import { nextStreak, type Streak } from "@/engine/motivation";
import { FLUENCY_DAYS, type FluencyLight, type StreakLight } from "@/engine/mastery";
import type { ReviewItem } from "@/engine/review";
import { readVimKnowledge } from "@/engine/vimSkill";
import { isBetter, type BestScore } from "@/features/recall/score";
import { BEST_NOTE, DAILY_NOTE, HABIT_NOTE, SKILL_NOTE, betterVimBest, readVimBest, readVimHabit } from "@/features/vim/notes";
import { resultDay, type DataBackup, type DayRow, type KnowledgeRow, type ResultRow } from "@/store/db";
import type { LessonProgress, Progress, UnitProgress } from "@/store/progress";

/** The rows of the browser database, by table, as a backup holds them. */
export type Tables = DataBackup["tables"];

type Row = Record<string, unknown>;

/** The running badge totals. Each device counts its own, and again from the results when they are missing (`award.ts`). */
const TOTALS_KEY = "motivation.totals";
/** The best round of each recall exercise: "recall.best.qwerty.find". */
const BEST_PREFIX = "recall.best.";
/** The last assignments a teacher made, newest first: a list of `{ code, at }` (`features/teacher/saved.ts`). */
const ASSIGNMENTS_KEY = "teacher-assignments";
const ASSIGNMENTS_KEPT = 8;
/** The daily challenge: every day played, with its first try (`features/practice/daily.ts`). */
const DAILY_KEY = "practice.daily";
/** How a day's session was planned and which of its parts are finished: "today.2026-12-26" (`features/today/plan.ts`). */
const TODAY_PREFIX = "today.";

/** How a table's rows are told apart. A table that is not here is not carried between devices. */
const KEYS: Readonly<Record<string, readonly string[]>> = {
  results: ["id"],
  keyStats: ["layout", "key"],
  pairStats: ["layout", "pair"],
  knowledge: ["layout", "key"],
  missedWords: ["word"],
  days: ["day"],
  texts: ["id"],
  bookmarks: ["bookId"],
  scores: ["id"],
  kv: ["key"],
};

/** The tables that are carried between devices. */
export const SYNCED_TABLES: readonly string[] = Object.keys(KEYS);

const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** The rows of one table by key. Anything that is not a row of that table is left out. */
function index(table: string, rows: unknown): Map<string, Row> {
  const out = new Map<string, Row>();
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    if (!isRow(row)) continue;
    const parts = KEYS[table].map((field) => row[field]);
    if (parts.every((part) => typeof part === "string" && part !== "")) out.set(JSON.stringify(parts), row);
  }
  return out;
}

/** The same text for the same value, whatever the order of its fields. Fields that are `undefined` do not count. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isRow(value)) {
    const fields = Object.keys(value).filter((k) => value[k] !== undefined);
    return `{${fields.sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** True when two stored values say the same. */
export function same(a: unknown, b: unknown): boolean {
  return a === b || canonical(a) === canonical(b);
}

/** The results whose per-second chart is sent along. The chart is by far the largest part of a result. */
export const CHARTS_KEPT = 300;

const twoDecimals = (value: unknown) => (typeof value === "number" ? Math.round(value * 100) / 100 : value);

/**
 * The tables as they are sent. A result makes up most of a copy, so it is sent
 * short: figures with two decimals, and without its chart once it is an old
 * one. The device that has the whole result keeps it.
 */
export function asSent(tables: Tables): Tables {
  const kv = tables.kv?.filter((row) => !isRow(row) || row.key !== TOTALS_KEY);
  if (!Array.isArray(tables.results)) return kv ? { ...tables, kv } : tables;
  const results = (tables.results as ResultRow[]).filter(isRow) as ResultRow[];
  // By time, then by id, so that every device picks the same ones.
  const newest = [...results].sort((a, b) => num(b.at) - num(a.at) || (a.id < b.id ? 1 : -1)).slice(0, CHARTS_KEPT);
  const charts = new Set(newest.map((row) => row.id));
  return {
    ...tables,
    ...(kv ? { kv } : null),
    results: results.map(({ seconds, ...row }) => ({
      ...row,
      // Results from before their day was kept are told apart by it from now on, whatever the time zone of a device.
      day: resultDay(row),
      wpm: twoDecimals(row.wpm),
      raw: twoDecimals(row.raw),
      accuracy: twoDecimals(row.accuracy),
      consistency: twoDecimals(row.consistency),
      durationMs: Math.round(num(row.durationMs)),
      ...(seconds !== undefined && charts.has(row.id) ? { seconds } : null),
    })),
  } as Tables;
}

/** True when two sets of tables hold the same rows, in any order. */
export function sameTables(a: Tables, b: Tables): boolean {
  return SYNCED_TABLES.every((table) => {
    const x = index(table, a[table as keyof Tables]);
    const y = index(table, b[table as keyof Tables]);
    if (x.size !== y.size) return false;
    for (const [key, row] of x) if (!y.has(key) || !same(row, y.get(key))) return false;
    return true;
  });
}

type Changes = { put: Record<string, Row[]>; drop: Record<string, (string | string[])[]> };

/** What to write, and what to remove, to turn the tables `mine` into `merged`. */
export function changesTo(mine: Tables, merged: Tables): Changes {
  const out: Changes = { put: {}, drop: {} };
  for (const table of SYNCED_TABLES) {
    const [from, to] = [index(table, mine[table as keyof Tables]), index(table, merged[table as keyof Tables])];
    const put = [...to].filter(([key, row]) => !from.has(key) || !same(row, from.get(key))).map(([, row]) => row);
    const drop = [...from.keys()].filter((key) => !to.has(key)).map((key) => JSON.parse(key) as string[]);
    if (put.length > 0) out.put[table] = put;
    // The database takes a key of one part as it is, and a key of two as a list.
    if (drop.length > 0) out.drop[table] = drop.map((key) => (key.length === 1 ? key[0] : key));
  }
  return out;
}

// ------------------------------------------------------------------- one row

/** What both sides counted since `base`; the larger one when there is no `base`. Never below zero. */
function counted(base: number | undefined, mine: number, theirs: number): number {
  return Math.max(0, base === undefined ? Math.max(mine, theirs) : theirs + (mine - base));
}

const newer = (mine: Row, theirs: Row, field = "updatedAt"): Row => (num(mine[field]) > num(theirs[field]) ? mine : theirs);

function mergeStat(base: Row | undefined, mine: Row, theirs: Row): Row {
  // How fast and how often wrong are running averages: they cannot be added, so whoever used the key last is right.
  const latest = newer(mine, theirs, "lastSeen");
  return { ...latest, n: counted(base && num(base.n), num(mine.n), num(theirs.n)), updatedAt: Math.max(num(mine.updatedAt), num(theirs.updatedAt)) };
}

function mergeLight(base: StreakLight | undefined, mine: StreakLight, theirs: StreakLight): StreakLight {
  if (same(mine, base)) return theirs;
  if (same(theirs, base) || same(mine, theirs)) return mine;
  const lastDay = [mine.lastDay, theirs.lastDay].filter((d) => d !== null).sort().at(-1) ?? null;
  return { streak: Math.max(mine.streak, theirs.streak), lastDay, lit: mine.lit || theirs.lit };
}

function mergeFluency(base: FluencyLight | undefined, mine: FluencyLight, theirs: FluencyLight, mineIsNewer: boolean): FluencyLight {
  if (same(mine, base)) return theirs;
  if (same(theirs, base) || same(mine, theirs)) return mine;
  const days = [...new Set([...mine.days, ...theirs.days])].sort().slice(0, FLUENCY_DAYS);
  return { recent: (mineIsNewer ? mine : theirs).recent, days, lit: mine.lit || theirs.lit || days.length >= FLUENCY_DAYS };
}

function mergeReview(mine: ReviewItem, theirs: ReviewItem): ReviewItem {
  if (mine.last !== theirs.last) return num(mine.last) > num(theirs.last) ? mine : theirs;
  return mine.due <= theirs.due ? mine : theirs;
}

function mergeKnowledge(base: Row | undefined, mineRow: Row, theirsRow: Row): Row {
  const [b, mine, theirs] = [base, mineRow, theirsRow] as unknown as [KnowledgeRow | undefined, KnowledgeRow, KnowledgeRow];
  const mineIsNewer = mine.updatedAt > theirs.updatedAt;
  const latest = mineIsNewer ? mine : theirs;
  try {
    const merged: KnowledgeRow = {
      ...latest,
      introduced: Math.min(mine.introduced, theirs.introduced),
      place: mergeLight(b?.place, mine.place, theirs.place),
      finger: mergeLight(b?.finger, mine.finger, theirs.finger),
      fluency: mergeFluency(b?.fluency, mine.fluency, theirs.fluency, mineIsNewer),
      review: mergeReview(mine.review, theirs.review),
      updatedAt: Math.max(mine.updatedAt, theirs.updatedAt),
    };
    return merged as unknown as Row;
  } catch {
    // A row with parts missing, from a damaged backup: the newer one as it is.
    return latest as unknown as Row;
  }
}

function mergeMissedWord(base: Row | undefined, mine: Row, theirs: Row): Row {
  return {
    word: mine.word,
    count: counted(base && num(base.count), num(mine.count), num(theirs.count)),
    lastAt: Math.max(num(mine.lastAt), num(theirs.lastAt)),
  };
}

function mergeDay(base: Row | undefined, mine: Row, theirs: Row): Row {
  const add = (field: string) => counted(base && num(base[field]), num(mine[field]), num(theirs[field]));
  return { day: mine.day, activeMs: add("activeMs"), runs: add("runs"), chars: add("chars"), xp: add("xp") };
}

function mergeAssignments(mine: unknown, theirs: unknown): Row[] {
  const byCode = new Map<unknown, Row>();
  for (const list of [mine, theirs]) {
    for (const row of Array.isArray(list) ? list.filter(isRow) : []) {
      if (num(row.at) > num(byCode.get(row.code)?.at)) byCode.set(row.code, row);
    }
  }
  return [...byCode.values()].sort((a, b) => num(b.at) - num(a.at)).slice(0, ASSIGNMENTS_KEPT);
}

function mergeDaily(mine: Row, theirs: Row): Row {
  const out: Row = { ...theirs };
  for (const [day, attempt] of Object.entries(mine)) {
    const other = Object.hasOwn(out, day) ? out[day] : undefined;
    // Only the first one of a day counts.
    if (!isRow(other) || (isRow(attempt) && num(attempt.at) < num(other.at))) out[day] = attempt;
  }
  return out;
}

const answered = (review: unknown) => (isRow(review) && isRow(review.first) ? Object.keys(review.first).length : -1);

/**
 * How a day was planned when it was first opened. Two devices that each opened it get the plan of the first one.
 * Older versions of the site keep no plan, and drop it when they write the record.
 */
function firstPlan(mine: unknown, theirs: unknown): Row | null {
  if (!isRow(mine) || !isRow(theirs)) return isRow(mine) ? mine : isRow(theirs) ? theirs : null;
  if (num(mine.at) !== num(theirs.at)) return num(mine.at) < num(theirs.at) ? mine : theirs;
  return canonical(mine) <= canonical(theirs) ? mine : theirs;
}

/** One day's session, finished in parts on two devices. */
function mergeToday(mine: Row, theirs: Row): Row {
  const plan = firstPlan(mine.plan, theirs.plan);
  // The plan holds its unit too, and the two belong together: "new" among the finished parts is that unit.
  const unit = (plan && Array.isArray(plan.units) ? plan.units[0] : undefined) ?? mine.unit ?? theirs.unit ?? null;
  const doneIn = (row: Row): Row => {
    const { new: learned, ...rest } = isRow(row.done) ? row.done : {};
    const another = isRow(row.unit) && isRow(unit) && row.unit.id !== unit.id;
    return learned === undefined || another ? rest : { new: learned, ...rest };
  };
  const done = doneIn(theirs);
  for (const [part, here] of Object.entries(doneIn(mine))) {
    const there = done[part];
    // Done counts for more than skipped; of two that are alike, the first.
    const rank = (x: unknown) => (isRow(x) ? (x.skipped === true ? 1 : 2) : 0);
    if (rank(here) > rank(there) || (rank(here) === rank(there) && isRow(here) && isRow(there) && num(here.at) < num(there.at))) done[part] = here;
  }
  return {
    ...theirs,
    review: answered(mine.review) > answered(theirs.review) ? mine.review : theirs.review,
    unit,
    ...(plan ? { plan } : null),
    done,
  };
}

/** What is known about a Vim command, or a slow way of the learner: the counts add up, and nothing earned is lost. */
function mergeCounted<T extends { id: string }>(
  read: (value: unknown) => T | null,
  counts: readonly (keyof T & string)[],
  rest: (base: T | null, mine: T, theirs: T) => Partial<T>,
) {
  return (base: Row | undefined, mine: Row, theirs: Row): Row => {
    // A note under the name of another one is as good as damaged.
    const own = (row: Row) => {
      const note = read(row.value);
      return note && String(row.key).endsWith(`.${note.id}`) ? note : null;
    };
    const latest = newer(mine, theirs);
    const [m, t] = [own(mine), own(theirs)];
    if (!m || !t) return m ? mine : t ? theirs : latest;
    const b = base ? own({ ...base, key: mine.key }) : null;
    // Not there when the two last met: it stood at nothing. There, but damaged: nobody knows.
    const stood = (field: keyof T & string) => (b ? num(b[field]) : base && base.value === undefined ? 0 : undefined);
    const sums = Object.fromEntries(counts.map((field) => [field, counted(stood(field), num(m[field]), num(t[field]))]));
    return { ...latest, value: { ...(latest.value as Row), ...sums, ...rest(b, m, t) } };
  };
}

const mergeVimSkill = mergeCounted(readVimKnowledge, ["used", "missed"], (base, mine, theirs) => ({
  introduced: Math.min(mine.introduced, theirs.introduced),
  know: mergeLight(base?.know, mine.know, theirs.know),
  do: mergeLight(base?.do, mine.do, theirs.do),
  choose: mergeLight(base?.choose, mine.choose, theirs.choose),
  review: mergeReview(mine.review, theirs.review),
}));

const mergeVimHabit = mergeCounted(readVimHabit, ["n", "fixed"], (_base, mine, theirs) => ({ last: Math.max(mine.last, theirs.last) }));

function mergeVimBest(mine: Row, theirs: Row): Row {
  const [m, t] = [readVimBest(mine.value), readVimBest(theirs.value)];
  if (!m || !t) return m ? mine : t ? theirs : newer(mine, theirs);
  return betterVimBest(m, t) === m ? mine : theirs;
}

function mergeNote(base: Row | undefined, mine: Row, theirs: Row): Row | null {
  if (mine.key === ASSIGNMENTS_KEY) return { ...newer(mine, theirs), value: mergeAssignments(mine.value, theirs.value) };
  if (isRow(mine.value) && isRow(theirs.value)) {
    const key = String(mine.key);
    if (key.startsWith(SKILL_NOTE)) return mergeVimSkill(base, mine, theirs);
    if (key.startsWith(HABIT_NOTE)) return mergeVimHabit(base, mine, theirs);
    if (key.startsWith(BEST_NOTE)) return mergeVimBest(mine, theirs);
    if (key === DAILY_KEY || key === DAILY_NOTE) return { ...newer(mine, theirs), value: mergeDaily(mine.value, theirs.value) };
    // The newer record first, so that both devices take the same side where only one can be kept.
    const [last, first] = newer(mine, theirs) === mine ? [mine, theirs] : [theirs, mine];
    if (key.startsWith(TODAY_PREFIX)) return { ...last, value: mergeToday(last.value as Row, first.value as Row) };
    if (key.startsWith(BEST_PREFIX)) return isBetter(mine.value as unknown as BestScore, theirs.value as unknown as BestScore) ? mine : theirs;
  }
  return newer(mine, theirs);
}

/** Saved once and never written again: only whether they are there can differ, and whether a result has its chart and its day. */
const NEVER_CHANGES: ReadonlySet<string> = new Set(["results", "scores"]);

/** How two different versions of one row become one; `null` leaves the row out. */
const MERGE_ROW: Readonly<Record<string, (base: Row | undefined, mine: Row, theirs: Row) => Row | null>> = {
  results: (_base, mine, theirs) =>
    (mine.seconds === undefined && theirs.seconds !== undefined) || (mine.day === undefined && theirs.day !== undefined)
      ? { ...theirs, ...Object.fromEntries(Object.entries(mine).filter(([, value]) => value !== undefined)) }
      : mine,
  scores: (_base, mine) => mine,
  keyStats: mergeStat,
  pairStats: mergeStat,
  knowledge: mergeKnowledge,
  missedWords: mergeMissedWord,
  days: mergeDay,
  texts: (_base, mine, theirs) => newer(mine, theirs),
  bookmarks: (_base, mine, theirs) => newer(mine, theirs),
  kv: mergeNote,
};

// ------------------------------------------------------------------- a table

/**
 * A table that held more than a few rows and is empty all at once was lost,
 * and not tidied up row by row. What a device remembers is kept in the same
 * database, so this can hardly happen; if it does, nothing is deleted. The
 * list of missed words is meant to be emptied by practice.
 */
function lost(table: string, base: Map<string, Row>, side: Map<string, Row>): boolean {
  return side.size === 0 && base.size > 20 && table !== "missedWords";
}

function mergeTable(table: string, met: boolean, baseRows: unknown, mineRows: unknown, theirsRows: unknown): Row[] {
  const mine = index(table, mineRows);
  const theirs = index(table, theirsRows);
  const base = index(table, baseRows);
  const deletes = !lost(table, base, mine) && !lost(table, base, theirs);
  // A row that was not there when the devices last met stood at nothing then, which is not the same as never having met.
  const before: Row | undefined = met ? {} : undefined;

  const out: Row[] = [];
  for (const key of new Set([...theirs.keys(), ...mine.keys()])) {
    const [b, m, t] = [base.get(key), mine.get(key), theirs.get(key)];
    if (m && t) {
      // One side as it was: whatever the other did stands. Two sides that are alike but not as they were
      // have both counted: ten presses here and ten there are twenty, though the rows look the same.
      // A day's session is always put together: a device with an older version of the site drops parts of the record.
      const joined = NEVER_CHANGES.has(table) || (table === "kv" && String(m.key).startsWith(TODAY_PREFIX));
      const keep = !joined && (same(t, b) ? m : same(m, b) ? t : null);
      const row = keep || MERGE_ROW[table](b ?? before, m, t);
      if (row) out.push(row);
      continue;
    }
    const left = (m ?? t) as Row;
    // On one side only. New there, or deleted on the other; changed since then, it is worth keeping.
    if (!b || !deletes || (!NEVER_CHANGES.has(table) && !same(left, b))) out.push(left);
  }
  return out;
}

type DaySums = Map<string, { activeMs: number; runs: number; chars: number }>;

/** Typing time, runs and characters of each day, counted from its results. */
function sumByDay(results: Row[]): DaySums {
  const sums: DaySums = new Map();
  for (const row of results as unknown as ResultRow[]) {
    const day = resultDay(row);
    const sum = sums.get(day) ?? { activeMs: 0, runs: 0, chars: 0 };
    const chars = Array.isArray(row.chars) ? row.chars : [];
    sum.activeMs += Math.max(0, num(row.durationMs));
    sum.runs += 1;
    sum.chars += num(chars[0]) + num(chars[1]) + num(chars[2]);
    sums.set(day, sum);
  }
  return sums;
}

/**
 * Days from before two devices ever met: the larger number of the two is at
 * least right for one of them. The results are known one by one, so where they
 * add up to more, they are believed.
 */
function atLeastTheResults(days: Row[], sums: DaySums): Row[] {
  return days.map((d) => {
    const sum = sums.get(String(d.day));
    if (!sum) return d;
    return { ...d, activeMs: Math.max(num(d.activeMs), sum.activeMs), runs: Math.max(num(d.runs), sum.runs), chars: Math.max(num(d.chars), sum.chars) };
  });
}

/**
 * Days that both devices changed are counted again from the results, which
 * say exactly what is there. Adding would take a result off twice when it was
 * deleted on both. A day without any results on record keeps its sums.
 */
function recount(days: Row[], sums: DaySums, base: Tables, mine: Tables, theirs: Tables): Row[] {
  const [b, m, t] = [base, mine, theirs].map((side) => index("days", side.days));
  const onRecord = [base, mine, theirs].map((side) => sumByDay([...index("results", side.results).values()]));
  return days.map((d) => {
    const key = JSON.stringify([d.day]);
    // A day that is gone on one side has changed there: its only result was deleted.
    if (same(m.get(key), b.get(key)) || same(t.get(key), b.get(key))) return d;
    if (!onRecord.some((side) => side.has(String(d.day)))) return d;
    return { ...d, ...(sums.get(String(d.day)) ?? { activeMs: 0, runs: 0, chars: 0 }) };
  });
}

/** Everything in the browser database of two devices, put together. */
export function mergeTables(base: Tables | null, mine: Tables, theirs: Tables): Tables {
  const out: Record<string, Row[]> = {};
  for (const table of SYNCED_TABLES) {
    const name = table as keyof Tables;
    out[table] = mergeTable(table, base !== null, base?.[name], mine[name], theirs[name]);
  }
  out.missedWords = out.missedWords.filter((row) => num(row.count) > 0);
  // The totals of this device say nothing about results that came from elsewhere, or that were deleted there.
  const own = index("results", mine.results);
  if (own.size !== out.results.length || out.results.some((row) => !own.has(JSON.stringify([row.id])))) {
    out.kv = out.kv.filter((row) => row.key !== TOTALS_KEY);
  }
  const sums = sumByDay(out.results);
  out.days = base ? recount(out.days, sums, base, mine, theirs) : atLeastTheResults(out.days, sums);
  return out as unknown as Tables;
}

// ------------------------------------------------------------------ progress

function mergeRecord<T>(a: Record<string, T>, b: Record<string, T>, join: (id: string, x: T, y: T) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const [x, y] = [Object.hasOwn(a, id) ? a[id] : undefined, Object.hasOwn(b, id) ? b[id] : undefined];
    out[id] = x !== undefined && y !== undefined ? join(id, x, y) : ((x ?? y) as T);
  }
  return out;
}

const earliest = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.min(a, b));
const latest = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.max(a, b));

/** `attempts` is how many there were when the devices last met; `undefined` when they never did. */
function joinUnit(attempts: number | undefined, x: UnitProgress, y: UnitProgress): UnitProgress {
  return {
    stars: Math.max(num(x.stars), num(y.stars)) as UnitProgress["stars"],
    checkPassed: x.checkPassed || y.checkPassed,
    bestAccuracy: Math.max(num(x.bestAccuracy), num(y.bestAccuracy)),
    bestWpm: Math.max(num(x.bestWpm), num(y.bestWpm)),
    attempts: counted(attempts, num(x.attempts), num(y.attempts)),
    completedAt: earliest(x.completedAt, y.completedAt),
  };
}

function joinLesson(x: LessonProgress, y: LessonProgress): LessonProgress {
  return { done: x.done || y.done, accuracy: Math.max(x.accuracy, y.accuracy), wpm: Math.max(x.wpm, y.wpm), at: Math.max(x.at, y.at) };
}

/**
 * One streak out of two. Each device only knew its own days, so the streak is
 * worked out again from all the days with practice that are stored. A streak
 * that is longer than the stored days can show is believed as it is.
 */
function joinStreak(x: Streak, y: Streak, days: readonly DayRow[]): Streak {
  let again: Streak = { current: 0, best: 0, lastDay: null, freezes: 0 };
  // A day whose results were deleted keeps its points, and stays a day of practice.
  for (const day of days.filter((d) => num(d.runs) > 0 || num(d.xp) > 0).map((d) => d.day).sort()) again = nextStreak(again, day);
  const best = Math.max(x.best, y.best, again.best);
  const lastDay = [x.lastDay, y.lastDay, again.lastDay].filter((d) => d !== null).sort().at(-1) ?? null;
  // Only those that reach the last day of practice say anything about the streak that is running now.
  const running = [x, y, again].filter((s) => s.lastDay === lastDay);
  // Of two that are as long, the one that can survive more missed days: both devices choose the same.
  const longest = running.reduce((a, b) => (b.current > a.current || (b.current === a.current && b.freezes > a.freezes) ? b : a));
  return { ...longest, best: Math.max(best, longest.current) };
}

/**
 * The progress of two devices, put together. `days` are the days as merged,
 * for the streak. `first`: the two have never met. Then the points of all days
 * together may be more than either had, and are right. When there is no `base`
 * for another reason (a crash, say), several devices could each add them.
 */
export function mergeProgress(base: Progress | null, mine: Progress, theirs: Progress, days: readonly DayRow[], first = base === null): Progress {
  /** An answer the learner gave: the side that changed it, or whichever has one. */
  const answer = <K extends keyof Progress>(key: K, empty: (value: Progress[K]) => boolean): Progress[K] => {
    if (base && same(mine[key], base[key])) return theirs[key];
    if (base && same(theirs[key], base[key])) return mine[key];
    return empty(mine[key]) ? theirs[key] : mine[key];
  };
  const isNull = (value: unknown) => value === null;
  const xp = counted(base ? num(base.xp) : undefined, num(mine.xp), num(theirs.xp));

  return {
    profile: answer("profile", isNull),
    onboardedAt: answer("onboardedAt", isNull),
    placementWpm: answer("placementWpm", isNull),
    certificateName: answer("certificateName", (name) => name === ""),
    units: mergeRecord(mine.units, theirs.units, (id, x, y) => joinUnit(base ? num(base.units[id]?.attempts) : undefined, x, y)),
    lessons: mergeRecord(mine.lessons, theirs.lessons, (_id, x, y) => joinLesson(x, y)),
    badges: mergeRecord(mine.badges, theirs.badges, (_id, x, y) => Math.min(x, y)),
    xp: !first ? xp : Math.max(xp, days.reduce((sum, d) => sum + num(d.xp), 0)),
    streak: joinStreak(mine.streak, theirs.streak, days),
    firstSeenAt: earliest(mine.firstSeenAt, theirs.firstSeenAt),
    lastBackupAt: latest(mine.lastBackupAt, theirs.lastBackupAt),
  };
}
