"use client";

import { useState } from "react";
import type { FingerStep as FingerStepDef } from "@/content/curriculum/types";
import { KeyQuiz, QuizSummary, type FirstTry } from "./KeyQuiz";
import type { StepProps } from "./shared";

/**
 * On a picture of two hands, pick the finger that presses each key. A missed
 * key is shown, then asked again a little later.
 */
export function FingerStep({ step, ctx, onDone }: StepProps<FingerStepDef>) {
  const [first, setFirst] = useState<FirstTry[] | null>(null);
  if (first) return <QuizSummary first={first} what="fingers" />;
  return (
    <KeyQuiz
      ctx={ctx}
      questions={step.keys.map((key) => ({ kind: "finger", key }))}
      repeatMisses
      onFinish={(answers) => {
        setFirst(answers);
        onDone({
          result: {
            id: step.id,
            kind: "finger",
            scored: false,
            correct: answers.filter((a) => a.correct).length,
            total: answers.length,
            wpm: null,
            passed: true,
          },
        });
      }}
    />
  );
}
