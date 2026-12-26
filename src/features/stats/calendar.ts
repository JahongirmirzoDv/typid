/**
 * The activity calendar: a year of practice bucketed into weeks, and the
 * totals for this week and this month. Pure: "today" comes in as an argument.
 */
import type { DayRow } from "@/store/db";
import { addDays, dayNumber, startOfMonth, startOfWeek } from "./days";
import { plural } from "./format";

/** 0 no practice, 1 under half the goal, 2 half or more, 3 goal reached, 4 twice the goal or more. */
export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

/** Used when the learner has set no goal. */
const FALLBACK_GOAL_MINUTES = 10;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A month label needs about this many columns before the next one. */
const LABEL_COLUMNS = 3;

function goalMs(goalMinutes: number): number {
  return (goalMinutes > 0 ? goalMinutes : FALLBACK_GOAL_MINUTES) * 60_000;
}

/** How a day's practice compares with the daily goal. */
export function activityLevel(activeMs: number, goalMinutes: number): ActivityLevel {
  if (!(activeMs > 0)) return 0;
  const share = activeMs / goalMs(goalMinutes);
  if (share >= 2) return 4;
  if (share >= 1) return 3;
  return share >= 0.5 ? 2 : 1;
}

export interface CalendarCell {
  /** "YYYY-MM-DD". */
  day: string;
  activeMs: number;
  level: ActivityLevel;
  goalMet: boolean;
}

export interface CalendarGrid {
  /** One column per week, oldest first; seven slots each, Monday first. `null` for days after today. */
  weeks: (CalendarCell | null)[][];
  /** Which columns get a month label. */
  months: { week: number; label: string }[];
  /** Days with practice among those shown. */
  activeDays: number;
  /** Days on which the daily goal was reached. */
  goalDays: number;
  totalMs: number;
  /** The goal the levels were measured against, in minutes. */
  goalMinutes: number;
}

type DayInput = Pick<DayRow, "day" | "activeMs">;

/**
 * The last `weeks` weeks up to and including the week of `today`, as columns
 * of days. Practice on days outside that span is ignored.
 */
export function calendarGrid(days: readonly DayInput[], today: string, goalMinutes: number, weeks = 53): CalendarGrid {
  const byDay = new Map(days.map((d) => [d.day, d.activeMs]));
  const first = addDays(startOfWeek(today), -(weeks - 1) * 7);
  const last = dayNumber(today);
  const goal = goalMs(goalMinutes);

  const grid: CalendarGrid = {
    weeks: [],
    months: [],
    activeDays: 0,
    goalDays: 0,
    totalMs: 0,
    goalMinutes: goal / 60_000,
  };
  let previousMonth = "";
  for (let w = 0; w < weeks; w++) {
    const monday = addDays(first, w * 7);
    const month = monday.slice(0, 7);
    if (month !== previousMonth) grid.months.push({ week: w, label: MONTHS[Number(monday.slice(5, 7)) - 1] });
    previousMonth = month;

    const column: (CalendarCell | null)[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(monday, d);
      if (dayNumber(day) > last) {
        column.push(null);
        continue;
      }
      const activeMs = Math.max(0, byDay.get(day) ?? 0);
      const cell: CalendarCell = {
        day,
        activeMs,
        level: activityLevel(activeMs, goalMinutes),
        goalMet: activeMs >= goal,
      };
      column.push(cell);
      if (activeMs > 0) grid.activeDays++;
      if (cell.goalMet) grid.goalDays++;
      grid.totalMs += activeMs;
    }
    grid.weeks.push(column);
  }
  // The first column rarely starts a month; its label goes when the next one would run into it.
  if (grid.months.length > 1 && grid.months[1].week - grid.months[0].week < LABEL_COLUMNS) grid.months.shift();
  return grid;
}

/** The days with practice, newest first: the calendar as a list. */
export function practisedDays(grid: CalendarGrid): CalendarCell[] {
  const out: CalendarCell[] = [];
  for (const week of grid.weeks) for (const cell of week) if (cell && cell.activeMs > 0) out.push(cell);
  return out.reverse();
}

/** The calendar in a sentence or two, for people who cannot see it. */
export function describeCalendar(grid: CalendarGrid): string {
  const shown = grid.weeks.reduce((n, week) => n + week.filter(Boolean).length, 0);
  if (grid.activeDays === 0) return `No practice in the last ${shown} days yet.`;
  const minutes = Math.round(grid.totalMs / 60_000);
  return [
    `You practised on ${grid.activeDays} of the last ${shown} days, ${plural(minutes, "minute")} in all.`,
    `You reached your goal of ${plural(grid.goalMinutes, "minute")} on ${plural(grid.goalDays, "day")}.`,
  ].join(" ");
}

export interface PeriodTotal {
  activeMs: number;
  /** Days with practice. */
  days: number;
  /** Days on which the daily goal was reached. */
  goalDays: number;
}

function totalBetween(days: readonly DayInput[], from: string, to: string, goalMinutes: number): PeriodTotal {
  const lo = dayNumber(from);
  const hi = dayNumber(to);
  const goal = goalMs(goalMinutes);
  const total: PeriodTotal = { activeMs: 0, days: 0, goalDays: 0 };
  for (const d of days) {
    const n = dayNumber(d.day);
    if (!(n >= lo && n <= hi) || !(d.activeMs > 0)) continue;
    total.activeMs += d.activeMs;
    total.days++;
    if (d.activeMs >= goal) total.goalDays++;
  }
  return total;
}

/** Practice this week (Monday up to today) and this calendar month. */
export function periodTotals(
  days: readonly DayInput[],
  today: string,
  goalMinutes: number,
): { week: PeriodTotal; month: PeriodTotal } {
  return {
    week: totalBetween(days, startOfWeek(today), today, goalMinutes),
    month: totalBetween(days, startOfMonth(today), today, goalMinutes),
  };
}
