import type { RunKind } from "@/store/db";
import { getProgress, type StreakState } from "@/store/progress";
import type { Stats } from "@/engine/types";

/** What a finished run earned. */
export interface Award {
  /** Experience points earned by this run. */
  xp: number;
  /** The learner's level after the run. */
  level: number;
  leveledUp: boolean;
  streak: StreakState;
  /** Ids of badges earned by this run. */
  newBadges: string[];
}

export interface AwardInput {
  kind: RunKind;
  mode: string;
  stats: Stats;
  failed: boolean;
  /** Epoch ms when the run ended. */
  at: number;
}

/**
 * Works out and records what a finished run earned: XP, level, streak, badges.
 * Called once per run by `completeRun`; features never call it directly.
 *
 * Placeholder until the motivation feature lands: awards nothing.
 */
export async function awardForRun(_input: AwardInput): Promise<Award> {
  return { xp: 0, level: 1, leveledUp: false, streak: getProgress().streak, newBadges: [] };
}
