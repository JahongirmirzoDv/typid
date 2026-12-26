/**
 * Where the stats page sends the learner. Kept in one place so the practice
 * hub's mode ids can be matched here if they turn out to differ.
 */
export const LINKS = {
  test: "/",
  learn: "/learn/",
  practice: "/practice/",
  trainer: "/trainer/",
  /** The practice mode that drills the learner's slowest letter pairs. */
  slowPairs: "/practice/slow-pairs/",
  /** The practice mode that drills the learner's most-missed words. */
  missedWords: "/practice/missed-words/",
  /** The accuracy mode in which every mistake has to be fixed before going on. */
  mustCorrect: "/practice/must-correct/",
  settings: "/settings/",
} as const;
