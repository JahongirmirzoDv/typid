"use client";

import { useState } from "react";
import { countMarks } from "@/features/learn/steps/shared";
import { isFirstTry } from "../types";
import { CoachedBox } from "./CoachedBox";
import { Count, type StepViewProps } from "./parts";
import { QuestionView } from "./QuestionView";

/** Tasks one after another in the box. */
export function DoView({ step, from, met, leave, onDone, onEnd }: StepViewProps<"do">) {
  const [at, setAt] = useState(from);
  const total = step.tasks.length;
  const last = at + 1 >= total;
  return (
    <div className="flex flex-col gap-4">
      {total > 1 && <Count what="Task" at={at} marks={countMarks(at, total)} />}
      <CoachedBox
        key={at}
        task={step.tasks[at]}
        hint={step.hint}
        met={met}
        nextLabel={last ? leave : "Next"}
        practise
        onFirst={(t, ms) => onDone(at, { kind: "task", finished: t.reached, right: isFirstTry(t) || (step.hint === "guided" && t.reached), ms })}
        onNext={() => (last ? onEnd() : setAt(at + 1))}
      />
    </div>
  );
}

/** Questions one after another. `seed` mixes the choices. */
export function AskView({ step, from, leave, seed, onDone, onEnd }: StepViewProps<"ask"> & { seed: string }) {
  const [at, setAt] = useState(from);
  const total = step.questions.length;
  const last = at + 1 >= total;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      {total > 1 && <Count what="Question" at={at} marks={countMarks(at, total)} />}
      <QuestionView
        key={at}
        question={step.questions[at]}
        seed={`${seed} ${step.id} ${at}`}
        nextLabel={last ? leave : "Next"}
        onDone={(entry) => onDone(at, entry)}
        onNext={() => (last ? onEnd() : setAt(at + 1))}
      />
    </div>
  );
}
