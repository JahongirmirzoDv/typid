// What the lessons import. The review page for /dev/editor/ (EditorDevPage.tsx, with its sample
// tasks in samples.ts) is left out on purpose: a script holds every file its imports reach, so
// naming it here would send the review page's text to every learner. That page imports it directly.
export { EditorExercise, type EditorExerciseProps, type EditorExerciseResult } from "./EditorExercise";
export {
  describeMarked,
  matchesGoal,
  parseMarked,
  progressToGoal,
  splitMarked,
  type EditorState,
  type GoalProgress,
  type MarkedParts,
} from "./marked";
export { describeKeys, formatChords, formatKeys, isMacPlatform, resolveIsMac, tabIsTaught } from "./keys";
export { Keycap, KeyRow } from "./Keycaps";
