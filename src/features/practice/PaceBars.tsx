"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import { leadInWords, ownFraction, paceFraction, totalChars } from "./pace";
import type { Pace } from "./types";

/** Switches a transition off for learners who asked for less motion, by system setting or in Typid's settings. */
const CALM = "motion-reduce:transition-none [html[data-motion=reduce]_&]:transition-none";

interface Words {
  target: string;
  typed: string;
  sep: string;
}

export interface PaceBarsHandle {
  /** Call a few times a second with the session's words and the time typed so far. */
  update(words: readonly Words[], wordIndex: number, elapsedMs: number): void;
}

function Bar({ label, value, tone }: { label: string; value: number; tone: "main" | "sub" }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-xs text-sub sm:w-32">{label}</span>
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

/**
 * Two thin bars above the text: how far you are, and how far a steady typist
 * at the pace speed would be. With no pace there is only your own bar.
 */
export function PaceBars({ pace, ref }: { pace: Pace | undefined; ref?: Ref<PaceBarsHandle> }) {
  const [at, setAt] = useState({ own: 0, ghost: 0, lead: 0 });

  useImperativeHandle(
    ref,
    () => ({
      update(words, wordIndex, elapsedMs) {
        const total = totalChars(words);
        const own = ownFraction(words, wordIndex);
        const ghost = pace ? paceFraction(pace.wpm, elapsedMs, total) : 0;
        setAt({ own, ghost, lead: leadInWords(own, ghost, total) });
      },
    }),
    [pace],
  );

  const words = Math.abs(Math.round(at.lead));
  const started = at.own > 0 || at.ghost > 0;
  return (
    <div className="flex flex-col gap-1.5">
      <Bar label="You" value={at.own} tone="main" />
      {pace && <Bar label={`${pace.label}: ${Math.round(pace.wpm)} wpm`} value={at.ghost} tone="sub" />}
      {pace && (
        <p className="h-4 pl-27 font-mono text-xs tabular-nums text-sub sm:pl-35" aria-hidden>
          {!started ? "" : words === 0 ? "level" : `${words} ${words === 1 ? "word" : "words"} ${at.lead > 0 ? "ahead" : "behind"}`}
        </p>
      )}
    </div>
  );
}
