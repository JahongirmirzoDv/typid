/** The steps of a unit as the player counts them. Pure. */
import { vimSkill } from "@/content/vim/skills";
import type { VimQuestion, VimSkill, VimStep, VimTask, VimUnit, VimUnitMeta } from "@/content/vim/types";
import { VIM_UNITS, vimUnitsOfStage } from "@/content/vim/units";
import type { VimDone } from "../scoring";

export type CheckItem = { kind: "task"; task: VimTask } | { kind: "question"; question: VimQuestion };

/** What a check asks for: that of a unit, or a new one from the pool. */
export interface CheckParts {
  tasks: readonly VimTask[];
  questions?: readonly VimQuestion[];
}

/** The tasks and questions of a check in one row, with the questions spread between the tasks. */
export function checkRow({ tasks, questions = [] }: CheckParts): CheckItem[] {
  const row: CheckItem[] = tasks.map((task) => ({ kind: "task", task }));
  questions.forEach((question, i) => {
    // Those already put in have moved the later places on.
    const after = Math.round(((i + 1) * tasks.length) / (questions.length + 1));
    row.splice(after + i, 0, { kind: "question", question });
  });
  return row;
}

/** What each entry of a step is about, in order. */
function kindsOf(step: VimStep): VimDone["kind"][] {
  switch (step.kind) {
    case "do":
      return step.tasks.map(() => "task");
    case "ask":
      return step.questions.map(() => "question");
    case "job":
      return step.job.notes.map(() => "task");
    case "check":
      return checkRow(step).map((item) => item.kind);
    default:
      return ["step"];
  }
}

/** How many entries a step has once it is finished: one for each task, question and note, or one for all of it. */
export function entriesOf(step: VimStep): number {
  return kindsOf(step).length;
}

/** The entries of a step that is left before its end. What was not done counts as skipped; reading and watching is nobody's duty. */
export function restSkipped(step: VimStep, done: readonly VimDone[]): VimDone[] {
  const rest = kindsOf(step).slice(done.length);
  return [...done, ...rest.filter((kind) => kind !== "step").map((kind) => ({ kind, finished: false, right: false, ms: 0 }))];
}

/** Right, then finished, then skipped. */
const worth = (entry: VimDone | undefined) => (entry?.right ? 2 : entry?.finished ? 1 : 0);

/**
 * Puts entry `n` of a step into what was done of it. A step may be done a second time: the better of the two goes
 * counts, and what comes after it stays as it was.
 */
export function withEntry(done: readonly VimDone[], n: number, entry: VimDone): VimDone[] {
  const kept = worth(done[n]) > worth(entry) ? done[n] : entry;
  return [...done.slice(0, n), kept, ...done.slice(n + 1)];
}

/** Everything that was done in a unit, step by step. */
export function allDone(steps: readonly Pick<VimStep, "id">[], done: Readonly<Record<string, readonly VimDone[]>>): VimDone[] {
  return steps.flatMap((step) => done[step.id] ?? []);
}

/** The commands a unit is about. The check of a stage is about all of its stage. */
export function ownSkills(unit: Pick<VimUnitMeta, "kind" | "stage" | "teaches">): readonly string[] {
  return unit.kind === "checkpoint" ? vimUnitsOfStage(unit.stage).flatMap((u) => u.teaches) : unit.teaches;
}

export interface Need {
  unit: VimUnitMeta;
  skills: VimSkill[];
}

/** The commands from earlier units that the tasks of this one use and the learner has not met, by the unit that teaches them. `placed`: stages that are known. */
export function needsFrom(unit: VimUnit, met: ReadonlySet<string>, placed: Iterable<string>): Need[] {
  const known = new Set(placed);
  const tasks = unit.steps.flatMap((step): readonly { skills: readonly string[] }[] => (step.kind === "do" || step.kind === "check" ? step.tasks : step.kind === "job" ? step.job.notes : []));
  const used = new Set(tasks.flatMap((task) => task.skills));
  return VIM_UNITS.slice(0, unit.number - 1).flatMap((from) => {
    const skills = known.has(from.stage) ? [] : from.teaches.filter((id) => used.has(id) && !met.has(id)).map((id) => vimSkill(id)!);
    return skills.length > 0 ? [{ unit: from, skills }] : [];
  });
}

/**
 * Whether step `index` holds the mixed tasks right before the check, for a learner who had everything before it right
 * the first time: they need no more practice.
 */
export function readyForCheck(steps: readonly VimStep[], index: number, done: Readonly<Record<string, readonly VimDone[]>>): boolean {
  const step = steps[index];
  if (index === 0 || step.kind !== "do" || step.hint !== "unaided" || steps[index + 1]?.kind !== "check") return false;
  return steps.slice(0, index).every((s) => (done[s.id]?.length ?? 0) >= entriesOf(s) && done[s.id].every((d) => d.right));
}
