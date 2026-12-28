"use client";

import { useState } from "react";
import { getLayout } from "@/content/layouts";
import { useCourse } from "@/features/learn/useCourse";
import { modeInfo } from "@/features/practice/catalog";
import { resultNotes } from "@/features/practice/notes";
import { countsMissedWords } from "@/features/practice/PracticePlayer";
import { Runner, type Plan as RunPlan, type Run, type RunExtras } from "@/features/practice/Runner";
import type { PracticeContext } from "@/features/practice/types";
import { usePracticeData } from "@/features/practice/usePracticeData";
import { completeRun } from "@/features/progress/complete";
import { useSettings } from "@/store/settings";
import { Button } from "@/ui";
import { buildDrill, quoteCredit } from "./drill";
import type { Drill } from "./fast";
import { drillTitle } from "./labels";
import { PartHead, Waiting } from "./PartHead";

/** The names the three drills of a day go by, here and in the saved results ("today-speed"). */
const KICKER = { speed: "Speed drill", steady: "Steady drill", text: "Real text" } as const;

/**
 * One drill of a day for someone who types already: a kind of practice the
 * site has anyway, made as long as the day asks for. The same day gives the
 * same text, unless the learner asks for a new one.
 */
export function DrillPart({
  id,
  drill,
  day,
  onDone,
  onEmpty,
}: {
  id: keyof typeof KICKER;
  drill: Drill;
  /** The local day, which seeds the text. */
  day: string;
  /** `notes` are lines about this run for the result. */
  onDone(run: Run, notes: string[]): void;
  /** Called when there is nothing to type, so the session can move on. */
  onEmpty(): void;
}) {
  const layoutId = useSettings((s) => s.layout);
  const onError = useSettings((s) => s.onError);
  const backspace = useSettings((s) => s.backspace);
  const targetWpm = useSettings((s) => s.targetWpm);
  const { knownKeys } = useCourse();
  const layout = getLayout(layoutId);
  const needs = modeInfo(drill.mode)?.needs(drill.options) ?? {};
  const { ready, data } = usePracticeData({ modeId: drill.mode, needs, options: drill.options, layout: layout.id, enabled: true, version: 0 });

  if (!ready) return <Waiting>Getting your text ready…</Waiting>;
  return (
    <DrillRun
      id={id}
      drill={drill}
      context={(attempt) => ({
        ...data,
        seed: `today:${day}:${id}:${attempt}`,
        layout,
        knownKeys,
        rules: { onError, backspace },
        targetWpm,
        now: Date.now(),
        day,
        text: null,
      })}
      onDone={(run, extras, { built }) => {
        void completeRun({
          kind: "practice",
          mode: `today-${id}`,
          run,
          keepSeconds: true,
          info: { drill: drill.mode, ...drill.options },
          missedWords: countsMissedWords(drill.mode, run.stats, data.pools),
        }).catch(() => {});
        const credit = quoteCredit(built.quote);
        onDone(run, [...resultNotes({ modeId: drill.mode, ...run, ...extras, pace: built.pace }), ...(credit ? [credit] : [])]);
      }}
      onEmpty={onEmpty}
    />
  );
}

/** The drill itself, once everything it is made from is there. Its text is made once, and stays whatever arrives meanwhile. */
function DrillRun({
  id,
  drill,
  context,
  onDone,
  onEmpty,
}: {
  id: keyof typeof KICKER;
  drill: Drill;
  /** `attempt` counts the texts asked for after the day's own one. */
  context(attempt: number): Omit<PracticeContext, "options">;
  onDone(run: Run, extras: RunExtras, plan: RunPlan): void;
  onEmpty(): void;
}) {
  const [text, setText] = useState(() => {
    const first = context(0);
    return { attempt: 0, layout: first.layout, plan: buildDrill(drill, first) };
  });
  const showWpm = useSettings((s) => s.liveWpm);
  const showAccuracy = useSettings((s) => s.liveAccuracy);
  const { plan } = text;
  const title = id === "text" ? "A passage from a book" : drillTitle(drill.mode);

  if (!plan) {
    return (
      <div className="flex flex-col items-center gap-5 py-10 text-center">
        <p className="text-lg text-text">The text for this part could not be loaded. The rest of today does not need it.</p>
        <Button variant="primary" onClick={onEmpty}>
          Carry on
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PartHead kicker={`${KICKER[id]} · about ${drill.minutes} minutes`} title={title}>
        <p>{drill.why}</p>
        {plan.built.note && <p className="text-sm sm:text-base">{plan.built.note}</p>}
      </PartHead>
      <div className="mx-auto w-full max-w-4xl">
        <Runner
          key={text.attempt}
          plan={plan}
          modeId={drill.mode}
          title={title}
          layout={text.layout}
          autoFocus
          focusTick={0}
          showWpm={showWpm}
          showAccuracy={showAccuracy}
          lookSeconds={0}
          onDone={(run, extras) => onDone(run, extras, plan)}
          onNew={() => setText((t) => ({ ...t, attempt: t.attempt + 1, plan: buildDrill(drill, context(t.attempt + 1)) }))}
        />
      </div>
    </div>
  );
}
