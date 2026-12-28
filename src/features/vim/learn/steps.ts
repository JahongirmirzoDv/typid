/** The steps of a unit as the player counts them. Pure. */
import type { VimQuestion, VimStep, VimTask, VimUnitMeta } from "@/content/vim/types";
import { vimUnitsOfStage } from "@/content/vim/units";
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

/**
 * Puts entry `n` of a step into what was done of it. A step may be done a second time: what was right stays right when
 * the learner skips it then, and what comes after it stays as it was.
 */
export function withEntry(done: readonly VimDone[], n: number, entry: VimDone): VimDone[] {
  const kept = done[n]?.right && !entry.right ? done[n] : entry;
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
