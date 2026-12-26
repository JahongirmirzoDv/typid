import { awardForRun, type Award } from "@/features/motivation/award";
import type { FinishedRun } from "@/features/typing";
import {
  bestResult,
  learnFluencyFromRun,
  learnFromRun,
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
  /** Keep the per-second series for a result chart. Default: only for tests. */
  keepSeconds?: boolean;
  /** Epoch ms when the run ended. Default: now. */
  at?: number;
}

export interface Completed {
  row: ResultRow;
  award: Award;
  /** The best earlier result for this mode, if any. */
  previousBest: ResultRow | undefined;
  /** True when this run beat it (or was the first), and did not fail. */
  isBest: boolean;
}

/**
 * The one place a finished typing run is recorded: saves the result, updates
 * per-key statistics, and hands out XP, streak and badges. Every feature that
 * finishes a run calls this.
 */
export async function completeRun(input: CompleteInput): Promise<Completed> {
  const at = input.at ?? Date.now();
  const { stats, record, failed } = input.run;
  const layout = getSettings().layout;

  const previousBest = await bestResult(input.mode);
  const award = await awardForRun({ kind: input.kind, mode: input.mode, stats, failed, at });
  const row = await saveRun({
    kind: input.kind,
    mode: input.mode,
    stats,
    at,
    info: { ...input.info, layout },
    failed,
    xp: award.xp,
    keepSeconds: input.keepSeconds,
  });
  if (input.learn !== false) {
    await learnFromRun(record, stats, layout, at);
    if (input.fluency ?? (input.kind === "test" || input.kind === "practice")) {
      await learnFluencyFromRun(record, layout, at);
    }
  }

  if (getProgress().firstSeenAt === null) {
    useProgress.getState().patch({ firstSeenAt: at });
    // First saved run: ask the browser to keep our data from now on.
    void requestPersistence();
  }

  return { row, award, previousBest, isBest: !failed && (!previousBest || row.wpm > previousBest.wpm) };
}
