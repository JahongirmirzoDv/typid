"use client";

import { memo, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatDateTime, formatShortDate, formatTime, modeLabel, percent } from "../format";
import { describeTrend, type TrendPoint } from "../series";
import { layoutTrend, nearestIndex, type TrendLayout } from "./geometry";
import { ChartTable, ReadoutBox, ReadoutRow, useWidth } from "./parts";

/** The little drawings that tie a legend or read-out row to its mark. */
function Key({ kind }: { kind: "test" | "average" }) {
  return (
    <svg width="18" height="10" aria-hidden className="shrink-0">
      {kind === "test" ? (
        <circle cx="9" cy="5" r="3.5" className="fill-sub" opacity="0.7" />
      ) : (
        <line x1="1" y1="5" x2="17" y2="5" className="stroke-main" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/** An accuracy, or a dash for free writing, which has none. */
const shownAccuracy = (value: number | null) => (value === null ? "–" : percent(value));

const DAY_MS = 86_400_000;
/** How wide the read-out box is, in pixels. */
const READOUT_WIDTH = 216;

/**
 * Everything that does not change while the chart is being read: titles,
 * grids, date labels, the dots and the two average lines. Kept apart so that
 * moving the pointer over a chart of thousands of tests redraws none of it.
 */
const Marks = memo(function Marks({ layout, points }: { layout: TrendLayout; points: readonly TrendPoint[] }) {
  const { speed, accuracy } = layout;
  const count = points.length;
  const last = count - 1;

  // Tests from one day are told apart by their time; otherwise a date is enough.
  const oneDay = points[last].at - points[0].at < DAY_MS;
  const tickLabel = (i: number) => (oneDay ? formatTime(points[i].at) : formatShortDate(points[i].at));
  const xLabels: { x: number; text: string; anchor: "start" | "middle" | "end" }[] = [];
  for (const t of layout.xTicks) {
    const text = tickLabel(t.index);
    if (xLabels.length > 0 && xLabels[xLabels.length - 1].text === text) continue;
    xLabels.push({ x: t.x, text, anchor: t.index === 0 && count > 1 ? "start" : t.index === last && count > 1 ? "end" : "middle" });
  }

  return (
    <>
      {/* Panel titles say what each scale measures. */}
      <text x={speed.x} y={speed.y - 8} fontSize="11" className="fill-sub font-sans">
        Speed (wpm)
      </text>
      <text x={accuracy.x} y={accuracy.y - 8} fontSize="11" className="fill-sub font-sans">
        Accuracy (%)
      </text>

      {/* Grids and axes: hairlines that stay behind the data. */}
      {layout.speedTicks.map((t) => (
        <g key={`s${t.value}`}>
          <line x1={speed.x} x2={speed.x + speed.w} y1={t.y} y2={t.y} className="stroke-line" strokeWidth="1" />
          <text x={speed.x - 8} y={t.y} dy="0.32em" textAnchor="end" fontSize="11" className="fill-sub">
            {t.value}
          </text>
        </g>
      ))}
      {layout.accuracyTicks.map((t) => (
        <g key={`a${t.value}`}>
          <line x1={accuracy.x} x2={accuracy.x + accuracy.w} y1={t.y} y2={t.y} className="stroke-line" strokeWidth="1" />
          <text x={accuracy.x - 8} y={t.y} dy="0.32em" textAnchor="end" fontSize="11" className="fill-sub">
            {t.value}
          </text>
        </g>
      ))}
      {xLabels.map((l) => (
        <text key={`${l.x}`} x={l.x} y={layout.axisY} textAnchor={l.anchor} fontSize="11" className="fill-sub">
          {l.text}
        </text>
      ))}

      {/* Every test, quietly; the averages on top. */}
      <g className="fill-sub" opacity="0.6">
        {layout.wpmDots.map((p, i) => (
          <circle key={points[i].id} cx={p.x} cy={p.y} r={layout.dotRadius} />
        ))}
        {layout.accDots.map((p, i) => p && <circle key={points[i].id} cx={p.x} cy={p.y} r={layout.dotRadius} />)}
      </g>
      <path d={layout.avgWpmPath} fill="none" className="stroke-main" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <path d={layout.avgAccPath} fill="none" className="stroke-main" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </>
  );
});

/**
 * Tests over time. Each test is a dot; the line is the average of the last
 * ten. Speed and accuracy are different measures, so accuracy has its own
 * small panel underneath, on the same x axis. Point at the chart, or focus it
 * and use the arrow keys, to read any test; "Show as table" lists them all.
 */
export function TrendChart({ points, className = "" }: { points: readonly TrendPoint[]; className?: string }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<{ index: number; byKeys: boolean } | null>(null);
  const summaryId = useId();

  const layout = useMemo(() => layoutTrend(points, width), [points, width]);
  const tableRows = useMemo(
    () =>
      points.map((p) => [
        formatDateTime(p.at),
        modeLabel("test", p.mode),
        Math.round(p.wpm),
        Math.round(p.avgWpm),
        shownAccuracy(p.accuracy),
        shownAccuracy(p.avgAccuracy),
      ]),
    [points],
  );
  const count = points.length;
  if (count === 0) return null;

  const last = count - 1;
  const at = active && active.index < count ? active.index : null;
  const { speed, accuracy } = layout;

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = nearestIndex(layout.xs, e.clientX - box.left);
    // The same test again changes nothing, so nothing is drawn again.
    if (index >= 0) setActive((a) => (a && a.index === index && !a.byKeys ? a : { index, byKeys: false }));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = at ?? last;
    let to: number;
    if (e.key === "ArrowRight") to = at === null ? last : Math.min(last, from + 1);
    else if (e.key === "ArrowLeft") to = at === null ? last : Math.max(0, from - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = last;
    else if (e.key === "Escape") return setActive(null);
    else return;
    e.preventDefault();
    setActive({ index: to, byKeys: true });
  };

  const shown = at === null ? null : points[at];
  // The read-out sits beside the test being read, on the side with more room, and never leaves the chart:
  // on a phone the chart is as wide as the screen, so anything past its edge would make the page scroll.
  const readoutWidth = Math.min(READOUT_WIDTH, layout.width);
  const flip = at !== null && layout.xs[at] > speed.x + speed.w * 0.55;
  const readoutLeft =
    at === null
      ? 0
      : Math.max(0, Math.min(layout.width - readoutWidth, flip ? layout.xs[at] - 12 - readoutWidth : layout.xs[at] + 12));
  const end = points[last];
  const endAccuracy = layout.avgAccPoints[last];
  const read = at === null ? null : { accuracy: layout.accDots[at], average: layout.avgAccPoints[at] };

  return (
    <figure className={`m-0 ${className}`}>
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-sub">
        <span className="flex items-center gap-1.5">
          <Key kind="test" /> each test
        </span>
        <span className="flex items-center gap-1.5">
          <Key kind="average" /> average of the last 10
        </span>
      </figcaption>

      <div
        ref={wrapRef}
        tabIndex={0}
        role="group"
        aria-label="Chart of your speed and accuracy, test by test. Use the left and right arrow keys to read each test."
        aria-describedby={summaryId}
        className="relative touch-pan-y select-none rounded"
        onPointerMove={point}
        onPointerDown={point}
        // A mouse that leaves takes the read-out with it; after a tap it stays until focus moves on.
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        <svg
          width={layout.width}
          height={layout.height}
          role="img"
          aria-label="Speed and accuracy by test"
          className="block max-w-full font-mono"
        >
          <Marks layout={layout} points={points} />

          {/* The averages end in a dot and their value. */}
          {at === null && (
            <g>
              <circle cx={layout.avgWpmPoints[last].x} cy={layout.avgWpmPoints[last].y} r="4" className="fill-main stroke-surface" strokeWidth="2" />
              {endAccuracy && <circle cx={endAccuracy.x} cy={endAccuracy.y} r="4" className="fill-main stroke-surface" strokeWidth="2" />}
            </g>
          )}
          <text x={speed.x + speed.w + 8} y={layout.avgWpmPoints[last].y} dy="0.32em" fontSize="12" className="fill-text">
            {Math.round(end.avgWpm)}
          </text>
          {endAccuracy && (
            <text x={accuracy.x + accuracy.w + 8} y={endAccuracy.y} dy="0.32em" fontSize="12" className="fill-text">
              {shownAccuracy(end.avgAccuracy)}
            </text>
          )}

          {at !== null && (
            <g>
              <line x1={layout.xs[at]} x2={layout.xs[at]} y1={speed.y} y2={accuracy.y + accuracy.h} className="stroke-sub" strokeWidth="1" />
              <circle cx={layout.wpmDots[at].x} cy={layout.wpmDots[at].y} r="4" className="fill-sub stroke-surface" strokeWidth="2" />
              {read?.accuracy && <circle cx={read.accuracy.x} cy={read.accuracy.y} r="4" className="fill-sub stroke-surface" strokeWidth="2" />}
              <circle cx={layout.avgWpmPoints[at].x} cy={layout.avgWpmPoints[at].y} r="4" className="fill-main stroke-surface" strokeWidth="2" />
              {read?.average && <circle cx={read.average.x} cy={read.average.y} r="4" className="fill-main stroke-surface" strokeWidth="2" />}
            </g>
          )}
        </svg>

        {shown && at !== null && (
          <ReadoutBox style={{ top: speed.y + 4, left: readoutLeft, width: readoutWidth }}>
            <div className="mb-1 text-sub">
              <span className="font-mono">{formatDateTime(shown.at)}</span> · {modeLabel("test", shown.mode)}
            </div>
            <ReadoutRow swatch={<Key kind="test" />} value={Math.round(shown.wpm)} label="wpm" />
            <ReadoutRow swatch={<Key kind="average" />} value={Math.round(shown.avgWpm)} label="wpm average" />
            <ReadoutRow swatch={<Key kind="test" />} value={shownAccuracy(shown.accuracy)} label="accuracy" />
            <ReadoutRow swatch={<Key kind="average" />} value={shownAccuracy(shown.avgAccuracy)} label="accuracy average" />
          </ReadoutBox>
        )}
      </div>

      <p id={summaryId} className="sr-only">
        {describeTrend(points)}
      </p>
      <p aria-live="polite" className="sr-only">
        {shown && active?.byKeys
          ? `${formatDateTime(shown.at)}, ${modeLabel("test", shown.mode)}: ${Math.round(shown.wpm)} wpm, ${shown.accuracy === null ? "no" : percent(shown.accuracy)} accuracy. Average ${Math.round(shown.avgWpm)} wpm${shown.avgAccuracy === null ? "" : `, ${percent(shown.avgAccuracy)}`}.`
          : ""}
      </p>

      <ChartTable
        label="Tests in this range"
        columns={["date", "mode", "wpm", "average wpm", "accuracy", "average accuracy"]}
        rows={tableRows}
      />
    </figure>
  );
}
