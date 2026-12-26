"use client";

import { ArrowLeft } from "lucide-react";
import { useRef } from "react";
import { WORDS_200 } from "@/content/words";
import { wordStream } from "@/engine/generate";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import { LiveLine, type LiveLineHandle } from "@/features/test/LiveLine";
import { TypingArea, useRun, type FinishedRun } from "@/features/typing";
import { Button } from "@/ui";
import type { PlacementSeconds } from "./start";

/**
 * The placement test: common words against the clock, with mistakes shown and
 * typing carrying on past them. The same seed always gives the same words.
 */
export function Placement({
  seconds,
  seed,
  onFinish,
  onBack,
  onSkip,
}: {
  seconds: PlacementSeconds;
  /** Decides the words. A new seed is a new test. */
  seed: string;
  onFinish(run: FinishedRun): void;
  onBack(): void;
  onSkip(): void;
}) {
  const liveRef = useRef<LiveLineHandle>(null);
  const { session } = useRun(
    () =>
      new TypingSession(wordStream(WORDS_200, createRng(`placement:${seed}`)), {
        end: { kind: "time", seconds },
        onError: "continue",
        backspace: "free",
        fail: "none",
      }),
    `${seconds}|${seed}`,
  );

  return (
    <div className="flex flex-col gap-3">
      {/* The countdown alone: a first test is calmer without a live score. */}
      <LiveLine ref={liveRef} mode="time" seconds={seconds} total={null} showWpm={false} showAccuracy={false} />
      <TypingArea
        session={session}
        lines={3}
        onFinish={onFinish}
        onLive={(live) => liveRef.current?.update(live)}
        label={`Placement test. Type the words shown for ${seconds} seconds. The clock starts with your first key.`}
      />
      <div className="dim-while-typing mt-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden className="size-4" />
          Back
        </Button>
        <Button variant="ghost" onClick={onSkip}>
          Skip the test
        </Button>
      </div>
    </div>
  );
}
