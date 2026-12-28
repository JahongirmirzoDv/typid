"use client";

import type { EditorStep as EditorStepDef } from "@/content/curriculum/types";
import { EditorExercise } from "@/features/editor-sim";
import css from "../lesson.module.css";
import type { StepProps } from "./shared";

/** Editing keys and shortcuts, practised in a real text box. Unscored. */
export function EditorStep({ step, onDone }: StepProps<EditorStepDef>) {
  return (
    <div className={`mx-auto w-full max-w-3xl ${css.editor}`}>
      <EditorExercise
        tasks={step.tasks}
        onDone={({ completed, total }) =>
          onDone({
            result: { id: step.id, kind: "editor", scored: false, correct: completed, total, wpm: null, passed: true },
          })
        }
      />
    </div>
  );
}
