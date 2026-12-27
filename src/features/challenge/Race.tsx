"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useRestartEvent } from "@/features/practice/useEnter";
import type { Completed } from "@/features/progress/complete";
import { testTypeLabel, type RunExtra } from "@/features/test/config";
import { TestStage, Waiting } from "@/features/test/TestStage";
import { useSettingsReady } from "@/features/test/useTestData";
import { recordTest, useTestRun } from "@/features/test/useTestRun";
import type { FinishedRun, TypingAreaHandle } from "@/features/typing";
import { ButtonLink, EmptyState, PageHeader, toast } from "@/ui";
import { challengeFrom, textMark, type Challenge } from "./challenge";
import { invitation } from "./ghost";
import { RaceBars, type RaceBarsHandle } from "./RaceBars";
import { RaceResult } from "./RaceResult";

/** Why there is no race, and the way to a test instead. */
export function NoRace({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <EmptyState title={title}>
      {children}
      <ButtonLink href="/" variant="primary">
        Take a test
      </ButtonLink>
    </EmptyState>
  );
}

interface Done {
  runKey: string;
  run: FinishedRun;
  back: Challenge | null;
  completed: Completed | null;
}

/**
 * A race against a friend's recorded run: the same text under the challenger's
 * test settings and difficulty, and then who won. The learner's own test
 * settings are neither used nor changed; how a mistake is handled (`onError`,
 * `backspace`) stays the way they type everywhere else.
 */
export function Race({ challenge }: { challenge: Challenge }) {
  const { config, difficulty, seed, quoteId } = challenge;
  const ready = useSettingsReady();
  const test = useTestRun({ config, difficulty, seed, quoteId }, ready);
  const { session, runKey, quote, quotes } = test;
  const [done, setDone] = useState<Done | null>(null);
  const areaRef = useRef<TypingAreaHandle>(null);
  const barsRef = useRef<RaceBarsHandle>(null);

  /** True when the word lists or the quote are no longer what the challenger typed. */
  const changed = useMemo(
    () => session.words.length > 0 && textMark(session.words, config.mode) !== challenge.text,
    [session, config.mode, challenge.text],
  );

  const again = () => {
    setDone(null);
    test.restart();
  };
  useRestartEvent(() => {
    again();
    window.setTimeout(() => areaRef.current?.focus(), 0);
  });

  const extra: RunExtra = { quoteId: quote?.id, quoteLength: quote?.length, challenge: true };

  const finish = (run: FinishedRun) => {
    setDone({ runKey, run, back: challengeFrom({ config, seed, quoteId: quoteId ?? undefined, difficulty }, run), completed: null });
    // An ordinary test in the history. The link names the quote, not a length to pick one by, so that is the quote's own.
    recordTest(run, quote ? { ...config, quoteLength: quote.length } : config, difficulty, extra)
      .then((completed) => setDone((shown) => (shown && shown.run === run ? { ...shown, completed } : shown)))
      .catch(() => toast("This result could not be saved on this device.", "error"));
  };

  if (done && done.runKey === runKey) {
    return <RaceResult challenge={challenge} run={done.run} back={done.back} completed={done.completed} onAgain={again} />;
  }

  /** True when the passages are here and the challenger's is not among them. */
  const lost = config.mode === "quote" && quote === null && quotes !== null && quotes.length > 0;
  let stage: ReactNode = null;
  if (session.words.length > 0) {
    stage = (
      <TestStage
        ref={areaRef}
        test={test}
        config={config}
        onFinish={finish}
        onRestart={again}
        onLive={(live) => barsRef.current?.update(session.words, session.wordIndex, live.elapsedMs)}
        label="Typing race. Type the words shown. Press Tab, then Enter, to start again with the same text."
        restartLabel="Start again"
      >
        <RaceBars key={runKey} ref={barsRef} challenge={challenge} />
      </TestStage>
    );
  } else if (quotes && !lost) {
    stage = <Waiting>The passage could not be loaded. Check your connection and reload the page.</Waiting>;
  } else if (!lost) {
    stage = <Waiting>{config.mode === "quote" ? "Finding the passage…" : "Getting the words ready…"}</Waiting>;
  }

  return (
    <>
      {/* A name can be twenty wide letters without a space: it breaks rather than widen the page. */}
      <div className="dim-while-typing wrap-anywhere">
        <PageHeader title={invitation(challenge)} lead={`The test: ${testTypeLabel(config, difficulty, extra)}. The race starts with your first key.`} />
        {changed && (
          <p className="mb-6 text-sm text-text">
            The text has changed a little since {challenge.name || "your friend"} typed it. You can still race.
          </p>
        )}
      </div>
      {stage}
      {/* On the page before there is anything to say, so that the message is read out when it comes. */}
      <div role="status">{lost && <NoRace title="This passage is no longer on Typid. Ask your friend for a new challenge." />}</div>
    </>
  );
}
