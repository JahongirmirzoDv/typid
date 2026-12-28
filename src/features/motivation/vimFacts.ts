import { lightsOf, vimSkill } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { isLearned, readVimKnowledge } from "@/engine/vimSkill";
import type { Progress } from "@/store/progress";
import type { VimTotals } from "./totals";

const CHECKS = VIM_UNITS.filter((u) => u.kind === "checkpoint").length;

/**
 * How far a learner is in the Vim course, as the badges need it. `notes` are the
 * stored values of their commands; one that is damaged is passed over. Pure.
 */
export function vimFacts(units: Progress["units"], notes: readonly unknown[]): VimTotals {
  const passed = VIM_UNITS.filter((u) => units[u.id]?.checkPassed === true);
  const checks = passed.filter((u) => u.kind === "checkpoint").length;
  const learned = notes.filter((value) => {
    const note = readVimKnowledge(value);
    const skill = note && vimSkill(note.id);
    return skill ? isLearned(note, lightsOf(skill)) : false;
  });
  return { units: passed.length, checks, allChecks: checks === CHECKS, commands: learned.length, exam: passed.some((u) => u.kind === "exam") };
}
