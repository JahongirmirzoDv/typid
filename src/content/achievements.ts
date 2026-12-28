/**
 * The badges a learner can earn, and the rule for each.
 *
 * A badge's `test` looks only at a `BadgeContext`: a handful of totals the app
 * keeps up to date. Nothing here reads the clock or storage, so every rule can
 * be checked with plain numbers. A badge, once earned, is never taken away;
 * that is the app's job (see `src/features/motivation/award.ts`).
 */
import type { StageId } from "@/content/curriculum/types";

export type BadgeGroup = "speed" | "accuracy" | "streaks" | "time" | "course" | "memory" | "explore" | "vim";

/** What the app knows about a learner when it checks for badges. */
export interface BadgeContext {
  /** Fastest test so far, in WPM. Only finished tests of 15 seconds or more count. */
  bestTestWpm: number;
  /** Most accurate such test so far, 0 to 100. */
  bestTestAccuracy: number;
  /** The longest run of such tests in a row above 95% accuracy. */
  accurateTestRun: number;
  /** Tests finished, of any length. */
  testsTaken: number;
  /** Minutes of practice in total. */
  totalMinutes: number;
  /** The longest streak so far, in days. */
  streak: number;
  /** Days on which the daily goal was reached. */
  goalsMet: number;
  /** Course lessons finished. */
  lessonsCompleted: number;
  /** Course units that count as learned (key check passed). */
  unitsCompleted: number;
  /** Stages with every unit learned. */
  stagesCompleted: readonly StageId[];
  /** True when every stage of the core path is completed. */
  coreComplete: boolean;
  /** True when every stage of the course is completed. */
  courseComplete: boolean;
  /** How many of the 94 characters have all three lights. */
  charsLearned: number;
  /** How many of the 8 home keys have all three lights. */
  homeKeysLearned: number;
  /** How many of the 26 letters have all three lights. */
  lettersLearned: number;
  /** Recall rounds finished. */
  recallRounds: number;
  /** True once a "Fill the keyboard" round ended with every letter placed. */
  keyboardFilled: boolean;
  /** Practice drills finished. */
  practiceRuns: number;
  /** Game rounds played. */
  gamesPlayed: number;
  /**
   * The highest score saved for each game that has been played, by game id.
   * (In a game won by the lowest time this is not the best one; the badges
   * only look at which games are here.)
   */
  bestScores: Readonly<Record<string, number>>;
  /** Units of the Vim course finished, its stage checks included. They are never part of `unitsCompleted`. */
  vimUnits: number;
  /** Stage checks of the Vim course passed. */
  vimChecks: number;
  /** True when the check of every Vim stage that has one is passed. */
  vimAllChecks: boolean;
  /** Vim commands with every light they can earn. */
  vimCommands: number;
  /** True once the Vim exam is passed. */
  vimExam: boolean;
}

export interface Badge {
  /** Stable id; progress is saved under it. */
  id: string;
  title: string;
  /** One sentence saying what earns it. */
  description: string;
  group: BadgeGroup;
  test(ctx: BadgeContext): boolean;
}

/** A learner who has not started: earns nothing. */
export const EMPTY_CONTEXT: BadgeContext = {
  bestTestWpm: 0,
  bestTestAccuracy: 0,
  accurateTestRun: 0,
  testsTaken: 0,
  totalMinutes: 0,
  streak: 0,
  goalsMet: 0,
  lessonsCompleted: 0,
  unitsCompleted: 0,
  stagesCompleted: [],
  coreComplete: false,
  courseComplete: false,
  charsLearned: 0,
  homeKeysLearned: 0,
  lettersLearned: 0,
  recallRounds: 0,
  keyboardFilled: false,
  practiceRuns: 0,
  gamesPlayed: 0,
  bestScores: {},
  vimUnits: 0,
  vimChecks: 0,
  vimAllChecks: false,
  vimCommands: 0,
  vimExam: false,
};

/** How many games the site has; the "every game" badge needs a score in each. */
export const GAME_COUNT = 5;
/** Characters a learner can learn: the 94 printable ones. */
export const CHAR_COUNT = 94;
export const HOME_KEY_COUNT = 8;
export const LETTER_COUNT = 26;
/** Vim commands to learn for the "Fluent in Vim" badge. */
export const VIM_COMMANDS = 25;
/** A test must last at least this long to count for speed and accuracy badges. */
export const BADGE_TEST_MIN_SECONDS = 15;
/** Tests in the accuracy run must be above this accuracy. */
export const ACCURATE_RUN_ABOVE = 95;

/** The groups, in the order the badges page shows them. */
export const BADGE_GROUPS: readonly { id: BadgeGroup; title: string; about: string }[] = [
  { id: "speed", title: "Speed", about: "Your fastest test of 15 seconds or more. Zen and custom text do not count." },
  { id: "accuracy", title: "Accuracy", about: "Clean tests of 15 seconds or more. Zen and custom text do not count." },
  { id: "streaks", title: "Streaks and daily goals", about: "Coming back day after day." },
  { id: "time", title: "Time", about: "All the minutes you have practised, added up." },
  { id: "course", title: "Course", about: "Stages you have completed." },
  { id: "memory", title: "Memory", about: "Keys you know by heart: all three lights lit." },
  { id: "explore", title: "Games and exploring", about: "Trying everything the site has." },
  { id: "vim", title: "Vim", about: "What you have done in the Vim course." },
];

const speed = (wpm: number, title: string): Badge => ({
  id: `speed-${wpm}`,
  title,
  description: `Reach ${wpm} WPM in a test.`,
  group: "speed",
  test: (c) => c.bestTestWpm >= wpm,
});

const streak = (days: number, title: string): Badge => ({
  id: `streak-${days}`,
  title,
  description: `Practise ${days} days in a row.`,
  group: "streaks",
  test: (c) => c.streak >= days,
});

const goal = (days: number, title: string): Badge => ({
  id: `goal-${days}`,
  title,
  description: days === 1 ? "Reach your daily goal." : `Reach your daily goal on ${days} days.`,
  group: "streaks",
  test: (c) => c.goalsMet >= days,
});

const time = (hours: number, title: string): Badge => ({
  id: `time-${hours}`,
  title,
  description: hours === 1 ? "Practise for 1 hour in total." : `Practise for ${hours} hours in total.`,
  group: "time",
  test: (c) => c.totalMinutes >= hours * 60,
});

const stage = (id: StageId, title: string, stageName: string): Badge => ({
  id: `stage-${id}`,
  title,
  description: `Complete the ${stageName} stage.`,
  group: "course",
  test: (c) => c.stagesCompleted.includes(id),
});

export const BADGES: readonly Badge[] = [
  speed(20, "Warming up"),
  speed(30, "Finding the rhythm"),
  speed(40, "Everyday typist"),
  speed(50, "Quick fingers"),
  speed(60, "A word a second"),
  speed(70, "Swift"),
  speed(80, "Fast lane"),
  speed(100, "Three digits"),
  speed(120, "Two words a second"),
  speed(150, "Lightning"),

  {
    id: "accuracy-98",
    title: "Sharp",
    description: "Finish a test with 98% accuracy or better.",
    group: "accuracy",
    test: (c) => c.bestTestAccuracy >= 98,
  },
  {
    id: "accuracy-100",
    title: "Flawless",
    description: "Finish a test without a single mistake.",
    group: "accuracy",
    test: (c) => c.bestTestAccuracy >= 100,
  },
  {
    id: "accuracy-run-10",
    title: "Steady hands",
    description: "Finish 10 tests in a row above 95% accuracy.",
    group: "accuracy",
    test: (c) => c.accurateTestRun >= 10,
  },

  streak(3, "Three in a row"),
  streak(7, "A full week"),
  streak(14, "Two weeks strong"),
  streak(30, "A month of practice"),
  streak(60, "Sixty days"),
  streak(100, "One hundred days"),
  goal(1, "Goal met"),
  goal(7, "Seven good days"),
  goal(30, "Thirty good days"),

  time(1, "First hour"),
  time(5, "Five hours in"),
  time(10, "Ten hours in"),
  time(25, "More than a whole day"),
  time(50, "Fifty hours in"),

  {
    id: "course-first-lesson",
    title: "First steps",
    description: "Finish your first lesson.",
    group: "course",
    test: (c) => c.lessonsCompleted >= 1 || c.unitsCompleted >= 1,
  },
  stage("keyboard", "Keyboard explorer", "Know your keyboard"),
  stage("home", "At home on the home row", "Home row"),
  stage("top", "Top row climber", "Top row"),
  stage("bottom", "Whole alphabet", "Bottom row"),
  stage("capitals", "Capital idea", "Capitals and punctuation"),
  stage("editing", "Careful editor", "Editing keys"),
  stage("fluency", "In the flow", "Fluency"),
  stage("numbers", "Number cruncher", "Numbers"),
  stage("symbols", "Symbol solver", "Symbols"),
  stage("code", "Code ready", "Code"),
  stage("numpad", "Number pad pro", "Number pad"),
  stage("mastery", "Master typist", "Mastery"),
  {
    id: "course-core",
    title: "Touch typist",
    description: "Complete the core path: every letter, capitals and punctuation.",
    group: "course",
    test: (c) => c.coreComplete,
  },
  {
    id: "course-all",
    title: "Graduate",
    description: "Complete every stage of the course.",
    group: "course",
    test: (c) => c.courseComplete,
  },

  {
    id: "memory-first",
    title: "Three lights",
    description: "Learn your first key: light Place, Finger and Fluency for it.",
    group: "memory",
    test: (c) => c.charsLearned >= 1,
  },
  {
    id: "memory-home",
    title: "Home keys by heart",
    description: "Light all three lights on each of the 8 home keys.",
    group: "memory",
    test: (c) => c.homeKeysLearned >= HOME_KEY_COUNT,
  },
  {
    id: "memory-letters",
    title: "Alphabet by heart",
    description: "Light all three lights on each of the 26 letters.",
    group: "memory",
    test: (c) => c.lettersLearned >= LETTER_COUNT,
  },
  {
    id: "memory-all",
    title: "The whole keyboard",
    description: "Light all three lights on each of the 94 characters.",
    group: "memory",
    test: (c) => c.charsLearned >= CHAR_COUNT,
  },
  {
    id: "memory-fill",
    title: "Blank keyboard, full memory",
    description: "Fill the whole keyboard from memory in a recall round.",
    group: "memory",
    test: (c) => c.keyboardFilled,
  },

  {
    id: "explore-game",
    title: "Game on",
    description: "Play a typing game.",
    group: "explore",
    test: (c) => c.gamesPlayed >= 1,
  },
  {
    id: "explore-all-games",
    title: "Arcade tour",
    description: "Play all 5 games.",
    group: "explore",
    test: (c) => Object.keys(c.bestScores).length >= GAME_COUNT,
  },
  {
    id: "explore-sections",
    title: "Tried it all",
    description: "Finish a test, a lesson, a practice drill, a recall round and a game.",
    group: "explore",
    test: (c) =>
      c.testsTaken >= 1 && c.lessonsCompleted >= 1 && c.practiceRuns >= 1 && c.recallRounds >= 1 && c.gamesPlayed >= 1,
  },

  {
    id: "vim-first-unit",
    title: "Hello, Vim",
    description: "Finish your first Vim unit.",
    group: "vim",
    test: (c) => c.vimUnits >= 1,
  },
  {
    id: "vim-first-check",
    title: "No help needed",
    description: "Pass your first stage check in the Vim course.",
    group: "vim",
    test: (c) => c.vimChecks >= 1,
  },
  {
    id: "vim-commands-25",
    title: "Fluent in Vim",
    description: `Learn ${VIM_COMMANDS} Vim commands: light every light they have.`,
    group: "vim",
    test: (c) => c.vimCommands >= VIM_COMMANDS,
  },
  {
    id: "vim-all-checks",
    title: "Check, check, check",
    description: "Pass all 13 stage checks of the Vim course.",
    group: "vim",
    test: (c) => c.vimAllChecks,
  },
  {
    id: "vim-exam",
    title: "Vim graduate",
    description: "Pass the Vim exam.",
    group: "vim",
    test: (c) => c.vimExam,
  },
];

export const BADGE_BY_ID: ReadonlyMap<string, Badge> = new Map(BADGES.map((b) => [b.id, b]));

/** Ids of every badge whose rule is met, in list order. */
export function earnedBadgeIds(ctx: BadgeContext): string[] {
  return BADGES.filter((b) => b.test(ctx)).map((b) => b.id);
}

/** Badges whose rule is met and that are not in `have` yet, in list order. */
export function newBadges(ctx: BadgeContext, have: Readonly<Record<string, number>>): Badge[] {
  return BADGES.filter((b) => !(b.id in have) && b.test(ctx));
}
