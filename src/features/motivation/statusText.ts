/**
 * The numbers and words of the header's streak, daily goal and level. Pure,
 * so every sentence a learner can see is checked by a test.
 */
import { goalProgress, levelFor, liveStreak, type Streak } from "@/engine/motivation";

export interface StatusInput {
  streak: Streak;
  /** Today's local day, "YYYY-MM-DD". */
  today: string;
  /** Time typed today, in milliseconds. */
  activeMs: number;
  goalMinutes: number;
  xp: number;
}

export interface StatusView {
  /** The streak as it stands today: 0 once it has been lost. */
  streakDays: number;
  practisedToday: boolean;
  streakLabel: string;
  streakTip: string;
  /** Share of the daily goal done, 0 to 1. */
  goalValue: number;
  goalMet: boolean;
  /** Whole minutes typed today. */
  minutesDone: number;
  goalLabel: string;
  goalTip: string;
  level: number;
  levelLabel: string;
  levelTip: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** For someone whose streak is lost. `best` is their longest one, in days. */
export const lostStreak = (best: number) => `Your best is ${plural(best, "day")}. Practise today to start a new one.`;

export function statusView({ streak, today, activeMs, goalMinutes, xp }: StatusInput): StatusView {
  const streakDays = liveStreak(streak, today);
  const practisedToday = streakDays > 0 && streak.lastDay === today;
  // After a lost streak "yet" would not be true, and the best one is something to be proud of.
  const lost = streakDays === 0 && streak.best > 0;
  let streakTip = lost ? lostStreak(streak.best) : "Practise today to start a streak.";
  if (streakDays > 0) {
    streakTip = `${plural(streakDays, "day")} in a row. ${
      practisedToday ? `Come back tomorrow to make it ${streakDays + 1}.` : "Practise today to keep it going."
    }`;
    if (streak.freezes > 0) {
      streakTip += ` ${plural(streak.freezes, "freeze")} saved: ${streak.freezes === 1 ? "it" : "each"} covers one missed day.`;
    }
  }

  const goalValue = goalProgress(activeMs, goalMinutes);
  const goalMet = goalValue >= 1;
  const minutesDone = Math.max(0, Math.floor(activeMs / 60_000));
  const minutesLeft = Math.max(1, Math.ceil(goalMinutes - activeMs / 60_000));
  const ofGoal = `${minutesDone} of ${plural(goalMinutes, "minute")}`;

  const { level, into, needed } = levelFor(xp);

  return {
    streakDays,
    practisedToday,
    streakLabel: streakDays > 0 ? `${streakDays}-day streak` : lost ? "No streak at the moment" : "No streak yet",
    streakTip,
    goalValue,
    goalMet,
    minutesDone,
    goalLabel: goalMet ? `Daily goal reached: ${ofGoal}` : `Daily goal: ${ofGoal}`,
    goalTip: goalMet
      ? `Daily goal reached. ${plural(minutesDone, "minute")} today.`
      : `${ofGoal} today. ${plural(minutesLeft, "minute")} to go.`,
    level,
    levelLabel: `Level ${level}`,
    levelTip: `Level ${level}. ${needed - into} XP to level ${level + 1}.`,
  };
}
