"use client";

import { useImperativeHandle, useMemo, useRef, type Ref } from "react";
import type { VimTask } from "@/content/vim/types";
import { startTask } from "@/engine/vim/task";
import type { VimState } from "@/engine/vim/types";
import "./box.css";
import { compareTexts, lineMoved } from "./compare";
import { TextSurface } from "./surface";
import { lookOfMarked } from "./VimStill";
import { describeMarked } from "./words";

export interface GoalHandle {
  /** Compares it with the text as it is now. */
  show(state: VimState): void;
}

/** The text to reach, beside the box. What still differs is marked, and lines that are right step back. */
export function Goal({ ref, task, title, rows, small }: { ref: Ref<GoalHandle>; task: VimTask; title: string; rows: number; small: boolean }) {
  const mount = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLParagraphElement>(null);
  const surface = useRef<TextSurface | null>(null);
  const drawn = useRef<{ lines: readonly string[]; top: number } | null>(null);
  const look = useMemo(() => lookOfMarked(task.goal, task.mode), [task]);
  const mover = useMemo(() => look.cursor?.line ?? lineMoved(look.lines, startTask(task)), [look, task]);

  useImperativeHandle(
    ref,
    () => ({
      show({ lines, top, options }) {
        if (!mount.current) return;
        // Most keys change no text.
        if (surface.current && drawn.current?.lines === lines && drawn.current.top === top) return;
        surface.current ??= new TextSurface(mount.current);
        drawn.current = { lines, top };
        const compared = compareTexts(look.lines, lines, mover);
        const from = Math.min(top, Math.max(0, look.lines.length - options.height));
        surface.current.draw({ ...look, top: from, height: options.height, compared: compared.lines, goneAtEnd: compared.goneAtEnd });

        const differs = compared.lines.flatMap((l, i) => (l.isNew || l.gone > 0 || l.ranges.length > 0 ? [i] : []));
        const outside = differs.length > 0 && differs.every((i) => i < from || i >= from + options.height);
        const goes = compared.goneAtEnd > 0 || compared.lines.some((l) => l.gone > 0);
        more.current!.textContent = outside ? `The place to change is on line ${differs[0] + 1}.` : goes ? "The dashed line shows where lines have to go away." : "";
      },
    }),
    [look, mover],
  );

  return (
    <figure className="m-0 flex min-w-0 flex-col">
      <figcaption className="mb-2 text-sm text-sub">{title}</figcaption>
      <div className="sr-only">
        {describeMarked(task.goal).map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
      <div aria-hidden data-size={small ? "sm" : "md"} data-mode={task.mode} translate="no" className="vb-still rounded-theme border border-dashed border-line" style={{ "--vb-rows": rows } as React.CSSProperties}>
        <div className="vb-window cursor-default!">
          <div ref={mount} className="vb-text" />
        </div>
      </div>
      <p ref={more} className="mt-2 min-h-5 text-sm leading-5 text-main" />
    </figure>
  );
}
