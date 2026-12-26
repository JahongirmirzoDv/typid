"use client";

import { useMemo } from "react";
import { calendarGrid, periodTotals, type PeriodTotal } from "./calendar";
import { ActivityCalendar } from "./charts/ActivityCalendar";
import { formatTotalTime, plural } from "./format";
import { Empty, Section } from "./Section";
import type { StatsData } from "./useStatsData";

function Total({ label, total }: { label: string; total: PeriodTotal }) {
  return (
    <div>
      <dt className="text-sm text-sub">{label}</dt>
      <dd className="m-0 mt-1 font-mono text-2xl leading-tight text-text">{formatTotalTime(total.activeMs)}</dd>
      <dd className="m-0 mt-0.5 text-xs text-sub">
        {plural(total.days, "day")} practised · goal reached on {plural(total.goalDays, "day")}
      </dd>
    </div>
  );
}

/** A year of practice as a calendar, with this week and this month added up. */
export function ActivitySection({ data }: { data: StatsData }) {
  const { days, today, goalMinutes } = data;
  const grid = useMemo(() => calendarGrid(days, today, goalMinutes), [days, today, goalMinutes]);
  const totals = useMemo(() => periodTotals(days, today, goalMinutes), [days, today, goalMinutes]);

  return (
    <Section id="activity" title="Activity" lead="Minutes of typing on each day of the last year.">
      {grid.activeDays === 0 ? (
        <Empty title="No practice days yet">Every day you type gets a square here. Ten minutes a day is plenty.</Empty>
      ) : (
        <>
          <dl className="m-0 mb-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            <Total label="This week" total={totals.week} />
            <Total label="This month" total={totals.month} />
            <div>
              <dt className="text-sm text-sub">Daily goal</dt>
              <dd className="m-0 mt-1 font-mono text-2xl leading-tight text-text">
                {grid.goalMinutes}
                <span className="ml-1.5 font-sans text-sm text-sub">min</span>
              </dd>
              <dd className="m-0 mt-0.5 text-xs text-sub">Reached on {plural(grid.goalDays, "day")} in the last year</dd>
            </div>
          </dl>
          <ActivityCalendar grid={grid} today={today} />
        </>
      )}
    </Section>
  );
}
