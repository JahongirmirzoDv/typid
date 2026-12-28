"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { describeRun, layoutChart, nearestIndex, type ErrorBar, type RunSeries } from "./chart";

export interface RunChartProps {
  /** Per-second numbers of the run: the shape of a stored result's `seconds`. */
  seconds: RunSeries;
  /** What the chart sits on, so the rings around its dots match: the page or a card. */
  surface?: "bg" | "surface";
  className?: string;
}

/** A bar that is rounded at its top (the data end) and square on its baseline. */
function barPath(b: ErrorBar): string {
  const r = Math.min(2, b.w / 2, b.h);
  const right = b.x + b.w;
  const bottom = b.y + b.h;
  return `M${b.x},${bottom}V${b.y + r}Q${b.x},${b.y} ${b.x + r},${b.y}H${right - r}Q${right},${b.y} ${right},${b.y + r}V${bottom}Z`;
}

function mistakes(count: number): string {
  return count === 1 ? "mistake" : "mistakes";
}

/** The little drawings that tie a legend or tooltip row to its mark. */
function Key({ kind }: { kind: "wpm" | "raw" | "errors" }) {
  return (
    <svg width="18" height="10" aria-hidden className="shrink-0">
      {kind === "wpm" && <line x1="1" y1="5" x2="17" y2="5" className="stroke-main" strokeWidth="2" strokeLinecap="round" />}
      {kind === "raw" && (
        <line x1="1" y1="5" x2="17" y2="5" className="stroke-sub" strokeWidth="1.5" strokeDasharray="5 4" strokeLinecap="round" />
      )}
      {kind === "errors" && <path d="M6,10V3Q6,1 8,1H10Q12,1 12,3V10Z" className="fill-error" />}
    </svg>
  );
}

/**
 * A run, second by second: speed as a solid line, raw speed as a dashed line,
 * and mistakes on their own strip underneath. Point at it, or focus it and use
 * the arrow keys, to read any second; "Show as table" lists them all. A run
 * whose mistakes are not known says nothing about them.
 */
export function RunChart({ seconds, surface = "bg", className = "" }: RunChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<{ index: number; byKeys: boolean } | null>(null);
  const [table, setTable] = useState(false);
  const summaryId = useId();
  const tableId = useId();

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => layoutChart(seconds, width), [seconds, width]);
  const count = seconds.wpm.length;
  const ring = surface === "bg" ? "stroke-bg" : "stroke-surface";

  if (count === 0) {
    return <p className={`text-sm text-sub ${className}`}>This run was too short to draw a chart.</p>;
  }

  const at = active && active.index < count ? active.index : null;
  const { plot, strip } = layout;
  const last = count - 1;

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = nearestIndex(layout, e.clientX - box.left);
    if (index >= 0) setActive({ index, byKeys: false });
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

  const readout =
    at === null
      ? null
      : {
          second: at + 1,
          wpm: Math.round(seconds.wpm[at] ?? 0),
          raw: Math.round(seconds.burst[at] ?? 0),
          errors: seconds.errors && (seconds.errors[at] ?? 0),
        };
  const flip = at !== null && layout.xs[at] > plot.x + plot.w * 0.6;

  return (
    <figure className={`m-0 ${className}`}>
      <figcaption className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-sub">
        <span className="flex items-center gap-1.5">
          <Key kind="wpm" /> wpm
        </span>
        <span className="flex items-center gap-1.5">
          <Key kind="raw" /> raw
        </span>
        {seconds.errors && (
          <span className="flex items-center gap-1.5">
            {strip ? (
              <>
                <Key kind="errors" /> mistakes
              </>
            ) : (
              "no mistakes"
            )}
          </span>
        )}
      </figcaption>

      <div
        ref={wrapRef}
        tabIndex={0}
        role="group"
        aria-label="Chart of your speed, second by second. Use the left and right arrow keys to read each second."
        aria-describedby={summaryId}
        className="relative touch-pan-y select-none rounded"
        onPointerMove={point}
        onPointerDown={point}
        // A mouse that leaves takes the readout with it; after a tap it stays until focus moves on.
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
      >
        <svg width={layout.width} height={layout.height} role="img" aria-label="Speed by second" className="block max-w-full font-mono">
          {/* Grid and speed axis: hairlines that stay behind the data. */}
          {layout.yTicks.map((t) => (
            <g key={t.value}>
              <line x1={plot.x} x2={plot.x + plot.w} y1={t.y} y2={t.y} className="stroke-line" strokeWidth="1" />
              <text x={plot.x - 8} y={t.y} dy="0.32em" textAnchor="end" fontSize="11" className="fill-sub">
                {t.value}
              </text>
            </g>
          ))}

          {/* Seconds axis, shared by the plot and the mistakes strip. */}
          {layout.xTicks.map((t) => (
            <text key={t.second} x={t.x} y={layout.axisY} textAnchor="middle" fontSize="11" className="fill-sub">
              {t.second}s
            </text>
          ))}

          {strip && (
            <g>
              <line x1={strip.x} x2={strip.x + strip.w} y1={strip.y + strip.h} y2={strip.y + strip.h} className="stroke-line" strokeWidth="1" />
              <text x={strip.x - 8} y={strip.y} dy="0.7em" textAnchor="end" fontSize="11" className="fill-sub">
                {layout.errorMax}
              </text>
              {layout.errorBars.map((b) => (
                <path key={b.index} d={barPath(b)} className="fill-error" />
              ))}
            </g>
          )}

          <path d={layout.rawPath} fill="none" className="stroke-sub" strokeWidth="1.5" strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
          <path d={layout.wpmPath} fill="none" className="stroke-main" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {at === null && (
            <circle cx={layout.wpmPoints[last].x} cy={layout.wpmPoints[last].y} r="4" className={`fill-main ${ring}`} strokeWidth="2" />
          )}

          {at !== null && (
            <g>
              <line
                x1={layout.xs[at]}
                x2={layout.xs[at]}
                y1={plot.y}
                y2={strip ? strip.y + strip.h : plot.y + plot.h}
                className="stroke-sub"
                strokeWidth="1"
              />
              <circle cx={layout.rawPoints[at].x} cy={layout.rawPoints[at].y} r="4" className={`fill-sub ${ring}`} strokeWidth="2" />
              <circle cx={layout.wpmPoints[at].x} cy={layout.wpmPoints[at].y} r="4" className={`fill-main ${ring}`} strokeWidth="2" />
            </g>
          )}
        </svg>

        {readout && at !== null && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 min-w-[7.5rem] rounded-theme border border-line bg-surface-2 px-3 py-2 text-xs shadow-lg"
            style={{
              top: plot.y + 4,
              left: flip ? undefined : layout.xs[at] + 12,
              right: flip ? layout.width - layout.xs[at] + 12 : undefined,
            }}
          >
            <div className="mb-1 font-mono text-sub">{readout.second}s</div>
            <div className="flex items-center gap-2">
              <Key kind="wpm" />
              <span className="font-mono text-sm font-semibold text-text">{readout.wpm}</span>
              <span className="text-sub">wpm</span>
            </div>
            <div className="flex items-center gap-2">
              <Key kind="raw" />
              <span className="font-mono text-sm font-semibold text-text">{readout.raw}</span>
              <span className="text-sub">raw</span>
            </div>
            {readout.errors !== null && (
              <div className="flex items-center gap-2">
                <Key kind="errors" />
                <span className="font-mono text-sm font-semibold text-text">{readout.errors}</span>
                <span className="text-sub">{mistakes(readout.errors)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <p id={summaryId} className="sr-only">
        {describeRun(seconds)}
      </p>
      <p aria-live="polite" className="sr-only">
        {readout && active?.byKeys
          ? `Second ${readout.second}: ${readout.wpm} wpm, raw ${readout.raw}${readout.errors === null ? "" : `, ${readout.errors} ${mistakes(readout.errors)}`}.`
          : ""}
      </p>

      <button
        type="button"
        aria-expanded={table}
        aria-controls={tableId}
        onClick={() => setTable((on) => !on)}
        className="mt-1 rounded px-1 text-xs text-sub underline-offset-4 hover:text-text hover:underline"
      >
        {table ? "Hide the table" : "Show as table"}
      </button>
      <div id={tableId}>
        {table && (
          <div tabIndex={0} role="region" aria-label="Speed by second, as a table" className="mt-2 max-h-64 overflow-auto rounded-theme border border-line">
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="sticky top-0 bg-surface text-sub">
                <tr>
                  <th scope="col" className="px-3 py-1.5 font-normal">
                    second
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-normal">
                    wpm
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-normal">
                    raw
                  </th>
                  {seconds.errors && (
                    <th scope="col" className="px-3 py-1.5 font-normal">
                      mistakes
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="text-text">
                {seconds.wpm.map((wpm, i) => (
                  <tr key={i} className="border-t border-line">
                    <th scope="row" className="px-3 py-1 font-normal text-sub">
                      {i + 1}
                    </th>
                    <td className="px-3 py-1">{Math.round(wpm)}</td>
                    <td className="px-3 py-1">{Math.round(seconds.burst[i] ?? 0)}</td>
                    {seconds.errors && <td className="px-3 py-1">{seconds.errors[i] ?? 0}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </figure>
  );
}
