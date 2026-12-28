import { storeOf } from "@/content/layouts";
import { awardForRun, type Award, type AwardInput } from "@/features/motivation/award";
import { loadToday } from "@/features/motivation/today";
import { comparable, comparableModes, ownTextKey, type Comparable } from "@/features/test/config";
import type { FinishedRun } from "@/features/typing";
import {
  addDayXp,
  bestResult,
  learnFluencyFromRun,
  learnFromRun,
  localDay,
  requestPersistence,
  saveRun,
  type ResultRow,
  type RunKind,
} from "@/store/db";
import { getProgress, useProgress } from "@/store/progress";
import { getSettings } from "@/store/settings";

export interface CompleteInput {
  kind: RunKind;
  /** What was run: "time-30", a lesson step id, a practice-mode id, a game id. */
  mode: string;
  run: Pick<FinishedRun, "record" | "stats" | "failed">;
  /** Extra details to store with the result (word tier, punctuation, quote id…). */
  info?: ResultRow["info"];
  /** Feed the keystrokes into per-key statistics. Default true. */
  learn?: boolean;
  /**
   * Count the keystrokes towards the Fluency light of keys already taught.
   * Default: true for tests and practice, which show no hints. Lessons and
   * reviews record their own presses and pass false.
   */
  fluency?: boolean;
  /**
   * Count the words that were typed wrong as missed words. Default true.
   * Pass false when the text was not real words (letter groups, made-up
   * words, numbers, sums, code): "My missed words" is for words. Pass a test
   * when only some of the text was (a sentence with a number in it, a drill
   * filled up with letter groups): it is asked about each word, and a word it
   * says no to is never counted. `isWrittenWord` and `inWordLists` are two.
   */
  missedWords?: boolean | ((word: string) => boolean);
  /** Keep the per-second series for a result chart. Default: only for tests. */
  keepSeconds?: boolean;
  /** Epoch ms when the run ended. Default: now. */
  at?: number;
}

export interface Completed {
  row: ResultRow;
  award: Award;
  /**
   * The fastest earlier result this run can be compared with, if any: the same
   * test taken with the same settings (`comparable` in the test feature).
   */
  previousBest: ResultRow | undefined;
  /**
   * True when this run beat it (or was the first of its kind), and did not
   * fail. Never true for a run that nothing can be compared with.
   */
  isBest: boolean;
}

/**
 * True when every word of a run is in one of the word lists, whatever its
 * capitals. Some drills use real words where enough of them fit the keys and
 * made-up ones where they do not: pass the answer as `missedWords`, so that
 * only real words reach "My missed words".
 */
export function madeOfListedWords(stats: Pick<FinishedRun["stats"], "words">, lists: readonly (readonly string[])[]): boolean {
  const left = new Set(stats.words.map((w) => w.target.toLowerCase()));
  for (const list of lists) {
    for (const word of list) left.delete(word);
  }
  return left.size === 0;
}

/**
 * A test for `missedWords`: true for a word that is in one of the word lists,
 * whatever its capitals. For a drill that mixes real words with made-up ones,
 * so that the real ones still reach "My missed words".
 */
export function inWordLists(lists: readonly (readonly string[])[]): (word: string) => boolean {
  const listed = new Set(lists.flat());
  return (word) => listed.has(word.toLowerCase());
}

/** A word as a sentence writes it: letters, with apostrophes or hyphens inside, quotes and marks around it. */
const WRITTEN_WORD = /^["']*([A-Za-z]+(?:['-][A-Za-z]+)*)[.,;:!?"']*$/;

/**
 * A test for `missedWords`: true for a word as it stands in a sentence
 * ("cat", "Dad", "isn't", "day."). False for a number, a mark on its own, a
 * letter on its own other than the words "a" and "I", and anything joined by
 * a symbol ("10:15", "-", "f", "user_name"). It cannot tell a made-up group
 * of letters ("fjf") from a word: use it only where the text was written.
 */
export function isWrittenWord(word: string): boolean {
  const letters = WRITTEN_WORD.exec(word)?.[1];
  if (letters === undefined) return false;
  return letters.length > 1 || letters === "a" || letters === "A" || letters === "I";
}

// Runs are recorded one at a time. Each is saved and then awarded; a run that
// ends at the same moment waits its turn, so it is never saved in between and
// counted with the run before it.
let queue: Promise<unknown> = Promise.resolve();

/**
 * The one place a finished typing run is recorded: saves the result, hands
 * out XP, streak and badges, and updates per-key statistics. Every feature
 * that finishes a run calls this.
 *
 * The result is saved first. If the browser cannot store it, this rejects and
 * the run earns nothing: no XP, no streak day, no badge.
 */
export function completeRun(input: CompleteInput): Promise<Completed> {
  // When the run ended and what it was typed on are read now, not when its turn comes.
  const at = input.at ?? Date.now();
  const layout = getSettings().layout;
  const result = queue.then(() => record(input, at, layout));
  queue = result.catch(() => undefined);
  return result;
}

async function record(input: CompleteInput, at: number, layout: string): Promise<Completed> {
  const { stats, failed } = input.run;

  const info: NonNullable<ResultRow["info"]> = { ...input.info, layout: storeOf(layout) };
  // The learner's own text is compared only with the same text typed before, so its result says which text it was.
  const text = ownTextKey({ kind: input.kind, mode: input.mode, info }, input.run.record.words);
  if (text !== undefined) info.text = text;
  // A best is set only against results of the same test with the same settings.
  const like: Comparable = { kind: input.kind, mode: input.mode, info };
  const previousBest = await bestResult(comparableModes(input.mode), (earlier) => comparable(earlier, like));
  const row = await saveRun({
    kind: input.kind,
    mode: input.mode,
    stats,
    at,
    info,
    failed,
    keepSeconds: input.keepSeconds,
  });

  // `saved` tells the award that the day's stored time and the saved results already hold this run.
  const earned: AwardInput = { kind: input.kind, mode: input.mode, stats, failed, at, saved: true };
  const award = await awardForRun(earned);
  if (award.xp > 0) {
    // The run and its award stand even if the day's XP cannot be written.
    await addDayXp(localDay(at), award.xp).catch(() => {});
  }
  // The header's time for today is read back from the day as saved, so this run
  // counts once there, whether or not anything could be awarded.
  await loadToday(at);

  if (input.learn !== false) {
    const { missedWords } = input;
    // `learnFromRun` reads the run's words only to count the ones typed wrong, so words that do not count are left out here.
    const counted = typeof missedWords === "function" ? { ...stats, words: stats.words.filter((w) => missedWords(w.target)) } : stats;
    await learnFromRun(input.run.record, counted, layout, at, { missedWords: missedWords !== false });
    if (input.fluency ?? (input.kind === "test" || input.kind === "practice")) {
      await learnFluencyFromRun(input.run.record, layout, at);
    }
  }

  if (getProgress().firstSeenAt === null) {
    useProgress.getState().patch({ firstSeenAt: at });
    // First saved run: ask the browser to keep our data from now on.
    void requestPersistence();
  }

  // A run that cannot be compared even with itself (slow and missed words: a new text every time) has no best.
  const isBest = !failed && comparable(like, like) && (!previousBest || row.wpm > previousBest.wpm);
  return { row, award, previousBest, isBest };
}
