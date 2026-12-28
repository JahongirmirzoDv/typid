/**
 * Which tasks each practice mode wants, and which unit opens it (docs/VIM.md, "Practice"). Pure, and without the tasks
 * themselves: those are in the pools, one chunk for each stage.
 */
import { VIM_STAGES, VIM_UNITS, unitOfSkill } from "@/content/vim/units";
import type { VimStageId, VimTask, VimUnitMeta } from "@/content/vim/types";
import { parseMarked } from "@/engine/vim/marked";
import type { VimModeId } from "./catalog";

/** What somebody practises who has not met a command yet. */
export const FIRST_STAGES: readonly VimStageId[] = ["start", "move"];

/** The twelve holes of "Fewest keys", the easiest first. Best counts are stored under them: never reuse one. */
export const GOLF_HOLES: readonly string[] = [
  "master-golf-town-names",
  "master-golf-only-the-words",
  "master-golf-my-part",
  "master-golf-one-line",
  "master-golf-prices-up",
  "master-golf-sing-twice",
  "master-golf-family-names",
  "master-golf-private-numbers",
  "master-golf-time-first",
  "master-golf-who-cooks",
  "master-golf-newest-first",
  "master-golf-answers-first",
];

export interface ModeWants {
  /** The stages whose pools it takes tasks from. Null: every stage with a command the learner has met. */
  stages: readonly VimStageId[] | null;
  fits(task: VimTask): boolean;
  /** Tasks to take more often than the others. */
  prefers?(task: VimTask): boolean;
  /**
   * The round is about one thing: whoever uses its command did not choose it. Two tasks in a row may then be about it,
   * and are mixed by the command that goes with it.
   */
  about: string | null;
  oneThing: boolean;
  /** The command that opens the mode, or null when it is open to everybody. */
  opens: string | null;
}

const textOf = (marked: string) => parseMarked(marked).lines.join("\n");
const isGolf = (task: VimTask) => task.id !== undefined && GOLF_HOLES.includes(task.id);
/** Get from one text to another, and nothing else. */
const isPlainEdit = (task: VimTask) =>
  !task.before && !task.mode && !task.quit && !task.saved && !task.uses && !task.proof && task.top === undefined && !task.registers && textOf(task.start) !== textOf(task.goal);

const TROUBLE = ["esc", "cancel", "undo", "redo"];
const none = { stages: [], fits: () => false, about: null, oneThing: false } as const;

export const MODE_WANTS: Readonly<Record<VimModeId, ModeWants>> = {
  review: { stages: null, fits: (t) => !isGolf(t), about: null, oneThing: false, opens: "insert" },
  hop: { ...none, opens: "word-forward" },
  edit: { stages: null, fits: (t) => isPlainEdit(t) && !isGolf(t), about: null, oneThing: false, opens: "change-word" },
  say: { ...none, opens: "delete-char" },
  predict: { ...none, opens: "delete-char" },
  slow: { ...none, opens: "word-forward" },
  dot: { stages: null, fits: (t) => t.skills.includes("dot") && !isGolf(t), about: "dot", oneThing: true, opens: "dot" },
  rescue: { stages: ["start"], fits: (t) => t.before !== undefined && t.skills.some((id) => TROUBLE.includes(id)), about: null, oneThing: true, opens: "cancel" },
  macro: { stages: ["macros"], fits: () => true, prefers: (t) => t.proof !== undefined, about: "record", oneThing: true, opens: "record" },
  lines: { stages: ["ex"], fits: () => true, prefers: (t) => t.proof !== undefined, about: null, oneThing: true, opens: "substitute" },
  job: { ...none, opens: "count-operator" },
  golf: { stages: ["master"], fits: isGolf, about: null, oneThing: false, opens: "substitute-all" },
  daily: { ...none, opens: null },
  free: { ...none, opens: null },
};

/** The tasks of these pools that a mode can use. Golf holes come in their own order. */
export function wantedTasks(mode: VimModeId, tasks: readonly VimTask[]): VimTask[] {
  const fitting = tasks.filter((t) => MODE_WANTS[mode].fits(t));
  return mode === "golf" ? fitting.sort((a, b) => GOLF_HOLES.indexOf(a.id!) - GOLF_HOLES.indexOf(b.id!)) : fitting;
}

/** The pools to load for a round. */
export function stagesFor(mode: VimModeId, met: ReadonlySet<string>): VimStageId[] {
  const { stages } = MODE_WANTS[mode];
  return [...(stages ?? stagesMet(met))];
}

/** The stages with a command that was met, in course order; the first two for somebody new. */
export function stagesMet(met: ReadonlySet<string>): readonly VimStageId[] {
  const known = new Set(VIM_UNITS.filter((u) => u.teaches.some((id) => met.has(id))).map((u) => u.stage));
  return known.size === 0 ? FIRST_STAGES : VIM_STAGES.map((s) => s.id).filter((id) => known.has(id));
}

/** The commands a round may ask for: those that were met, or those of the first two stages. */
export function usableSkills(met: ReadonlySet<string>): ReadonlySet<string> {
  return met.size > 0 ? met : new Set(VIM_UNITS.filter((u) => FIRST_STAGES.includes(u.stage)).flatMap((u) => u.teaches));
}

export function isOpen(mode: VimModeId, met: ReadonlySet<string>): boolean {
  const { opens } = MODE_WANTS[mode];
  return opens === null || met.has(opens);
}

/** The unit after which a mode makes sense. */
export function unitThatOpens(mode: VimModeId): VimUnitMeta | undefined {
  const { opens } = MODE_WANTS[mode];
  return opens === null ? undefined : unitOfSkill(opens);
}

export interface HubGroup {
  id: string;
  title: string;
  about: string;
  modes: readonly VimModeId[];
}

export const HUB_GROUPS: readonly HubGroup[] = [
  { id: "drills", title: "Short drills", about: "One thing at a time, until your fingers know it.", modes: ["hop", "say", "predict", "slow", "dot", "rescue"] },
  { id: "edits", title: "Find your own way", about: "You see what to reach. Which keys you take is up to you.", modes: ["edit", "lines", "macro", "job", "golf", "free"] },
  { id: "daily", title: "A little every day", about: "A few minutes a day help more than an hour once a week.", modes: ["review", "daily"] },
];
