"use client";

import { useState } from "react";
import type { PlaceStep as PlaceStepDef } from "@/content/curriculum/types";
import { missedFirstTime } from "../scoring";
import { KeyQuiz, QuizSummary, type FirstTry } from "./KeyQuiz";
import { storedAs, type StepProps } from "./shared";

/**
 * On a keyboard with no letters, click where each key lives. A missed key is
 * shown, then asked again a little later, so the step ends with every key found.
 */
export function PlaceStep({ step, ctx, onDone }: StepProps<PlaceStepDef>) {
  const [first, setFirst] = useState<FirstTry[] | null>(null);
  if (first) return <QuizSummary first={first} what="keys" />;
  return (
    <KeyQuiz
      ctx={ctx}
      questions={step.keys.map((key) => ({ kind: "place", key }))}
      repeatMisses
      onFinish={(answers) => {
        setFirst(answers);
        // A key that was forgotten goes back to the start of its timed reviews.
        for (const key of missedFirstTime(answers)) ctx.review(storedAs(ctx, key), false);
        onDone({
          result: {
            id: step.id,
            kind: "place",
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
