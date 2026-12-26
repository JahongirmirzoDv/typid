"use client";

import { useState } from "react";
import { Button, PageHeader } from "@/ui";
import { EditorExercise, type EditorExerciseResult } from "./EditorExercise";
import { SAMPLE_EDITOR_TASKS } from "./samples";

/** Review page for the practice editor: three sample tasks and what `onDone` reported. */
export function EditorDevPage() {
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<EditorExerciseResult | null>(null);

  const again = () => {
    setResult(null);
    setRun((r) => r + 1);
  };

  return (
    <div className="pb-16">
      <PageHeader
        title="Practice editor"
        lead="A safe text box for practising the editing keys. These three sample tasks are here for review."
      />
      <div className="max-w-3xl">
        <EditorExercise key={run} tasks={SAMPLE_EDITOR_TASKS} onDone={setResult} />
        {result && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <p className="font-mono text-sm tabular-nums text-sub">
              onDone: completed {result.completed}, total {result.total}
            </p>
            <Button variant="secondary" onClick={again}>
              Start again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
