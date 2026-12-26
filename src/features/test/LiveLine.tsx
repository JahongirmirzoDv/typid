"use client";

import { useImperativeHandle, useState, type Ref } from "react";
import type { Live } from "@/features/typing";

export interface LiveLineHandle {
  /** Feed it the typing area's `onLive` summaries. */
  update(live: Live): void;
}

/**
 * The line above the text: time left or words done, and live speed and
 * accuracy when those settings are on. It keeps its own state, so a new
 * reading four times a second redraws this line and nothing else.
 */
export function LiveLine({
  mode,
  seconds,
  total,
  showWpm,
  showAccuracy,
  ref,
}: {
  mode: "time" | "count";
  /** Length of a timed test. */
  seconds: number;
  /** Words in a test of fixed length. */
  total: number | null;
  showWpm: boolean;
  showAccuracy: boolean;
  ref?: Ref<LiveLineHandle>;
}) {
  const [live, setLive] = useState<Live | null>(null);
  useImperativeHandle(ref, () => ({ update: setLive }), []);

  const running = live !== null && live.elapsedMs > 0;
  const main =
    mode === "time"
      ? String(live?.remainingMs != null ? Math.ceil(live.remainingMs / 1000) : seconds)
      : `${live?.wordsDone ?? 0}/${total ?? live?.wordsTotal ?? 0}`;

  return (
    <div
      className={`flex h-8 items-baseline gap-6 font-mono text-2xl tabular-nums ${running ? "text-main" : "text-sub"}`}
    >
      <span role="timer">
        <span className="sr-only">{mode === "time" ? "Seconds left: " : "Words typed: "}</span>
        {main}
      </span>
      {running && showWpm && (
        <span>
          <span className="sr-only">Speed: </span>
          {Math.round(live.wpm)}
          <span className="ml-1 text-sm text-sub">wpm</span>
        </span>
      )}
      {running && showAccuracy && (
        <span>
          <span className="sr-only">Accuracy: </span>
          {Math.floor(live.accuracy)}
          <span className="ml-0.5 text-sm text-sub">%</span>
        </span>
      )}
    </div>
  );
}
