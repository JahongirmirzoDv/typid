"use client";

import { useId, useMemo, useState } from "react";
import { Segmented } from "@/ui";
import { TrendChart } from "./charts/TrendChart";
import { modeLabel } from "./format";
import { ControlFrame, Empty, Section } from "./Section";
import { modeOptions, trend, type Range } from "./series";
import type { StatsData } from "./useStatsData";

const RANGES: readonly { value: Range; label: string; title: string }[] = [
  { value: "week", label: "Week", title: "The last 7 days" },
  { value: "month", label: "Month", title: "The last 30 days" },
  { value: "all", label: "All", title: "Every test you have taken" },
];

const RANGE_WORDS: Readonly<Record<Range, string>> = {
  week: "in the last 7 days",
  month: "in the last 30 days",
  all: "so far",
};

/** Speed and accuracy over time: one point per test, with the average of the last ten. */
export function TrendSection({ data }: { data: StatsData }) {
  const { results, now } = data;
  const [mode, setMode] = useState("all");
  const [range, setRange] = useState<Range>("all");
  const selectId = useId();

  const modes = useMemo(() => modeOptions(results), [results]);
  // A mode whose last test was deleted falls back to every mode.
  const chosen = modes.includes(mode) ? mode : "all";
  const points = useMemo(() => trend(results, { mode: chosen, range, now }), [results, chosen, range, now]);

  const filters = modes.length > 0 && (
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor={selectId} className="sr-only">
        Test mode
      </label>
      <select
        id={selectId}
        value={chosen}
        onChange={(e) => setMode(e.target.value)}
        className="rounded-theme border border-line bg-surface px-3 py-1.5 text-sm text-text"
      >
        <option value="all">All test modes</option>
        {modes.map((m) => (
          <option key={m} value={m}>
            {modeLabel("test", m)}
          </option>
        ))}
      </select>
      <ControlFrame>
        <Segmented label="Time range" value={range} options={RANGES} onChange={(r) => setRange(r)} />
      </ControlFrame>
    </div>
  );

  return (
    <Section
      id="trend"
      title="Speed and accuracy over time"
      lead="One dot for each test. The line is the average of your last ten, which is the number to watch."
      actions={filters}
    >
      {modes.length === 0 ? (
        <Empty title="No tests yet" links="test">
          Take a test and it becomes the first dot on this chart.
        </Empty>
      ) : points.length === 0 ? (
        <p role="status" className="rounded-theme border border-dashed border-line p-6 text-center text-sm text-sub">
          No {chosen === "all" ? "" : `${modeLabel("test", chosen)} `}tests {RANGE_WORDS[range]}. Choose a longer range to see older
          ones.
        </p>
      ) : (
        <>
          <p className="mb-3 text-sm text-sub">
            <span className="font-mono tabular-nums text-text">{points.length}</span> {points.length === 1 ? "test" : "tests"}{" "}
            {RANGE_WORDS[range]}
            {chosen === "all" ? "" : `, ${modeLabel("test", chosen)} only`}.
          </p>
          <TrendChart points={points} />
        </>
      )}
    </Section>
  );
}
