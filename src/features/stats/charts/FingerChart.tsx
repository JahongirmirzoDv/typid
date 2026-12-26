"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { FINGER_TOKEN } from "@/content/keyboard";
import { keyLabel, percent } from "../format";
import { describeFingers, fingerName, type FingerStat } from "../keymap";
import { niceRange } from "./geometry";
import { ChartTable, useWidth } from "./parts";

/** The fill for each finger token (`FINGER_TOKEN`): the colours the keyboard and hands pictures use. */
const FILL: Readonly<Record<string, string>> = {
  "finger-1": "fill-finger-1",
  "finger-2": "fill-finger-2",
  "finger-3": "fill-finger-3",
  "finger-4": "fill-finger-4",
  "finger-thumb": "fill-finger-thumb",
};

/** The accuracy a key needs to count as learned, drawn as the goal line. */
const ACCURACY_GOAL = 95;

const LABEL_WIDTH = 88;
const VALUE_WIDTH = 52;
const TOP = 22;
const ROW = 24;
const BAR = 12;
/** Extra space between the two hands. */
const HAND_GAP = 10;
const AXIS_BAND = 22;
const MAX_KEYS_SHOWN = 14;

type Kind = "speed" | "accuracy";

/** A bar that is rounded at its data end and square on its baseline. */
function barPath(x: number, y: number, length: number, thickness: number): string {
  const r = Math.min(4, thickness / 2, length);
  const end = x + length;
  return `M${x},${y}H${end - r}Q${end},${y} ${end},${y + r}V${y + thickness - r}Q${end},${y + thickness} ${end - r},${y + thickness}H${x}Z`;
}

function Panel({
  kind,
  rows,
  targetWpm,
  active,
  onActive,
}: {
  kind: Kind;
  rows: readonly FingerStat[];
  targetWpm: number;
  active: number | null;
  onActive(index: number): void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(320);
  const plot = Math.max(40, width - LABEL_WIDTH - VALUE_WIDTH);
  const firstRight = rows.findIndex((f) => f.finger.startsWith("right"));
  const yOf = (i: number) => TOP + i * ROW + (firstRight > 0 && i >= firstRight ? HAND_GAP : 0);
  const bottom = yOf(rows.length - 1) + ROW;
  const height = bottom + AXIS_BAND;

  const values = rows.map((f) => (kind === "speed" ? f.wpm : f.accuracy));
  const known = values.filter((v): v is number => v !== null);
  const range =
    kind === "speed"
      ? niceRange(0, Math.max(targetWpm, ...known, 1), { intervals: 3, minStep: 5 })
      : niceRange(Math.min(ACCURACY_GOAL - 1, ...known), 100, { intervals: 2, minStep: 1, max: 100 });
  const xOf = (v: number) => LABEL_WIDTH + ((Math.min(range.hi, Math.max(range.lo, v)) - range.lo) / (range.hi - range.lo)) * plot;

  const reference = kind === "speed" ? { value: targetWpm, label: `target ${Math.round(targetWpm)}` } : { value: ACCURACY_GOAL, label: `goal ${ACCURACY_GOAL}%` };
  const referenceX = xOf(reference.value);
  const referenceAnchor = referenceX > width - 40 ? "end" : referenceX < LABEL_WIDTH + 34 ? "start" : "middle";

  // The line to reach: dashed, in the quiet text colour, named with its number.
  // It runs over the bars and under the dots.
  const referenceLine = (
    <g>
      <line x1={referenceX} x2={referenceX} y1={TOP - 4} y2={bottom} className="stroke-sub" strokeWidth="1.5" strokeDasharray="6 4" />
      <text x={referenceX} y={TOP - 10} textAnchor={referenceAnchor} fontSize="11" className="fill-sub font-sans">
        {reference.label}
      </text>
    </g>
  );

  return (
    <div ref={ref} className="min-w-0">
      <svg width={width} height={height} role="img" aria-label={kind === "speed" ? "Speed by finger" : "Accuracy by finger"} className="block max-w-full font-mono">
        <text x={0} y={TOP - 10} fontSize="11" className="fill-sub font-sans">
          {kind === "speed" ? "Speed (wpm)" : "Accuracy (%)"}
        </text>

        {/* Axis: hairlines and round numbers, behind the data. */}
        {range.ticks.map((t) => (
          <g key={t}>
            <line x1={xOf(t)} x2={xOf(t)} y1={TOP} y2={bottom} className="stroke-line" strokeWidth="1" />
            <text x={xOf(t)} y={bottom + 15} textAnchor="middle" fontSize="11" className="fill-sub">
              {t}
            </text>
          </g>
        ))}

        {kind === "accuracy" && referenceLine}

        {rows.map((f, i) => {
          const y = yOf(i);
          const v = values[i];
          const mid = y + ROW / 2;
          return (
            <g key={f.finger}>
              {active === i && <rect x={0} y={y} width={width} height={ROW} rx="4" className="fill-text" opacity="0.07" />}
              <text x={0} y={mid} dy="0.32em" fontSize="12" className="fill-text font-sans">
                {fingerName(f.finger)}
              </text>
              {v === null ? null : kind === "speed" ? (
                <>
                  <path d={barPath(LABEL_WIDTH, mid - BAR / 2, Math.max(2, xOf(v) - LABEL_WIDTH), BAR)} className={FILL[FINGER_TOKEN[f.finger]]} />
                  <text x={xOf(v) + 6} y={mid} dy="0.32em" fontSize="12" className="fill-text">
                    {Math.round(v)}
                  </text>
                </>
              ) : (
                <>
                  <circle cx={xOf(v)} cy={mid} r="5" className={`${FILL[FINGER_TOKEN[f.finger]]} stroke-surface`} strokeWidth="2" />
                  <text x={LABEL_WIDTH + plot + 14} y={mid} dy="0.32em" fontSize="12" className="fill-text">
                    {percent(v)}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {kind === "speed" && referenceLine}

        {/* Written last, with a halo of the card's colour, so the lines behind do not cross the words. */}
        {rows.map((f, i) =>
          values[i] === null ? (
            <text
              key={f.finger}
              x={LABEL_WIDTH + 6}
              y={yOf(i) + ROW / 2}
              dy="0.32em"
              fontSize="11"
              strokeWidth="5"
              strokeLinejoin="round"
              paintOrder="stroke"
              className="fill-sub stroke-surface font-sans"
            >
              not typed yet
            </text>
          ) : null,
        )}

        {/* Each row is its own target for the pointer, much bigger than its mark. */}
        {rows.map((f, i) => (
          <rect
            key={f.finger}
            x={0}
            y={yOf(i)}
            width={width}
            height={ROW}
            fill="transparent"
            onPointerEnter={() => onActive(i)}
            onPointerDown={() => onActive(i)}
          />
        ))}
      </svg>

    </div>
  );
}

/**
 * Speed and accuracy for each finger, as two small charts side by side: bars
 * for speed against the target, dots for accuracy against the 95% goal. The
 * colours are the finger colours used on the keyboard; every row is also
 * named, so colour is never the only clue.
 */
export function FingerChart({ fingers, targetWpm, className = "" }: { fingers: readonly FingerStat[]; targetWpm: number; className?: string }) {
  const [active, setActive] = useState<{ index: number; byKeys: boolean } | null>(null);
  const summaryId = useId();

  // A thumb with no presses is left out: most people use only one for Space.
  const rows = fingers.filter((f) => !f.finger.endsWith("thumb") || f.n > 0);
  if (rows.length === 0) return null;
  const last = rows.length - 1;
  const at = active && active.index <= last ? active.index : null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let to: number;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") to = at === null ? 0 : Math.min(last, at + 1);
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") to = at === null ? last : Math.max(0, at - 1);
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = last;
    else if (e.key === "Escape") return setActive(null);
    else return;
    e.preventDefault();
    setActive({ index: to, byKeys: true });
  };

  const onActive = (index: number) => setActive({ index, byKeys: false });
  const shown = at === null ? null : rows[at];
  const keys = shown ? shown.keys.slice(0, MAX_KEYS_SHOWN).map(keyLabel).join(" ") + (shown.keys.length > MAX_KEYS_SHOWN ? " …" : "") : "";

  return (
    <figure className={`m-0 ${className}`}>
      <div
        tabIndex={0}
        role="group"
        aria-label="Charts of speed and accuracy for each finger. Use the up and down arrow keys to read each finger."
        aria-describedby={summaryId}
        className="grid touch-pan-y select-none gap-x-10 gap-y-6 rounded md:grid-cols-2"
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        {(["speed", "accuracy"] as const).map((kind) => (
          <Panel key={kind} kind={kind} rows={rows} targetWpm={targetWpm} active={at} onActive={onActive} />
        ))}
      </div>

      {/* The read-out sits under the charts, so it never covers the rows beside the one being read. */}
      <p aria-hidden className="mt-3 min-h-10 text-sm text-sub">
        {shown ? (
          <>
            <span className="text-text">{fingerName(shown.finger)}</span>
            {": "}
            <span className="font-mono text-text">{shown.wpm === null ? "–" : Math.round(shown.wpm)}</span> wpm ·{" "}
            <span className="font-mono text-text">{shown.accuracy === null ? "–" : percent(shown.accuracy)}</span> accuracy ·{" "}
            <span className="font-mono text-text">{shown.n}</span> {shown.n === 1 ? "key press" : "key presses"}
            {keys && (
              <>
                {" · keys "}
                <span className="font-mono text-text">{keys}</span>
              </>
            )}
          </>
        ) : (
          "Point at a finger, or focus the charts and use the arrow keys, to see its keys and how often they were pressed."
        )}
      </p>

      <p id={summaryId} className="sr-only">
        {describeFingers(rows)}
      </p>
      <p aria-live="polite" className="sr-only">
        {shown && active?.byKeys
          ? `${fingerName(shown.finger)}: ${shown.wpm === null ? "no speed yet" : `${Math.round(shown.wpm)} wpm`}, ${
              shown.accuracy === null ? "no accuracy yet" : `${percent(shown.accuracy)} accuracy`
            }, ${shown.n} key presses.`
          : ""}
      </p>

      <ChartTable
        label="Speed and accuracy by finger"
        columns={["finger", "wpm", "accuracy", "key presses"]}
        rows={rows.map((f) => [
          fingerName(f.finger),
          f.wpm === null ? "–" : Math.round(f.wpm),
          f.accuracy === null ? "–" : percent(f.accuracy),
          f.n,
        ])}
      />
    </figure>
  );
}
