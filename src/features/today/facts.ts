/**
 * What the plan of a day is made from: how long the learner was away, what is
 * due, and what the course offers next. Read once, when the day is opened;
 * from then on the day's record holds the plan.
 */
import { UNIT_LIST } from "@/content/curriculum";
import { getLayout } from "@/content/layouts";
import type { LayoutId } from "@/content/types";
import { dayDiff } from "@/engine/motivation";
import { loadKnowledge } from "@/features/learn/knowledge";
import { courseCounts, knownKeys, nextUnit, type CourseUnit } from "@/features/learn/useCourse";
import { usualWpm } from "@/features/practice/history";
import { endOfDay, getDays, getPairStats, localDay, recentResults } from "@/store/db";
import type { Profile, Progress } from "@/store/progress";
import { NO_NUMBERS, usualAccuracy, type TypistNumbers } from "./fast";
import type { PlanInput, PlanUnit } from "./plan";
import { sessionDue } from "./review";

type Units = Progress["units"];

export interface DayFacts {
  /** Whole days since the last day of practice before today; null when there was none. */
  daysAway: number | null;
  /** Keys due for review, most overdue first. */
  due: string[];
  numbers: TypistNumbers;
}

export const NO_FACTS: DayFacts = { daysAway: null, due: [], numbers: NO_NUMBERS };

export function toPlanUnit(unit: CourseUnit): PlanUnit {
  return { id: unit.id, title: unit.title, newKeys: [...unit.newKeys], minutes: unit.minutes };
}

/**
 * Days since the last practice. Today's own does not count: a test taken
 * before the session is opened must not hide that it is the first day back.
 */
export function daysAway(days: readonly { day: string; activeMs: number }[], lastDay: string | null, today: string): number | null {
  const before = [...days.filter((d) => d.activeMs > 0).map((d) => d.day), ...(lastDay ? [lastDay] : [])].filter((day) => day < today);
  if (before.length === 0) return null;
  return dayDiff(before.reduce((a, b) => (a > b ? a : b)), today);
}

/** How many units a day may look ahead: the introduction has five. */
const AHEAD = 5;

/** The next units in the order the course would offer them, one after the other. */
export function unitsAhead(units: Units, profile: Profile | null): PlanUnit[] {
  const out: PlanUnit[] = [];
  let done = units;
  while (out.length < AHEAD) {
    const next = nextUnit(done, profile);
    if (!next) break;
    out.push(toPlanUnit(next));
    done = { ...done, [next.id]: { stars: 0, checkPassed: true, bestAccuracy: 0, bestWpm: 0, attempts: 1, completedAt: null } };
  }
  return out;
}

const LETTER_UNITS: readonly string[] = UNIT_LIST.filter((u) => u.newKeys.some((key) => /^[a-z]$/.test(key))).map((u) => u.id);

/** True for a learner who has begun the units that teach the letters and has not learned them all. */
export function lettersUnderWay(units: Units): boolean {
  return LETTER_UNITS.some((id) => units[id]) && !LETTER_UNITS.every((id) => units[id]?.checkPassed === true);
}

/**
 * The units without those first learned on `day`. Their keys come up for
 * review from the next day on: a unit finished today adds nothing to today.
 */
export function learnedBefore(units: Units, day: string): Units {
  return Object.fromEntries(Object.entries(units).filter(([, u]) => u.completedAt === null || localDay(u.completedAt) !== day));
}

/** The unit with new keys that was first learned on `day`; of several the first one. Null when there was none. */
function newKeysLearnedOn(units: Units, day: string): PlanUnit | null {
  const at = (id: string) => units[id]?.completedAt ?? null;
  const [first] = UNIT_LIST.filter((u) => u.newKeys.length > 0 && at(u.id) !== null && localDay(at(u.id)!) === day).sort(
    (a, b) => at(a.id)! - at(b.id)!,
  );
  return first ? toPlanUnit(first) : null;
}

/**
 * The course's side of a day's plan. New keys come once a day: when a unit
 * was learned from the course page before the session was opened, that one is
 * the day's unit.
 */
export function courseInput(
  progress: Pick<Progress, "units" | "profile">,
  today: string,
): Pick<PlanInput, "nextUnit" | "upcoming" | "knownKeys" | "profile" | "started" | "learningLetters"> {
  const { units, profile } = progress;
  const learned = newKeysLearnedOn(units, today);
  const ahead = learned ? [learned] : unitsAhead(units, profile);
  return {
    nextUnit: ahead[0] ?? null,
    upcoming: ahead.slice(1),
    knownKeys: knownKeys(units),
    profile,
    started: courseCounts(units).tried > 0,
    learningLetters: lettersUnderWay(units),
  };
}

async function readNumbers(progress: Progress, layoutId: string): Promise<TypistNumbers> {
  if (progress.profile !== "experienced") return NO_NUMBERS;
  const [rows, slowPairs] = await Promise.all([
    recentResults().catch(() => []),
    // The builders carry the texts of every kind of practice, so only those who need them load them.
    Promise.all([getPairStats(layoutId), import("@/features/practice/builders")])
      .then(([pairs, { slowestPairs }]) => slowestPairs(pairs))
      .catch(() => []),
  ]);
  return { wpm: usualWpm(rows) ?? progress.placementWpm ?? null, accuracy: usualAccuracy(rows), slowPairs };
}

/** Reads what the day's plan is made from. Whatever cannot be read is left out: the day is then a usual one. */
export async function readFacts(progress: Progress, layoutId: LayoutId, now: number): Promise<DayFacts> {
  const today = localDay(now);
  const [days, due, numbers] = await Promise.all([
    getDays().catch(() => []),
    loadKnowledge(layoutId)
      .then((list) => sessionDue(list, endOfDay(now), getLayout(layoutId), new Set(knownKeys(learnedBefore(progress.units, today)))))
      .catch(() => []),
    readNumbers(progress, layoutId),
  ]);
  return { daysAway: daysAway(days, progress.streak.lastDay, today), due, numbers };
}
