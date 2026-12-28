/** What is remembered while the site is open, and never stored: tasks that were seen, and the pools that were loaded. */
import { loadPool } from "@/content/vim/pool";
import type { VimPool, VimQuestion, VimStageId, VimTask } from "@/content/vim/types";

const seen = new Set<string>();

/** Keys of what was seen in this visit, the oldest first. */
export const seenSoFar = (): ReadonlySet<string> => seen;

export function markSeen(key: string): void {
  seen.delete(key);
  seen.add(key);
}

/** For tests: as if the site had just been opened. */
export const forgetSeen = (): void => seen.clear();

export interface Pools {
  tasks: VimTask[];
  /** Without those that only the checks of one unit ask. */
  questions: VimQuestion[];
  /** Some of them could not be loaded. */
  partial: boolean;
}

/** The pools of these stages. One that cannot be loaded is left out; when none can, it throws. */
export async function loadPools(stages: readonly VimStageId[]): Promise<Pools> {
  const loaded = await Promise.allSettled(stages.map(loadPool));
  const pools = loaded.flatMap((r): VimPool[] => (r.status === "fulfilled" ? [r.value] : []));
  if (pools.length === 0 && stages.length > 0) throw new Error("No tasks could be loaded.");
  return { tasks: pools.flatMap((p) => p.tasks), questions: pools.flatMap((p) => p.questions).filter((q) => q.about === undefined), partial: pools.length < stages.length };
}
