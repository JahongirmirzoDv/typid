/**
 * Personal bests: the fastest finished test of each standard mode, kept apart
 * for each set of settings the mode was taken with. Pure.
 *
 * Which tests share a best is not decided here: `comparable` in the test
 * feature is the one rule, and the result screen's "Personal best" uses it too.
 */
import { QUOTE_LENGTHS, TIERS, comparable, settingsLabel, settingsOf, type TestSettings } from "@/features/test/config";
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

export interface BestRow {
  /** Unlike any other row's: the mode and the settings. */
  id: string;
  /** The standard mode the row belongs to: the id of one of `BEST_MODES`. */
  mode: string;
  /** The mode in words: "time 30", "quotes". */
  label: string;
  /**
   * The settings this best was set with, in words: "top 200 · punctuation"
   * for a word test, "short" for a quote. Empty for a mode not taken yet.
   */
  settings: string;
  /** `null` until a test of this mode has been finished. */
  best: { wpm: number; accuracy: number; at: number } | null;
  /** How many finished tests there are with these settings. */
  runs: number;
}

/** The table row a stored mode belongs to, or `null` for modes without one (zen, custom, odd lengths). */
function rowIdOf(mode: string): string | null {
  if (mode === "quote" || mode.startsWith("quote-")) return "quote";
  return BEST_MODES.some((m) => m.id === mode) ? mode : null;
}

/** True for the test modes personal bests are listed for: the listed times and word counts, and quotes. */
export function isStandardMode(mode: string): boolean {
  return rowIdOf(mode) !== null;
}

type BestInput = Pick<ResultRow, "kind" | "mode" | "info" | "wpm" | "accuracy" | "at" | "failed">;

/** The finished tests that can be compared with one another, and the fastest of them. */
interface Group {
  /** Any one of them: it stands for the settings of all. */
  sample: BestInput;
  best: NonNullable<BestRow["best"]>;
  runs: number;
}

/** A value's place in a list; anything the list does not know goes after it. */
function place(list: readonly string[], value: string | null): number {
  const at = value === null ? -1 : list.indexOf(value);
  return at === -1 ? list.length : at;
}

const DIFFICULTY_ORDER: readonly string[] = ["normal", "expert", "master"];
/** Short to epic; "all", the older results that did not keep a length, last. */
const LENGTH_ORDER: readonly string[] = [...QUOTE_LENGTHS.filter((length) => length !== "all"), "all"];

/** From the easiest settings to the hardest: word list, punctuation, numbers, difficulty; quotes from short to epic. */
function bySettings(a: TestSettings, b: TestSettings): number {
  return (
    place(LENGTH_ORDER, a.quoteLength) - place(LENGTH_ORDER, b.quoteLength) ||
    place(TIERS, a.tier) - place(TIERS, b.tier) ||
    Number(a.punctuation) - Number(b.punctuation) ||
    Number(a.numbers) - Number(b.numbers) ||
    place(DIFFICULTY_ORDER, a.difficulty) - place(DIFFICULTY_ORDER, b.difficulty)
  );
}

/**
 * The fastest finished test of each standard mode, with one row for each set
 * of settings the mode was taken with: 30 seconds on the 200 easiest words
 * and 30 seconds on the big list with punctuation each have a best of their
 * own. A mode not taken yet keeps one empty row. Two equally fast tests keep
 * the earlier one: that is when the best was set.
 */
export function personalBests(results: readonly BestInput[]): BestRow[] {
  const groups = new Map<string, Group[]>(BEST_MODES.map((m) => [m.id, []]));
  for (const r of results) {
    if (r.kind !== "test" || r.failed) continue;
    const id = rowIdOf(r.mode);
    const list = id === null ? undefined : groups.get(id);
    if (!list) continue;
    const mine = { wpm: r.wpm, accuracy: r.accuracy, at: r.at };
    const group = list.find((g) => comparable(g.sample, r));
    if (!group) {
      list.push({ sample: r, best: mine, runs: 1 });
      continue;
    }
    group.runs++;
    if (r.wpm > group.best.wpm || (r.wpm === group.best.wpm && r.at < group.best.at)) group.best = mine;
  }

  return BEST_MODES.flatMap((m): BestRow[] => {
    const list = groups.get(m.id) ?? [];
    if (list.length === 0) return [{ id: m.id, mode: m.id, label: m.label, settings: "", best: null, runs: 0 }];
    return list
      .map((g) => ({ group: g, settings: settingsOf(g.sample) }))
      .sort((a, b) => bySettings(a.settings, b.settings))
      .map(({ group }) => {
        const settings = settingsLabel(group.sample);
        return { id: `${m.id} ${settings}`, mode: m.id, label: m.label, settings, best: group.best, runs: group.runs };
      });
  });
}
