/**
 * Checks rows that come from outside this page: a synced copy, a backup file.
 * A row is let through when every part that pages count with or draw has the
 * right type and a sane size. Parts that older versions did not write may be
 * missing, and parts this version does not know are kept.
 */

type Row = Record<string, unknown>;
type Check = (value: unknown) => boolean;

/** More than anyone can type, earn or wait, and small enough to count with. */
const LARGEST = 1e15;

const isRow = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);
const num: Check = (v) => typeof v === "number" && Math.abs(v) <= LARGEST;
const key: Check = (v) => typeof v === "string" && v !== "" && v.length <= 200;
const text: Check = (v) => typeof v === "string";
const flag: Check = (v) => typeof v === "boolean";
const day: Check = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const orNull = (check: Check): Check => (v) => v === null || check(v);
const maybe = (check: Check): Check => (v) => v === undefined || check(v);
const list = (check: Check, length?: number): Check => (v) => Array.isArray(v) && (length === undefined || v.length === length) && v.every(check);
const shape = (parts: Record<string, Check>): Check => (v) => isRow(v) && Object.entries(parts).every(([name, check]) => check(v[name]));

const stat = { layout: key, n: num, emaMs: orNull(num), emaErr: num, lastSeen: num };
const light = shape({ streak: num, lastDay: orNull(day), lit: flag });

const TABLES: Readonly<Record<string, Check>> = {
  results: shape({
    id: key,
    at: num,
    kind: key,
    mode: key,
    wpm: num,
    raw: num,
    accuracy: num,
    consistency: maybe(orNull(num)),
    durationMs: num,
    chars: list(num, 4),
    seconds: maybe(shape({ burst: list(num), wpm: list(num), errors: list(num) })),
    info: maybe((v) => isRow(v) && Object.values(v).every((x) => ["string", "number", "boolean"].includes(typeof x))),
    failed: maybe(flag),
    day: maybe(day),
  }),
  keyStats: shape({ ...stat, key }),
  pairStats: shape({ ...stat, pair: key }),
  knowledge: shape({
    layout: key,
    key,
    introduced: num,
    place: light,
    finger: light,
    fluency: shape({ recent: list(flag), days: list(day), lit: flag }),
    hint: num,
    hintRight: num,
    hintMisses: num,
    review: shape({ box: num, due: num, last: orNull(num) }),
  }),
  missedWords: shape({ word: key, count: num, lastAt: num }),
  days: shape({ day, activeMs: num, runs: num, chars: num, xp: num }),
  texts: shape({ id: key, title: text, text, createdAt: num, updatedAt: num }),
  bookmarks: shape({ bookId: key, page: num }),
  scores: shape({ id: key, game: key, score: num, at: num }),
  // Whoever reads a note checks its value: they all may have come from an older version.
  kv: shape({ key }),
};

/** The rows of a table that are what they should be. */
export function soundRows(table: string, rows: unknown): Row[] {
  const check = Object.hasOwn(TABLES, table) ? TABLES[table] : undefined;
  return check && Array.isArray(rows) ? rows.filter((row): row is Row => check(row)) : [];
}

/** All tables with only their sound rows; `sound` is false when something had to be left out. */
export function soundTables(tables: unknown): { tables: Record<string, Row[]>; sound: boolean } {
  const out: Record<string, Row[]> = {};
  let sound = true;
  if (isRow(tables)) {
    for (const table of Object.keys(TABLES)) {
      if (tables[table] === undefined) continue;
      out[table] = soundRows(table, tables[table]);
      if (!Array.isArray(tables[table]) || out[table].length !== tables[table].length) sound = false;
    }
  }
  return { tables: out, sound };
}
