/** The time of a round of Target hop, set beside the learner's own best and nobody else's. */
import { recentResults } from "@/store/db";
import type { ResultRow } from "@/store/db";
import { HOP_TASKS, vimModeRun } from "./catalog";

/** The fastest whole round before this one, in ms. Null when this is the first. */
export async function bestHopBefore(row: Pick<ResultRow, "id">): Promise<number | null> {
  const rows = await recentResults({ kind: "vim", mode: vimModeRun("hop") });
  const whole = rows.filter((r) => r.id !== row.id && r.info?.total === HOP_TASKS && r.accuracy === 100);
  return whole.length > 0 ? Math.min(...whole.map((r) => r.durationMs)) : null;
}

const seconds = (ms: number) => {
  const n = Math.max(1, Math.round(ms / 1000));
  return `${n} ${n === 1 ? "second" : "seconds"}`;
};

export function hopTimeWords(ms: number, best: number | null): string {
  if (best === null) return `Your keys took ${seconds(ms)}. That is your first time to beat.`;
  if (ms < best) return `Your keys took ${seconds(ms)}. That is your best so far.`;
  return `Your keys took ${seconds(ms)}. Your best is ${seconds(best)}.`;
}
