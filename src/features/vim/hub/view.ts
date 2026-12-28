/** What the hub shows of a learner's commands and habits. Pure. */
import { vimHabit, type VimHabit } from "@/content/vim/habits";
import { VIM_SKILLS, lightsOf } from "@/content/vim/skills";
import type { VimSkill, VimStage } from "@/content/vim/types";
import { VIM_STAGES, VIM_UNITS, vimUnitsOfStage } from "@/content/vim/units";
import type { VimKnowledge } from "@/engine/vimSkill";
import type { VimHabitNote } from "../notes";

type Known = Readonly<Record<string, VimKnowledge>>;

/** How many lights of a command are on, of those it can earn. */
export function litOf(skill: VimSkill, note: VimKnowledge | undefined): { on: number; of: number } {
  const lights = lightsOf(skill);
  return { on: note ? lights.filter((light) => note[light].lit).length : 0, of: lights.length };
}

export interface CommandLights {
  skill: VimSkill;
  met: boolean;
  on: number;
  of: number;
}

export interface StageLights {
  stage: VimStage;
  commands: CommandLights[];
  met: number;
  /** With every light on. */
  learned: number;
}

const BY_ID = new Map(VIM_SKILLS.map((s) => [s.id, s]));

export function lightsByStage(known: Known): StageLights[] {
  return VIM_STAGES.map((stage) => {
    const commands = vimUnitsOfStage(stage.id)
      .flatMap((u) => u.teaches)
      .map((id) => {
        const skill = BY_ID.get(id)!;
        return { skill, met: known[id] !== undefined, ...litOf(skill, known[id]) };
      });
    return { stage, commands, met: commands.filter((c) => c.met).length, learned: commands.filter((c) => c.on === c.of).length };
  });
}

/** Said under the number of learned commands: after two stages it may still be 0. */
export const HOW_LIGHTS_GO_ON = "A light goes on when you get the command right on two or three different days. So come back tomorrow.";

/** Whether a command is due that the plan for today has no place for. `dayOf`: the learner's calendar day of an instant. */
export function moreIsDue(known: Known, today: string, dayOf: (at: number) => string): boolean {
  return Object.values(known).some((k) => BY_ID.has(k.id) && dayOf(k.review.due) <= today);
}

/** What the units take from the first one to this one, in minutes. */
export function minutesUpTo(unitId: string): number {
  const last = VIM_UNITS.findIndex((u) => u.id === unitId);
  return VIM_UNITS.slice(0, last + 1).reduce((sum, u) => sum + u.minutes, 0);
}

/** "1 hour", "14 hours" */
export function inHours(minutes: number): string {
  const hours = Math.max(1, Math.round(minutes / 60));
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

/** Seen less often, it was a slip. */
const SEEN_OFTEN = 2;

/** The slow way to work on: seen most often, less the times the short way was taken when asked. Null when there is none. */
export function habitToDrop(habits: Readonly<Record<string, VimHabitNote>>, met: ReadonlySet<string>): VimHabit | null {
  const open = Object.values(habits)
    .filter((h) => h.n >= SEEN_OFTEN && h.n > h.fixed && vimHabit(h.id)?.skills.some((id) => met.has(id)))
    .sort((a, b) => b.n - b.fixed - (a.n - a.fixed) || b.last - a.last);
  return open.length > 0 ? (vimHabit(open[0].id) ?? null) : null;
}
