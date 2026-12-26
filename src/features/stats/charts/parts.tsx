"use client";

import { useCallback, useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";

/** Switches a transition off for learners who asked for less motion, by system setting or in Typid's settings. */
export const CALM = "motion-reduce:transition-none [html[data-motion=reduce]_&]:transition-none";

/**
 * The width of an element, kept up to date as the page is resized. Charts lay
 * themselves out from it. Pass the first value as the element's `ref`.
 */
export function useWidth<T extends HTMLElement>(initial = 640): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [width, setWidth] = useState(initial);

  const ref = useCallback((node: T | null) => {
    setEl(node);
    // Measured as soon as the element exists, so the first paint is already the right size.
    const w = node ? Math.round(node.getBoundingClientRect().width) : 0;
    if (w > 0) setWidth(w);
  }, []);

  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);

  return [ref, width];
}

/** The box a chart shows beside the mark being read. It adds to what is on the page; it never holds the only copy. */
export function ReadoutBox({ style, children }: { style: CSSProperties; children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-10 w-max max-w-[15rem] rounded-theme border border-line bg-surface-2 px-3 py-2 text-xs shadow-lg"
      style={style}
    >
      {children}
    </div>
  );
}

/** One line of a read-out: the number first and strong, then what it is. */
export function ReadoutRow({ swatch, value, label }: { swatch?: ReactNode; value: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2">
      {swatch}
      <span className="font-mono text-sm font-semibold text-text">{value}</span>
      <span className="text-sub">{label}</span>
    </div>
  );
}

/**
 * Every chart's twin: the same numbers as a table, behind a small switch, for
 * people who would rather read than point (and for screen readers).
 */
export function ChartTable({
  label,
  columns,
  rows,
}: {
  /** What the table lists, e.g. "Tests in this range". */
  label: string;
  columns: readonly string[];
  /** One list of cells per row; the first cell is the row's heading. */
  rows: readonly (readonly (string | number)[])[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((on) => !on)}
        className="mt-2 rounded px-1 text-xs text-sub underline-offset-4 hover:text-text hover:underline"
      >
        {open ? "Hide the table" : "Show as table"}
      </button>
      <div id={id}>
        {open && (
          <div
            tabIndex={0}
            role="region"
            aria-label={`${label}, as a table`}
            className="relative mt-2 max-h-64 overflow-auto rounded-theme border border-line"
          >
            <table className="w-full text-left font-mono text-xs tabular-nums">
              <thead className="sticky top-0 bg-surface-2 text-sub">
                <tr>
                  {columns.map((c) => (
                    <th key={c} scope="col" className="whitespace-nowrap px-3 py-1.5 font-normal">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="text-text">
                {rows.map((cells, i) => (
                  <tr key={i} className="border-t border-line">
                    {cells.map((cell, j) =>
                      j === 0 ? (
                        <th key={j} scope="row" className="whitespace-nowrap px-3 py-1 font-normal text-sub">
                          {cell}
                        </th>
                      ) : (
                        <td key={j} className="whitespace-nowrap px-3 py-1">
                          {cell}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
