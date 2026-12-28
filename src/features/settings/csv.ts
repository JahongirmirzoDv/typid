/**
 * Builds the CSV file for "Export results as CSV". Pure: the rows and the
 * clock come in as arguments.
 */
import { isFreeWriting } from "@/features/practice/history";
import type { ResultRow } from "@/store/db";

/** The part of a stored result the export uses. */
export type CsvResult = Pick<ResultRow, "at" | "kind" | "mode" | "wpm" | "raw" | "accuracy" | "consistency" | "durationMs">;

export const CSV_COLUMNS = ["date", "kind", "mode", "wpm", "raw", "accuracy", "consistency", "seconds"] as const;

/**
 * One cell, quoted the way RFC 4180 asks: text holding a comma, a quote, a
 * line break or outer spaces goes in double quotes, with quotes doubled.
 * Numbers are rounded to two decimals; a missing number is an empty cell.
 * Text that a spreadsheet would run as a formula gets a leading apostrophe.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(Number(value.toFixed(2))) : "";
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** "2026-01-05 09:07:03" in the learner's own time zone: a form every spreadsheet reads as a date. */
export function localStamp(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** The whole file: a header line, then one line per result, each ending in CRLF. Free writing has no accuracy. */
export function resultsToCsv(rows: readonly CsvResult[], stamp: (at: number) => string = localStamp): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const r of rows) {
    lines.push(
      [stamp(r.at), r.kind, r.mode, r.wpm, r.raw, isFreeWriting(r.mode) ? null : r.accuracy, r.consistency, r.durationMs / 1000].map(csvCell).join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function resultsFileName(day: string): string {
  return `typid-results-${day}.csv`;
}
