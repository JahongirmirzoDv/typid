/**
 * Personal bests: the fastest finished test of each standard mode. Pure.
 */
import type { ResultRow } from "@/store/db";

export interface BestMode {
  /** The row's id: a stored mode id ("time-30"), or "quote" for every quote length. */
  id: string;
  label: string;
}

/** The modes the table lists, in order. */
export const BEST_MODES: readonly BestMode[] = [
  { id: "time-15", label: "time 15" },
  { id: "time-30", label: "time 30" },
  { id: "time-60", label: "time 60" },
  { id: "time-120", label: "time 120" },
  { id: "words-10", label: "words 10" },
  { id: "words-25", label: "words 25" },
  { id: "words-50", label: "words 50" },
  { id: "words-100", label: "words 100" },
  { id: "quote", label: "quotes" },
];

export interface BestRow extends BestMode {
  /** `null` until a test of this mode has been finished. */
  best: { wpm: number; accuracy: number; at: number } | null;
  /** How many finished tests of this mode there are. */
  runs: number;
}

/** The table row a stored mode belongs to, or `null` for modes without one (zen, custom, odd lengths). */
function rowIdOf(mode: string): string | null {
  if (mode === "quote" || mode.startsWith("quote-")) return "quote";
  return BEST_MODES.some((m) => m.id === mode) ? mode : null;
}

/** True for the test modes personal bests are kept for: the listed times and word counts, and quotes. */
export function isStandardMode(mode: string): boolean {
  return rowIdOf(mode) !== null;
}

type BestInput = Pick<ResultRow, "kind" | "mode" | "wpm" | "accuracy" | "at" | "failed">;

/**
 * One row per standard mode with its fastest finished test. Two equally fast
 * tests keep the earlier one: that is when the best was set.
 */
export function personalBests(results: readonly BestInput[]): BestRow[] {
  const rows = new Map<string, BestRow>(BEST_MODES.map((m) => [m.id, { ...m, best: null, runs: 0 }]));
  for (const r of results) {
    if (r.kind !== "test" || r.failed) continue;
    const id = rowIdOf(r.mode);
    const row = id === null ? undefined : rows.get(id);
    if (!row) continue;
    row.runs++;
    const best = row.best;
    if (!best || r.wpm > best.wpm || (r.wpm === best.wpm && r.at < best.at)) {
      row.best = { wpm: r.wpm, accuracy: r.accuracy, at: r.at };
    }
  }
  return [...rows.values()];
}
