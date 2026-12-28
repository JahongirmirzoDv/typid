import { SKILL_NOTE, isVimUnitId } from "@/features/vim/notes";
import { db } from "@/store/db";
import type { Progress } from "@/store/progress";
import { NO_VIM, type VimTotals } from "./totals";

/**
 * Loads how far the learner is in the Vim course. The list of its commands is a
 * file of its own, fetched only for those who have begun with Vim. Never
 * rejects: what cannot be loaded is not claimed, and the badges for typing do not
 * wait for it. A badge missed that way is given at the next look (`syncBadges`).
 */
export async function loadVim(units: Progress["units"]): Promise<VimTotals> {
  try {
    const rows = await db().kv.where("key").startsWith(SKILL_NOTE).toArray();
    if (rows.length === 0 && !Object.keys(units).some(isVimUnitId)) return NO_VIM;
    const { vimFacts } = await import("./vimFacts");
    return vimFacts(units, rows.map((row) => row.value));
  } catch {
    return NO_VIM;
  }
}
