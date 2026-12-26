"use client";

import { memo, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { describeCalendar, practisedDays, type ActivityLevel, type CalendarGrid } from "../calendar";
import { formatDayLong, formatMinutes, plural } from "../format";
import { calendarLayout, type CalendarLayout } from "./geometry";
import { ChartTable, ReadoutBox, useWidth } from "./parts";

/** One colour, stepped from "nothing" to "twice the goal": more practice is more of the accent. */
const LEVEL_FILL: Readonly<Record<ActivityLevel, string>> = {
  0: "fill-surface-2",
  1: "fill-main/30",
  2: "fill-main/55",
  3: "fill-main/80",
  4: "fill-main",
};

const WEEKDAY_LABELS: readonly (readonly [row: number, label: string])[] = [
  [0, "Mon"],
  [2, "Wed"],
  [4, "Fri"],
];
const READOUT_WIDTH = 184;

interface Active {
  week: number;
  weekday: number;
  byKeys: boolean;
  /** How far the calendar was scrolled when the day was picked, to place the read-out. */
  scrolled: number;
}

function Swatch({ level, goal = false }: { level: ActivityLevel; goal?: boolean }) {
  return (
    <svg width="12" height="12" aria-hidden className="shrink-0">
      <rect width="12" height="12" rx="3" className={LEVEL_FILL[level]} />
      {goal && <circle cx="6" cy="6" r="2" className="fill-on-main" />}
    </svg>
  );
}

/**
 * The month names and every day's square. They do not change while the
 * calendar is being read, so they are drawn once and left alone.
 */
const Cells = memo(function Cells({ grid, layout, today }: { grid: CalendarGrid; layout: CalendarLayout; today: string }) {
  return (
    <>
      {grid.months.map((m) => (
        <text key={`${m.week}`} x={layout.x(m.week)} y={11} fontSize="11" className="fill-sub">
          {m.label}
        </text>
      ))}

      {grid.weeks.map((week, w) =>
        week.map((cell, d) => {
          if (!cell) return null;
          const x = layout.x(w);
          const y = layout.y(d);
          return (
            <g key={cell.day}>
              <rect x={x} y={y} width={layout.cell} height={layout.cell} rx="3" className={LEVEL_FILL[cell.level]} />
              {cell.goalMet && <circle cx={x + layout.cell / 2} cy={y + layout.cell / 2} r={layout.cell / 6} className="fill-on-main" />}
              {cell.day === today && (
                <rect x={x + 0.5} y={y + 0.5} width={layout.cell - 1} height={layout.cell - 1} rx="3" fill="none" className="stroke-sub" strokeWidth="1" />
              )}
            </g>
          );
        }),
      )}
    </>
  );
});

/**
 * A year of practice, one square per day and one column per week. The more of
 * the accent colour, the more minutes; a dot marks the days the daily goal was
 * reached. Point at a day, or focus the calendar and use the arrow keys, to
 * read it; "Show as table" lists every day with practice.
 */
export function ActivityCalendar({ grid, today, className = "" }: { grid: CalendarGrid; today: string; className?: string }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Active | null>(null);
  const summaryId = useId();

  const weeks = grid.weeks.length;
  const layout = useMemo(() => calendarLayout(width, weeks), [width, weeks]);
  const pitch = layout.cell + layout.gap;

  // On a phone the calendar is wider than its card: start at the newest weeks.
  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [layout.width]);

  const cellAt = (week: number, weekday: number) => grid.weeks[week]?.[weekday] ?? null;
  const lastWeek = weeks - 1;
  const lastWeekday = grid.weeks[lastWeek].reduce((n, c, i) => (c ? i : n), 0);

  const pick = (week: number, weekday: number, byKeys: boolean) => {
    const el = scrollerRef.current;
    if (el && byKeys) {
      // Keep the day in view when the calendar scrolls sideways.
      const x = layout.x(week) - layout.left;
      if (x < el.scrollLeft) el.scrollLeft = x;
      else if (x + layout.cell > el.scrollLeft + el.clientWidth) el.scrollLeft = x + layout.cell - el.clientWidth;
    }
    const scrolled = el?.scrollLeft ?? 0;
    // The same day again changes nothing, so nothing is drawn again.
    setActive((a) =>
      a && a.week === week && a.weekday === weekday && a.byKeys === byKeys && a.scrolled === scrolled
        ? a
        : { week, weekday, byKeys, scrolled },
    );
  };

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const box = el.getBoundingClientRect();
    const week = Math.floor((e.clientX - box.left + el.scrollLeft + layout.gap / 2) / pitch);
    const weekday = Math.floor((e.clientY - box.top - layout.top + layout.gap / 2) / pitch);
    if (cellAt(week, weekday)) pick(week, weekday, false);
    else setActive(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") return setActive(null);
    let index = active ? active.week * 7 + active.weekday : lastWeek * 7 + lastWeekday;
    const end = lastWeek * 7 + lastWeekday;
    if (!active && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      // The first arrow press lands on today.
    } else if (e.key === "ArrowLeft") index -= 7;
    else if (e.key === "ArrowRight") index += 7;
    else if (e.key === "ArrowUp") index -= 1;
    else if (e.key === "ArrowDown") index += 1;
    else if (e.key === "Home") index = 0;
    else if (e.key === "End") index = end;
    else return;
    e.preventDefault();
    index = Math.min(end, Math.max(0, index));
    pick(Math.floor(index / 7), index % 7, true);
  };

  const shown = active ? cellAt(active.week, active.weekday) : null;
  const readoutLeft = active
    ? Math.max(0, Math.min(width - READOUT_WIDTH, layout.x(active.week) + layout.cell / 2 - active.scrolled - READOUT_WIDTH / 2))
    : 0;
  const readoutBelow = active !== null && active.weekday < 4;
  const days = practisedDays(grid);

  return (
    <figure className={`m-0 ${className}`}>
      <div ref={wrapRef} className="relative flex">
        {/* The weekday names stay put while the weeks scroll past them. */}
        <svg width={layout.left} height={layout.height} aria-hidden className="block shrink-0 font-sans">
          {WEEKDAY_LABELS.map(([row, label]) => (
            <text key={label} x={0} y={layout.y(row) + layout.cell / 2} dy="0.32em" fontSize="10" className="fill-sub">
              {label}
            </text>
          ))}
        </svg>
        <div
          ref={scrollerRef}
          tabIndex={0}
          role="group"
          aria-label="Calendar of your practice over the last year. Use the arrow keys to read each day."
          aria-describedby={summaryId}
          className="relative min-w-0 flex-1 touch-pan-x select-none overflow-x-auto rounded pb-1"
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
          onScroll={() => setActive((a) => (a && !a.byKeys ? null : a))}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          <svg
            width={layout.width - layout.left}
            height={layout.height}
            viewBox={`${layout.left} 0 ${layout.width - layout.left} ${layout.height}`}
            role="img"
            aria-label="Practice by day"
            className="block font-sans"
          >
            <Cells grid={grid} layout={layout} today={today} />

            {active && shown && (
              <rect
                x={layout.x(active.week) - 1.5}
                y={layout.y(active.weekday) - 1.5}
                width={layout.cell + 3}
                height={layout.cell + 3}
                rx="4"
                fill="none"
                className="stroke-text"
                strokeWidth="1.5"
              />
            )}
          </svg>
        </div>

        {active && shown && (
          <ReadoutBox
            style={{
              left: readoutLeft,
              width: READOUT_WIDTH,
              top: readoutBelow ? layout.y(active.weekday) + layout.cell + 8 : undefined,
              bottom: readoutBelow ? undefined : `calc(100% - ${layout.y(active.weekday) - 8}px)`,
            }}
          >
            <div className="mb-1 text-sub">{formatDayLong(shown.day)}</div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-sm font-semibold text-text">{formatMinutes(shown.activeMs)}</span>
              <span className="text-sub">
                {shown.activeMs <= 0 ? "no practice" : shown.goalMet ? "goal reached" : `of ${grid.goalMinutes} min`}
              </span>
            </div>
          </ReadoutBox>
        )}
      </div>

      <figcaption className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-sub">
        <span className="flex items-center gap-1.5">
          Less
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <Swatch key={level} level={level} />
          ))}
          More
        </span>
        <span className="flex items-center gap-1.5">
          <Swatch level={3} goal /> daily goal of {plural(grid.goalMinutes, "minute")} reached
        </span>
      </figcaption>

      <p id={summaryId} className="sr-only">
        {describeCalendar(grid)}
      </p>
      <p aria-live="polite" className="sr-only">
        {shown && active?.byKeys
          ? `${formatDayLong(shown.day)}: ${formatMinutes(shown.activeMs)}${shown.goalMet ? ", goal reached" : ""}.`
          : ""}
      </p>

      <ChartTable
        label="Days with practice"
        columns={["day", "minutes", "goal reached"]}
        rows={days.map((c) => [formatDayLong(c.day), formatMinutes(c.activeMs), c.goalMet ? "yes" : "no"])}
      />
    </figure>
  );
}
