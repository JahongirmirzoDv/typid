"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Pos } from "@/engine/vim/types";
import { capsOf } from "../box/caps";
import type { Stop } from "./hopTrial";

interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** "9G", "/( Enter" */
function short(keys: string): string {
  const labels = capsOf(keys).map((cap) => cap.label);
  return labels.join(labels.every((label) => label.length === 1) ? "" : " ");
}

/** Where a character is on the screen, inside `root`. Null where nothing is laid out, or the line is out of sight. */
function placeOf(root: HTMLElement, { line, col }: Pos, first: number): Place | null {
  const code = root.querySelectorAll(".vb-text > .vb-row > .vb-code")[line - first];
  if (!code) return null;
  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  // Columns count characters, and the page counts halves of the rare ones.
  let left = [...(code.textContent ?? "")].slice(0, col).join("").length;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const { length } = node.textContent ?? "";
    if (left < length) {
      const range = document.createRange();
      range.setStart(node, left);
      range.setEnd(node, left + 1);
      if (!range.getBoundingClientRect) return null;
      const box = range.getBoundingClientRect();
      const home = root.getBoundingClientRect();
      return { x: box.left - home.left, y: box.top - home.top, w: box.width, h: box.height };
    }
    left -= length;
  }
  // An empty line has no character to measure.
  const box = code.getBoundingClientRect();
  const home = root.getBoundingClientRect();
  return { x: box.left - home.left, y: box.top - home.top, w: 8, h: box.height };
}

/**
 * The short way, drawn over the text: a bow from each place to the next, with its keys at the end. Only a picture: the
 * same keys stand under the box.
 */
export function Trail({ from, stops, first }: { from: Pos; stops: readonly Stop[]; first: number }) {
  const layer = useRef<HTMLDivElement>(null);
  /** The keys are kept with the places, because a new way is drawn once before it is measured. */
  const [drawn, setDrawn] = useState<{ width: number; list: { place: Place; keys: string }[] }>({ width: 0, list: [] });

  useLayoutEffect(() => {
    const root = layer.current?.parentElement;
    if (!root) return;
    const measure = () => {
      const list = [{ at: from, keys: "" }, ...stops].flatMap(({ at, keys }) => {
        const place = placeOf(root, at, first);
        return place ? [{ place, keys: short(keys) }] : [];
      });
      setDrawn({ width: root.clientWidth, list: list.length === stops.length + 1 ? list : [] });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(root);
    return () => watcher.disconnect();
  }, [from, stops, first]);

  const { width, list } = drawn;
  return (
    <div ref={layer} aria-hidden data-trail className="pointer-events-none absolute inset-0 overflow-hidden rounded-theme">
      {list.length > 0 && (
        <svg className="absolute inset-0 size-full overflow-visible" fill="none">
          <rect x={list[0].place.x - 1} y={list[0].place.y} width={list[0].place.w + 2} height={list[0].place.h} rx={3} className="stroke-sub" strokeWidth={1.5} strokeDasharray="3 3" />
          {list.slice(1).map(({ place: to }, i) => {
            const a = list[i].place;
            const [x1, y1, x2, y2] = [a.x + a.w / 2, a.y, to.x + to.w / 2, to.y];
            const lift = Math.min(26, 10 + Math.abs(x2 - x1) / 12);
            return (
              <g key={i}>
                <path d={`M${x1} ${y1} C${x1} ${y1 - lift} ${x2} ${y2 - lift} ${x2} ${y2}`} className="stroke-success" strokeWidth={2} strokeLinecap="round" />
                <rect x={to.x - 1} y={to.y} width={to.w + 2} height={to.h} rx={3} className="stroke-success" strokeWidth={1.5} />
              </g>
            );
          })}
        </svg>
      )}
      {list.slice(1).map(({ place: to, keys }, i) => (
        <span
          key={i}
          className="absolute -translate-x-1/2 whitespace-nowrap rounded bg-success px-1.5 font-mono text-xs leading-5 text-bg"
          style={{ left: Math.min(Math.max(to.x + to.w / 2, 20), Math.max(20, width - 20)), top: Math.max(2, to.y - 22) }}
        >
          {keys}
        </span>
      ))}
    </div>
  );
}
