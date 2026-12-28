/**
 * The recap at the end of the daily session, in numbers and words. Pure, so
 * every sentence a learner can see is checked by a test.
 */
import type { KeyKnowledge } from "@/engine/mastery";
import { dayDiff, goalProgress } from "@/engine/motivation";
import { dayKey } from "@/engine/review";
import { lostStreak } from "@/features/motivation/statusText";
import type { PlanUnit, ReviewProgress } from "./plan";
import { reviewTally } from "./review";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * How many keys will be waiting in tomorrow's session: everything due by the
 * end of tomorrow, in the learner's own calendar (`dayOf` is `localDay`; left
 * out, days are UTC days). Keys missed today are among them.
 */
export function dueByTomorrow(list: readonly KeyKnowledge[], now: number, dayOf: (at: number) => string = (at) => dayKey(at)): number {
  const today = dayOf(now);
  return list.filter((k) => dayDiff(today, dayOf(k.review.due)) <= 1).length;
}

/**
 * Where "Keep practising" leads. The practice pages are made of letters, so
 * before the first one is learned it opens the next unit, and a note says so.
 */
export function goOn(knownKeys: readonly string[], nextUnit: PlanUnit | null): { href: string; note: string | null } {
  if (!nextUnit || knownKeys.some((key) => /^[a-z]$/.test(key))) return { href: "/practice/", note: null };
  return { href: `/learn/${nextUnit.id}/`, note: `Keep practising opens the next unit: ${nextUnit.title}.` };
}

export interface RecapInput {
  /** Time typed today, in milliseconds (the day's row in the days table). */
  activeMs: number;
  /** The daily goal, in minutes. */
  goalMinutes: number;
  /** Today's review round; null when there was none. */
  review: ReviewProgress | null;
  /** True when the review part was skipped today. */
  reviewSkipped?: boolean;
  lightsGained: number;
  /** The streak as it stands today. */
  streakDays: number;
  /** The longest streak there has been. */
  bestStreak?: number;
  /** Keys that will be due by the end of tomorrow. */
  dueTomorrow: number;
  /** The unit the course offers next; null when it is finished. */
  nextUnit: PlanUnit | null;
}

export interface RecapLines {
  /** Whole minutes typed today. */
  minutes: number;
  /** Share of the daily goal done, 0 to 1. */
  goalValue: number;
  goalMet: boolean;
  goal: string;
  reviewed: string;
  lights: string;
  streak: string;
  tomorrow: string;
}

function reviewedLine(review: ReviewProgress | null, skipped: boolean): string {
  const { reviewed, remembered, missed } = reviewTally(review);
  if (reviewed === 0) {
    return skipped ? "Reviews skipped today. The keys will be waiting tomorrow." : "No keys were due for review today.";
  }
  if (reviewed === 1) return missed.length === 0 ? "1 key reviewed and remembered." : "1 key reviewed. It will come back tomorrow.";
  if (missed.length === 0) return `${reviewed} keys reviewed, all remembered.`;
  return `${reviewed} keys reviewed, ${remembered} remembered. ${missed.length} will come back tomorrow.`;
}

export function recapLines(input: RecapInput): RecapLines {
  const minutes = Math.max(0, Math.floor(input.activeMs / 60_000));
  const goalValue = goalProgress(input.activeMs, input.goalMinutes);
  const goalMet = goalValue >= 1;
  const left = Math.max(1, Math.ceil(input.goalMinutes - input.activeMs / 60_000));

  let tomorrow =
    input.dueTomorrow > 0
      ? `Tomorrow: ${plural(input.dueTomorrow, "key")} will be due for review.`
      : "Tomorrow: no keys are due for review yet.";
  if (input.nextUnit) tomorrow += ` Next in the course: ${input.nextUnit.title}.`;

  return {
    minutes,
    goalValue,
    goalMet,
    goal: goalMet
      ? `${plural(minutes, "minute")} today. Daily goal of ${plural(input.goalMinutes, "minute")} reached.`
      : `${minutes} of ${plural(input.goalMinutes, "minute")} today. ${plural(left, "minute")} to go.`,
    reviewed: reviewedLine(input.review, input.reviewSkipped === true),
    lights:
      input.lightsGained > 0
        ? `${plural(input.lightsGained, "light")} gained today.`
        : "No new lights today. A light turns on when you get a key right on separate days.",
    streak:
      input.streakDays > 0
        ? `${input.streakDays}-day streak. Come back tomorrow to make it ${input.streakDays + 1}.`
        : input.bestStreak
          ? lostStreak(input.bestStreak)
          : "No streak yet. Type for a moment today to start one.",
    tomorrow,
  };
}
