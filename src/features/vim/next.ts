/**
 * The unit that "Continue" opens for a learner who may have begun in the middle. The placement writes no units and
 * no stars, only which stages it found known (`vim.placed`). Commands that were met say nothing about it: lessons
 * and their questions write those too. Pure.
 */
import type { VimUnitMeta } from "@/content/vim/types";
import { VIM_UNITS, unitsFor } from "@/content/vim/units";

/** Units that are still to do: those that count and are not finished, without the stages that are known, by their check or by the placement. */
function openUnits(completed: ReadonlySet<string>, placed: Iterable<string>): VimUnitMeta[] {
  const known = new Set<string>(placed);
  for (const u of VIM_UNITS) if (u.kind === "checkpoint" && completed.has(u.id)) known.add(u.stage);
  return unitsFor(completed).filter((u) => !completed.has(u.id) && !known.has(u.stage));
}

/** The first unit that is still to do. Null at the end of the course. */
export function nextUnitFor(completed: ReadonlySet<string>, placed: Iterable<string>): VimUnitMeta | null {
  return openUnits(completed, placed)[0] ?? null;
}

/** Where to go on after a unit: the next one that is still to do, then what was left out before it. */
export function unitAfter(unitId: string, completed: ReadonlySet<string>, placed: Iterable<string>): VimUnitMeta | null {
  const at = VIM_UNITS.findIndex((u) => u.id === unitId);
  const open = openUnits(completed, placed);
  return open.find((u) => VIM_UNITS.indexOf(u) > at) ?? open[0] ?? null;
}
