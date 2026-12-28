"use client";

import { useMemo, type ReactNode } from "react";
import { LevelBar } from "@/features/motivation";
import { formatTotalTime, percent, plural } from "./format";
import { Empty, Section } from "./Section";
import { overview } from "./series";
import type { StatsData } from "./useStatsData";

function Tile({ label, value, unit, note, accent = false }: { label: string; value: ReactNode; unit?: string; note?: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-sub">{label}</dt>
      <dd className={`m-0 mt-1 font-mono text-2xl leading-tight ${accent ? "text-main" : "text-text"}`}>
        {value}
        {unit && <span className="ml-1.5 font-sans text-sm text-sub">{unit}</span>}
      </dd>
      {note && <dd className="m-0 mt-0.5 text-xs text-sub">{note}</dd>}
    </div>
  );
}

const NUMBER = new Intl.NumberFormat("en");

/** The headline numbers: how much, how fast, how accurate, how regular. */
export function OverviewSection({ data }: { data: StatsData }) {
  const { results, days, streak, today, xp } = data;
  const o = useMemo(() => overview({ results, days, streak, today, xp }), [results, days, streak, today, xp]);
  const lastTen = Math.min(10, o.tests);

  return (
    <Section id="overview" title="Overview" lead="Everything you have typed here, in a few numbers.">
      {o.empty ? (
        <Empty title="Your numbers will appear here">Take a test or a lesson and your numbers will appear here.</Empty>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4">
            <Tile
              label="Average speed"
              value={o.avgWpm === null ? "–" : Math.round(o.avgWpm)}
              unit={o.avgWpm === null ? undefined : "wpm"}
              note={o.avgWpm === null ? "No tests yet" : `Last ${plural(lastTen, "test")}`}
              accent
            />
            <Tile
              label="Average accuracy"
              value={o.avgAccuracy === null ? "–" : percent(o.avgAccuracy)}
              note={o.tests === 0 ? "No tests yet" : o.avgAccuracy === null ? "Free writing has none" : `Last ${plural(lastTen, "test")}`}
            />
            <Tile
              label="Best speed"
              value={o.bestWpm === null ? "–" : Math.round(o.bestWpm)}
              unit={o.bestWpm === null ? undefined : "wpm"}
              note="Timed, word and quote tests"
            />
            <Tile label="Time practised" value={formatTotalTime(o.totalMs)} />
            <Tile label="Tests" value={NUMBER.format(o.tests)} note="Finished" />
            <Tile label="Lessons" value={NUMBER.format(o.lessons)} note="Typing steps done" />
            <Tile label="Streak" value={o.streak} unit={o.streak === 1 ? "day" : "days"} note={o.streak === 0 ? "Practise today to start one" : "In a row"} />
            <Tile label="Best streak" value={o.bestStreak} unit={o.bestStreak === 1 ? "day" : "days"} />
          </dl>
          <div className="flex flex-col justify-center gap-2 border-t border-line pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <LevelBar xp={o.xp} />
            <p className="text-xs text-sub">
              <span className="font-mono tabular-nums text-text">{NUMBER.format(o.xp)}</span> XP in all. Every run earns some; accurate
              runs earn more.
            </p>
          </div>
        </div>
      )}
    </Section>
  );
}
