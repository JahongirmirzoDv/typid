"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import type { KeyKnowledge } from "@/engine/mastery";
import { KnowledgeRecorder, type KnowledgeEvent } from "@/features/learn/knowledge";
import { completeRun } from "@/features/progress/complete";
import { useUi } from "@/store/ui";
import type { Exercise, ExerciseId } from "./exercises";
import { allLetters } from "./keyset";
import { reviewEvents, roundRun, runMode, scoreRound, type Answer, type RoundScore } from "./score";
import type { Look } from "./useLook";
import type { ViewProps } from "./useQuestions";
import { Dictation } from "./views/Dictation";
import { FillKeyboard } from "./views/FillKeyboard";
import { FindKey } from "./views/FindKey";
import { FingerSweep } from "./views/FingerSweep";
import { NameKey } from "./views/NameKey";
import { Neighbours } from "./views/Neighbours";
import { PlaceLetter } from "./views/PlaceLetter";
import { WhichFinger } from "./views/WhichFinger";

const VIEWS: Readonly<Record<ExerciseId, ComponentType<ViewProps>>> = {
  find: FindKey,
  place: PlaceLetter,
  name: NameKey,
  finger: WhichFinger,
  sweep: FingerSweep,
  neighbours: Neighbours,
  fill: FillKeyboard,
  dictation: Dictation,
};

/** What a finished round hands back. */
export interface RoundResult {
  score: RoundScore;
  /** Keys that were never asked because the time ran out (Fill the keyboard). */
  unreached: readonly string[];
  durationMs: number;
  /** Epoch ms when the round ended. */
  at: number;
}

interface Message {
  text: string;
  tone: "right" | "wrong" | "info";
  /** Counts messages, so the same words twice in a row are still announced. */
  n: number;
}

/**
 * Runs one round of an exercise: draws it, tells the learner right or wrong,
 * collects the answers, and at the end saves what was learned about each key
 * and records the round as a finished run.
 */
export function Round({
  exercise,
  look,
  keys,
  asked,
  knowledge,
  seed,
  startedAt,
  onDone,
  onSaved,
}: {
  exercise: Exercise;
  look: Look;
  /** The keys in play. */
  keys: readonly string[];
  /** The keys to ask about: all of `keys`, or only the ones being practised again. */
  asked: readonly string[];
  /** What was known about the keys when the round started. */
  knowledge: readonly KeyKnowledge[];
  /** Epoch ms when the round started. */
  seed: number;
  /** `performance.now()` when the round started. */
  startedAt: number;
  onDone(result: RoundResult): void;
  /** Called once the round's knowledge is stored, so lists can be read again. */
  onSaved(): void;
}) {
  const layoutId = look.layout.id;
  const recorder = useRef<KnowledgeRecorder | null>(null);
  const answers = useRef<Answer[]>([]);
  const finished = useRef(false);
  const [message, setMessage] = useState<Message | null>(null);

  const record = (events: readonly KnowledgeEvent[]) => {
    recorder.current ??= new KnowledgeRecorder(layoutId);
    for (const event of events) recorder.current.add(event);
  };

  const report: ViewProps["report"] = (answer, events) => {
    if (finished.current) return;
    answers.current.push(answer);
    record(events);
  };

  const say: ViewProps["say"] = (text, tone) => {
    setMessage((last) => ({ text, tone, n: (last?.n ?? 0) + 1 }));
  };

  const finish: ViewProps["finish"] = (unreached = []) => {
    if (finished.current) return;
    finished.current = true;
    useUi.getState().setHandsOn(false);
    const at = Date.now();
    const durationMs = Math.max(0, Math.round(performance.now() - startedAt));
    const given = answers.current;
    const score = scoreRound(given, unreached);

    const byKey: Record<string, KeyKnowledge> = {};
    for (const k of knowledge) byKey[k.key] = k;
    record(reviewEvents(given, byKey, at));
    const pending = recorder.current;

    onDone({ score, unreached: [...unreached], durationMs, at });

    // Saving happens after the result is on screen; a full or blocked database must not hold it up.
    void (async () => {
      try {
        await pending?.flush(at);
      } catch {
        // The round still counts on screen; the lights just do not move this time.
      }
      try {
        await completeRun({
          kind: "recall",
          mode: runMode(exercise.id, allLetters(look.layout), asked),
          run: roundRun(given, score, durationMs),
          info: { keys: asked.length, right: score.correct, asked: score.total },
          learn: false,
          at,
        });
      } catch {
        // Same: nothing to show the learner.
      }
      onSaved();
    })();
  };

  // The answers are timed: work that can wait, waits until the round is over or left.
  useEffect(() => {
    useUi.getState().setHandsOn(true);
    return () => useUi.getState().setHandsOn(false);
  }, []);

  // A round left half way still keeps what its answers showed.
  useEffect(() => {
    return () => {
      const pending = recorder.current;
      if (!finished.current && pending && pending.pending > 0) void pending.flush(Date.now()).catch(() => {});
    };
  }, []);

  const View = VIEWS[exercise.id];
  return (
    <div className="flex flex-col gap-5">
      <View
        layout={look.layout}
        shape={look.shape}
        legends={look.legends}
        six={look.six}
        keys={keys}
        asked={asked}
        knowledge={knowledge}
        seed={seed}
        startedAt={startedAt}
        report={report}
        finish={finish}
        say={say}
      />
      <p role="status" aria-live="polite" aria-atomic="true" className="flex min-h-12 items-start justify-center gap-2 text-center">
        {message && message.text !== "" && (
          <>
            {message.tone === "right" && <Check aria-hidden size={20} className="mt-0.5 shrink-0 text-success" />}
            {message.tone === "wrong" && <X aria-hidden size={20} className="mt-0.5 shrink-0 text-error" />}
            <span className={message.tone === "wrong" ? "text-text" : "text-sub"}>
              {message.text}
              {message.n % 2 === 1 ? "\u00a0" : ""}
            </span>
          </>
        )}
      </p>
    </div>
  );
}
