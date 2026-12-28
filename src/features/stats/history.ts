/**
 * The history table: sorting, the kind filter, paging and the CSV export.
 * Pure. The CSV format is the one the settings page exports, so a file reads
 * the same wherever it was downloaded.
 */
import { isFreeWriting } from "@/features/practice/history";
import { resultsToCsv, type CsvResult } from "@/features/settings/csv";
import type { ResultRow, RunKind } from "@/store/db";
import { modeLabel } from "./format";

export type SortKey = "at" | "kind" | "mode" | "wpm" | "raw" | "accuracy" | "consistency" | "durationMs";

export interface Sort {
  key: SortKey;
  dir: "asc" | "desc";
}

/** Newest first. */
export const DEFAULT_SORT: Sort = { key: "at", dir: "desc" };
export const PAGE_SIZE = 20;

export const KINDS: readonly RunKind[] = ["test", "lesson", "practice", "recall", "game", "vim"];
export type KindFilter = RunKind | "all";

const TEXT_KEYS: ReadonlySet<SortKey> = new Set<SortKey>(["kind", "mode"]);

/**
 * Text from A to Z, with a number inside it read as a number: "step 3" comes
 * before "step 10", and "time 30" before "time 120". The words are English on
 * every device, so they are put in English order on every device.
 */
const BY_TEXT = new Intl.Collator("en", { numeric: true });

type HistoryRow = Pick<ResultRow, SortKey>;

/**
 * The accuracy of a result, or `null` for free writing, which has no text to
 * check it against. Such a run is stored with 100 because the field needs a number.
 */
export function accuracyIn(row: Pick<ResultRow, "mode" | "accuracy">): number | null {
  return isFreeWriting(row.mode) ? null : row.accuracy;
}

/** What a column sorts by. The mode sorts by the words the table shows for it, not by its stored id. */
function sortValue(row: HistoryRow, key: SortKey): string | number | null {
  if (key === "accuracy") return accuracyIn(row);
  return key === "mode" ? modeLabel(row.kind, row.mode) : row[key];
}

/**
 * The sort after a column heading is pressed: the same column flips its
 * direction; a new column starts with the highest number (or newest date)
 * first, or from A to Z for text.
 */
export function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: TEXT_KEYS.has(key) ? "asc" : "desc" };
}

/** The value for a column heading's `aria-sort`. */
export function ariaSort(sort: Sort, key: SortKey): "ascending" | "descending" | "none" {
  if (sort.key !== key) return "none";
  return sort.dir === "asc" ? "ascending" : "descending";
}

/**
 * A sorted copy. Rows without a value (no consistency, no accuracy) go last in either
 * direction, and equal rows put the newer one first.
 */
export function sortResults<T extends HistoryRow>(rows: readonly T[], sort: Sort): T[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, sort.key);
    const y = sortValue(b, sort.key);
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1;
    } else if (typeof x === "string" || typeof y === "string") {
      const order = BY_TEXT.compare(String(x), String(y));
      if (order !== 0) return order * sign;
    } else if (x !== y) {
      return (x - y) * sign;
    }
    return b.at - a.at;
  });
}

export function filterByKind<T extends Pick<ResultRow, "kind">>(rows: readonly T[], kind: KindFilter): T[] {
  return kind === "all" ? [...rows] : rows.filter((r) => r.kind === kind);
}

export interface Page<T> {
  rows: T[];
  /** 1-based, brought back inside the range if it was outside. */
  page: number;
  pages: number;
  /** 1-based position of the first and last row shown; both 0 for an empty list. */
  from: number;
  to: number;
  total: number;
}

export function paginate<T>(rows: readonly T[], page: number, size = PAGE_SIZE): Page<T> {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const at = Math.min(pages, Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1));
  const start = (at - 1) * size;
  const shown = rows.slice(start, start + size);
  return { rows: shown, page: at, pages, from: total === 0 ? 0 : start + 1, to: start + shown.length, total };
}

/** The rows as a CSV file, in the order given. `stamp` writes the date column. */
export function historyCsv(rows: readonly CsvResult[], stamp?: (at: number) => string): string {
  return resultsToCsv(rows, stamp);
}
