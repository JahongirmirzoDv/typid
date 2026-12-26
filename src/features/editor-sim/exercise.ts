/** Where a learner is in a list of editor tasks. Pure; the component keeps one of these in state. */
export interface ExerciseProgress {
  /** The task on screen, 0-based. Stays on the last task once done. */
  index: number;
  /** Tasks solved so far. A skipped task is not counted. */
  completed: number;
  total: number;
  done: boolean;
}

export function startExercise(total: number): ExerciseProgress {
  return { index: 0, completed: 0, total, done: total <= 0 };
}

/** Leaves the current task, counting it when it was solved, and moves to the next one or finishes. */
export function advance(p: ExerciseProgress, solved: boolean): ExerciseProgress {
  if (p.done) return p;
  const completed = p.completed + (solved ? 1 : 0);
  const last = p.index >= p.total - 1;
  return { index: last ? p.index : p.index + 1, completed, total: p.total, done: last };
}

const MIN_ROWS = 3;
const MAX_ROWS = 10;

/** Rows for the practice box: room for the longer of start and goal, plus one spare line. */
export function rowsFor(start: string, goal: string): number {
  const lines = (s: string) => s.split("\n").length;
  return Math.min(MAX_ROWS, Math.max(MIN_ROWS, Math.max(lines(start), lines(goal)) + 1));
}
