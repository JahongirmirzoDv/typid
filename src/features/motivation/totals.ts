/**
 * The running totals that badges are judged on.
 *
 * Reading every saved result after each run would get slower the more someone
 * practises, so the totals are kept as one small record and each finished run
 * is folded into it. If the record is ever missing it is counted again from
 * the saved results. Everything here is pure; `award.ts` does the storing.
 */
import {
  ACCURATE_RUN_ABOVE,
  BADGE_TEST_MIN_SECONDS,
  type BadgeContext,
} from "@/content/achievements";
import type { StageId } from "@/content/curriculum/types";
import { PRINTABLE } from "@/content/types";
import { countGoalDays } from "@/engine/motivation";
import type { RunKind } from "@/store/db";

export const TOTALS_VERSION = 1;

const KINDS: readonly RunKind[] = ["test", "lesson", "practice", "recall", "game", "vim"];

export interface Totals {
  v: number;
  /** Finished runs and rounds, by section. */
  runs: Record<RunKind, number>;
  /** Fastest test that counts for badges, in WPM. */
  bestTestWpm: number;
  /** Most accurate test that counts for badges, 0 to 100. */
  bestTestAccuracy: number;
  /** Counting tests in a row above 95% accuracy, up to the latest one. */
  accurateRun: number;
  /** The longest such run so far. */
  bestAccurateRun: number;
  /** Rounds finished per game id. */
  games: Record<string, number>;
  /** True once a "Fill the keyboard" round ended with every key placed. */
  keyboardFilled: boolean;
}

export const EMPTY_TOTALS: Totals = {
  v: TOTALS_VERSION,
  runs: { test: 0, lesson: 0, practice: 0, recall: 0, game: 0, vim: 0 },
  bestTestWpm: 0,
  bestTestAccuracy: 0,
  accurateRun: 0,
  bestAccurateRun: 0,
  games: {},
  keyboardFilled: false,
};

/** The few things about a finished run that the totals need. */
export interface RunFact {
  kind: RunKind;
  /** What was run: "time-30", a lesson step id, a recall exercise, a game id, a Vim unit. */
  mode: string;
  wpm: number;
  /** 0 to 100. */
  accuracy: number;
  durationMs: number;
  failed: boolean;
}

/** A timed test may stop a few milliseconds before its last second is over. */
const TEST_MIN_MS = BADGE_TEST_MIN_SECONDS * 1000 - 500;

/**
 * True for a run that counts towards speed and accuracy badges: a finished
 * test of 15 seconds or more on text the site chose. Free typing ("zen") and
 * the learner's own text ("custom") are left out, because any speed can be
 * reached on a text made for it.
 */
export function countsForBadges(run: RunFact): boolean {
  if (run.kind !== "test" || run.failed) return false;
  if (run.mode === "zen" || run.mode === "custom") return false;
  return run.durationMs >= TEST_MIN_MS;
}

/** True when `mode` names the recall exercise "Fill the keyboard". */
export function isFillRound(mode: string): boolean {
  return /(^|[^a-z0-9])fill$/i.test(mode);
}

/**
 * The game a run belongs to. Scores are saved under the game's own id
 * ("climber"); a run may carry a section prefix ("game-climber"), which is
 * dropped so one game is never counted as two.
 */
export function gameId(mode: string): string {
  return mode.replace(/^games?[^a-z0-9]/i, "");
}

/** The totals after one more finished run. */
export function foldRun(totals: Totals, run: RunFact): Totals {
  const next: Totals = { ...totals, runs: { ...totals.runs, [run.kind]: totals.runs[run.kind] + 1 } };

  if (countsForBadges(run)) {
    next.bestTestWpm = Math.max(totals.bestTestWpm, run.wpm);
    next.bestTestAccuracy = Math.max(totals.bestTestAccuracy, run.accuracy);
    next.accurateRun = run.accuracy > ACCURATE_RUN_ABOVE ? totals.accurateRun + 1 : 0;
    next.bestAccurateRun = Math.max(totals.bestAccurateRun, next.accurateRun);
  }
  if (run.kind === "game") {
    const game = gameId(run.mode);
    next.games = { ...totals.games, [game]: (totals.games[game] ?? 0) + 1 };
  }
  if (run.kind === "recall" && isFillRound(run.mode) && !run.failed && run.accuracy >= 100) {
    next.keyboardFilled = true;
  }
  return next;
}

/** Totals counted from scratch. `runs` must be oldest first. */
export function totalsFromRuns(runs: readonly RunFact[]): Totals {
  return runs.reduce(foldRun, EMPTY_TOTALS);
}

const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/**
 * Checks totals read back from storage. Returns `null` when they are missing
 * or from another version, which tells the caller to count them again.
 */
export function sanitizeTotals(value: unknown): Totals | null {
  if (typeof value !== "object" || value === null) return null;
  const src = value as Record<string, unknown>;
  if (src.v !== TOTALS_VERSION) return null;
  if (typeof src.runs !== "object" || src.runs === null) return null;

  const runsIn = src.runs as Record<string, unknown>;
  const runs = { ...EMPTY_TOTALS.runs };
  for (const kind of KINDS) runs[kind] = count(runsIn[kind]);

  const games: Record<string, number> = {};
  if (typeof src.games === "object" && src.games !== null) {
    for (const [game, n] of Object.entries(src.games)) if (count(n) > 0) games[game] = count(n);
  }

  return {
    v: TOTALS_VERSION,
    runs,
    bestTestWpm: count(src.bestTestWpm),
    bestTestAccuracy: count(src.bestTestAccuracy),
    accurateRun: count(src.accurateRun),
    bestAccurateRun: count(src.bestAccurateRun),
    games,
    keyboardFilled: src.keyboardFilled === true,
  };
}

/** How far the learner is through the course, as badges need it. */
export interface CourseTotals {
  unitsCompleted: number;
  stagesCompleted: readonly StageId[];
  coreComplete: boolean;
  courseComplete: boolean;
}

/** How far the learner is in the Vim course, as badges need it. It is never part of `CourseTotals`. */
export interface VimTotals {
  /** Vim units finished, stage checks included. */
  units: number;
  /** Stage checks passed. */
  checks: number;
  /** True when the check of every stage that has one is passed. */
  allChecks: boolean;
  /** Commands with every light they can earn. */
  commands: number;
  /** True once the Vim exam is passed. */
  exam: boolean;
}

export const NO_VIM: VimTotals = { units: 0, checks: 0, allChecks: false, commands: 0, exam: false };

/** Everything a badge check draws on, gathered from the stores. */
export interface ContextParts {
  totals: Totals;
  /** Every day with practice. */
  days: readonly { activeMs: number }[];
  goalMinutes: number;
  /** The longest streak so far. */
  bestStreak: number;
  /** Lessons marked done in the saved course progress. */
  lessonsDone: number;
  course: CourseTotals;
  /** Keys that have all three lights, as stored: characters and special-key codes. */
  learnedKeys: readonly string[];
  /** The characters on the 8 home keys of the learner's layout. */
  homeChars: readonly string[];
  /** Saved game scores. */
  scores: readonly { game: string; score: number }[];
  vim: VimTotals;
}

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/** Turns what is stored into the totals the badge rules read. */
export function buildContext(p: ContextParts): BadgeContext {
  const learned = new Set(p.learnedKeys);
  const among = (chars: Iterable<string>) => {
    let n = 0;
    for (const ch of new Set(chars)) if (learned.has(ch)) n++;
    return n;
  };

  const bestScores: Record<string, number> = {};
  for (const game of Object.keys(p.totals.games)) bestScores[game] = 0;
  for (const s of p.scores) bestScores[s.game] = Math.max(bestScores[s.game] ?? 0, s.score);

  let activeMs = 0;
  for (const d of p.days) activeMs += d.activeMs;

  return {
    bestTestWpm: p.totals.bestTestWpm,
    bestTestAccuracy: p.totals.bestTestAccuracy,
    accurateTestRun: p.totals.bestAccurateRun,
    testsTaken: p.totals.runs.test,
    totalMinutes: activeMs / 60_000,
    streak: p.bestStreak,
    goalsMet: countGoalDays(p.days, p.goalMinutes),
    lessonsCompleted: Math.max(p.lessonsDone, p.totals.runs.lesson),
    unitsCompleted: p.course.unitsCompleted,
    stagesCompleted: p.course.stagesCompleted,
    coreComplete: p.course.coreComplete,
    courseComplete: p.course.courseComplete,
    charsLearned: among(PRINTABLE),
    homeKeysLearned: among(p.homeChars),
    lettersLearned: among(LETTERS),
    recallRounds: p.totals.runs.recall,
    keyboardFilled: p.totals.keyboardFilled,
    practiceRuns: p.totals.runs.practice,
    gamesPlayed: Math.max(p.totals.runs.game, p.scores.length),
    bestScores,
    vimUnits: p.vim.units,
    vimChecks: p.vim.checks,
    vimAllChecks: p.vim.allChecks,
    vimCommands: p.vim.commands,
    vimExam: p.vim.exam,
  };
}
