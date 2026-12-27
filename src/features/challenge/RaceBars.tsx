"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import type { WordState } from "@/engine/types";
import type { Challenge } from "./challenge";
import { standing, type Standing } from "./ghost";

/** Switches a transition off for learners who asked for less motion, by system setting or in Typid's settings. */
const CALM = "motion-reduce:transition-none [html[data-motion=reduce]_&]:transition-none";

export interface RaceBarsHandle {
  /** Call a few times a second with the session's words and the time typed so far. */
  update(words: readonly WordState[], wordIndex: number, elapsedMs: number): void;
}

function Bar({ label, value, tone }: { label: string; value: number; tone: "main" | "sub" }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 truncate text-xs text-sub sm:w-36">{label}</span>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ease-linear ${CALM} ${tone === "main" ? "bg-main" : "bg-sub"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const START: Standing = { own: 0, theirs: 0, finished: false, lead: "" };

/**
 * Two thin bars above the text: how far you are, and how far the challenger
 * was at this moment of their run.
 */
export function RaceBars({ challenge, ref }: { challenge: Challenge; ref?: Ref<RaceBarsHandle> }) {
  const [at, setAt] = useState(START);
  useImperativeHandle(
    ref,
    () => ({ update: (words, wordIndex, elapsedMs) => setAt(standing(challenge, words, wordIndex, elapsedMs)) }),
    [challenge],
  );

  const them = challenge.name || "Your friend";
  return (
    <div className="flex flex-col gap-1.5">
      <Bar label="You" value={at.own} tone="main" />
      <Bar label={them} value={at.theirs} tone="sub" />
      <p className="flex h-4 pl-27 font-mono text-xs tabular-nums text-sub sm:pl-39" aria-hidden>
        {at.finished ? (
          <>
            {/* A long name gives way on a phone, not what is said about it. */}
            <span className="truncate">{them}</span>
            <span className="shrink-0 whitespace-pre"> has finished.</span>
          </>
        ) : (
          at.lead
        )}
      </p>
    </div>
  );
}
