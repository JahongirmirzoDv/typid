/**
 * "I know some Vim": where to begin the course. Twelve small edits, in the order of the course. What was done well
 * shows a stage; the course opens at the first stage that was not shown. It marks commands as met, so that they come
 * up in the reviews, and gives no stars and finishes no unit: those come from the checks. Pure.
 */
import { skillsUsed } from "@/content/vim/match";
import type { VimStageId, VimUnitMeta } from "@/content/vim/types";
import { VIM_STAGES, vimUnitsOfStage } from "@/content/vim/units";
import { keyCost, parOf, rate } from "@/engine/vim/task";
import type { VimTry } from "../types";
import { PLACEMENT } from "./placementTasks";

export interface PlacementAnswer {
  /** Done alone, at par or near it. */
  shown: boolean;
  /** The commands it was done with. */
  used: readonly string[];
}

/** So many tasks missed one after another end it. */
export const MISSES_TO_STOP = 2;

export function answerOf(t: VimTry): PlacementAnswer {
  const shown = t.reached && t.proved && !t.helped && rate(keyCost(t.task, t.keys), parOf(t.task)) !== "long";
  return { shown, used: shown ? [...skillsUsed(t.events)] : [] };
}

export function isOver(answers: readonly PlacementAnswer[]): boolean {
  return answers.length >= PLACEMENT.length || (answers.length >= MISSES_TO_STOP && answers.slice(-MISSES_TO_STOP).every((a) => !a.shown));
}

/** The stages whose task was done, in course order. */
export function stagesShown(answers: readonly PlacementAnswer[]): VimStageId[] {
  return answers.flatMap((a, i) => (a.shown ? PLACEMENT[i].stages : []));
}

export interface Placement {
  stages: VimStageId[];
  /** Ids of the commands that are met now, in course order. */
  met: string[];
  /** Where the course opens. */
  unit: VimUnitMeta;
}

export function placementOf(answers: readonly PlacementAnswer[]): Placement {
  const stages = stagesShown(answers);
  // The last stage has no task: it is where somebody goes who can do all the others.
  const at = VIM_STAGES.findIndex((s) => !stages.includes(s.id));
  const before = VIM_STAGES.slice(0, at).flatMap((s) => vimUnitsOfStage(s.id).flatMap((u) => u.teaches));
  const used = new Set(answers.flatMap((a) => a.used));
  const later = VIM_STAGES.slice(at).flatMap((s) => vimUnitsOfStage(s.id).flatMap((u) => u.teaches)).filter((id) => used.has(id));
  return { stages, met: stages.length > 0 ? [...before, ...later] : [], unit: vimUnitsOfStage(VIM_STAGES[at].id)[0] };
}
