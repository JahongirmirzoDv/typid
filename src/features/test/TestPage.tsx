"use client";

import { useState } from "react";
import { WORDS_200 } from "@/content/words";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import type { WordSource } from "@/engine/types";
import { TypingArea, useRun, type FinishedRun, type Live } from "@/features/typing";
import { Button, Stat } from "@/ui";

function stream(seed: string): WordSource {
  const rng = createRng(seed);
  return { next: (count) => Array.from({ length: count }, () => ({ text: rng.pick(WORDS_200), sep: " " as const })) };
}

/** Placeholder test page used to prove the typing surface; replaced by the full test feature. */
export function TestPage() {
  const [live, setLive] = useState<Live | null>(null);
  const [result, setResult] = useState<FinishedRun | null>(null);
  const { session, attempt, restart } = useRun(
    (n) => new TypingSession(stream(`smoke-${n}`), { end: { kind: "time", seconds: 15 } }),
    "smoke",
  );

  const again = () => {
    setResult(null);
    setLive(null);
    restart();
  };

  return (
    <div className="flex flex-1 flex-col justify-center gap-6 py-10">
      {result ? (
        <div className="flex flex-wrap items-end gap-10">
          <Stat label="wpm" value={Math.round(result.stats.wpm)} accent size="lg" />
          <Stat label="acc" value={`${Math.round(result.stats.accuracy)}%`} accent size="lg" />
          <Stat label="raw" value={Math.round(result.stats.raw)} />
          <Stat label="consistency" value={result.stats.consistency === null ? "-" : `${Math.round(result.stats.consistency)}%`} />
        </div>
      ) : (
        <>
          <div className="h-8 font-mono text-2xl text-main" aria-live="off">
            {live?.remainingMs != null ? Math.ceil(live.remainingMs / 1000) : ""}
          </div>
          <TypingArea key={attempt} session={session} onFinish={setResult} onLive={setLive} />
        </>
      )}
      <div className="flex justify-center">
        <Button variant="ghost" onClick={again} aria-label="Restart test">
          restart
        </Button>
      </div>
    </div>
  );
}
