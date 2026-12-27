"use client";

import { Crown, Repeat } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Completed } from "@/features/progress/complete";
import { useEnterKey } from "@/features/practice/useEnter";
import { failReason, formatDuration } from "@/features/test/config";
import { resultFigures } from "@/features/test/share";
import type { FinishedRun } from "@/features/typing";
import { Button, ButtonLink, Card, Kbd, Stat } from "@/ui";
import type { Challenge } from "./challenge";
import { ChallengeButton } from "./ChallengeButton";
import { outcome, verdict } from "./ghost";

interface Side {
  name: string;
  wpm: number;
  accuracy: number;
  durationMs: number;
  won: boolean;
}

function SideCard({ side, showTime }: { side: Side; showTime: boolean }) {
  return (
    <Card data-side className="flex min-w-0 flex-col gap-4">
      <h2 className="flex items-center gap-2 font-medium text-text">
        <span className="truncate">{side.name}</span>
        {side.won && <Crown aria-hidden size={16} className="shrink-0 text-main" />}
      </h2>
      <Stat label="wpm" value={side.wpm} accent={side.won} size="lg" />
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <Stat label="accuracy" value={`${side.accuracy}%`} />
        {showTime && <Stat label="time" value={formatDuration(side.durationMs)} />}
      </div>
    </Card>
  );
}

/** How a race ended: who won, both results side by side, and what to do next. */
export function RaceResult({
  challenge,
  run,
  back,
  completed,
  onAgain,
}: {
  challenge: Challenge;
  run: FinishedRun;
  /** The challenge this run makes in return, where it makes one. */
  back: Challenge | null;
  /** What saving the run found out (personal best); `null` until it is saved. */
  completed: Completed | null;
  /** Start over with the same text. */
  onAgain(): void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEnterKey(onAgain);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const own = resultFigures(run.stats, false);
  const failure = run.failed ? failReason(run.record) : null;
  const said = failure
    ? { title: "This run ended early.", detail: `${failure.rule} ${failure.detail} Try the same text again.` }
    : verdict(own.wpm, challenge);
  const ended = run.failed ? null : outcome(own.wpm, challenge.wpm);

  return (
    <div className="flex flex-col gap-8 pt-6">
      <div className="wrap-anywhere">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-text outline-none! sm:text-3xl">
          {said.title}
        </h1>
        <p className="mt-2 text-sub">{said.detail}</p>
        {completed?.isBest && (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-text">
            <Crown aria-hidden size={16} className="text-main" />
            Personal best
          </p>
        )}
      </div>

      <div className="grid max-w-2xl grid-cols-2 gap-4">
        <SideCard
          side={{ name: "You", wpm: own.wpm, accuracy: own.accuracy ?? 0, durationMs: run.stats.durationMs, won: ended === "won" }}
          showTime={challenge.config.mode !== "time"}
        />
        <SideCard
          side={{ ...challenge, name: challenge.name || "Your friend", won: ended === "lost" }}
          showTime={challenge.config.mode !== "time"}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={onAgain}>
          <Repeat aria-hidden size={16} />
          Try again <Kbd>Enter</Kbd>
        </Button>
        {back && <ChallengeButton challenge={back} label="Send it back" />}
        <ButtonLink href="/" variant="ghost">
          Take a test of your own
        </ButtonLink>
      </div>
    </div>
  );
}
