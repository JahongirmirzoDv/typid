"use client";

import { Flame } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { CALM, GoalRing } from "./GoalRing";
import { useBadgeSync, useStatus, useTodaySync } from "./useStatus";

const BUBBLE =
  "pointer-events-none absolute right-0 top-full z-40 mt-2 w-max max-w-[min(16rem,calc(100vw-2rem))] rounded-theme border border-line bg-surface-2 px-2.5 py-1.5 text-left font-sans text-xs font-normal leading-snug text-text shadow-lg";

/**
 * One reading in the header, with a tooltip that explains it on hover. The
 * tooltip is for the eye only; keyboard and screen-reader users get the same
 * sentences from the link's description.
 */
function Reading({ tip, children }: { tip: string; children: ReactNode }) {
  return (
    <span className="group/reading relative flex items-center gap-1">
      {children}
      <span
        aria-hidden
        className={`${BUBBLE} opacity-0 transition-opacity ${CALM} group-hover/reading:opacity-100 group-focus-visible/status:hidden`}
      >
        {tip}
      </span>
    </span>
  );
}

/**
 * The learner's streak, daily goal and level, small enough for the header.
 * Links to the stats page. Renders nothing until saved progress has loaded.
 */
export function HeaderStatus() {
  useTodaySync();
  useBadgeSync();
  const status = useStatus();
  const tipId = useId();
  if (!status) return null;

  return (
    <div className="dim-while-typing relative flex shrink-0">
      <Link
        href="/stats/"
        aria-describedby={tipId}
        className="peer group/status flex items-center gap-2.5 rounded-md px-1.5 py-1.5 text-sm text-sub transition-colors hover:text-text sm:gap-3 sm:px-2"
      >
        <Reading tip={status.streakTip}>
          <Flame
            aria-hidden
            size={16}
            strokeWidth={2}
            className={status.practisedToday ? "fill-main text-main" : undefined}
          />
          <span aria-hidden className="font-mono tabular-nums">
            {status.streakDays}
          </span>
          <span className="sr-only">{status.streakLabel}.</span>
        </Reading>

        <Reading tip={status.goalTip}>
          <GoalRing value={status.goalValue} label={`${status.goalLabel}.`} size={18} stroke={3} />
        </Reading>

        <Reading tip={status.levelTip}>
          <span aria-hidden className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs tabular-nums">
            <span className="mr-1">lv</span>
            <span className="text-text">{status.level}</span>
          </span>
          <span className="sr-only">{status.levelLabel}.</span>
        </Reading>

        <span className="sr-only">Open your stats.</span>
      </Link>

      {/* Shown on keyboard focus, and read out as the link's description. */}
      <span id={tipId} role="tooltip" className={`${BUBBLE} hidden flex-col gap-1 peer-focus-visible:flex`}>
        <span>{status.streakTip}</span>
        <span>{status.goalTip}</span>
        <span>{status.levelTip}</span>
      </span>
    </div>
  );
}
