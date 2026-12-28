"use client";

import { useState } from "react";
import type { Mark } from "@/features/learn/steps/shared";
import type { VimDone } from "../scoring";
import { checkWords, rightInCheck } from "./afterTry";
import { CoachedBox } from "./CoachedBox";
import { Count } from "./parts";
import { QuestionView } from "./QuestionView";
import type { CheckItem } from "./steps";

export interface CheckViewProps {
  row: readonly CheckItem[];
  /** What was done of it before the page was loaded again. */
  before: readonly VimDone[];
  seed: string;
  met: ReadonlySet<string>;
  onDone(n: number, entry: VimDone): void;
  onEnd(): void;
}

/** The tasks and questions of a check in one row: no help, and the first try counts. */
export function CheckView({ row, before, seed, met, onDone, onEnd }: CheckViewProps) {
  const [at, setAt] = useState(before.length);
  const [marks, setMarks] = useState<readonly Mark[]>(() => row.map((_, i) => (before[i] ? (before[i].right ? "right" : "wrong") : "todo")));
  /** What came of the task on the screen. */
  const [verdict, setVerdict] = useState<{ text: string; right: boolean } | null>(null);
  const item = row[at];
  const last = at + 1 >= row.length;
  const nextLabel = last ? "See your result" : "Next";

  const done = (entry: VimDone) => {
    setMarks((all) => all.map((mark, i) => (i === at ? (entry.right ? "right" : "wrong") : mark)));
    onDone(at, entry);
  };
  const next = () => {
    setVerdict(null);
    if (last) onEnd();
    else setAt(at + 1);
  };

  const count = (
    <Count
      what={item.kind === "task" ? "Task" : "Question"}
      at={at}
      marks={marks}
      aside={
        <p role="status" className={`min-h-5 text-sm ${verdict?.right ? "text-success" : "text-main"}`}>
          {verdict?.text}
        </p>
      }
    />
  );
  return item.kind === "task" ? (
    <div className="flex flex-col gap-4">
      {count}
      <CoachedBox
        key={at}
        task={item.task}
        hint="unaided"
        met={met}
        nextLabel={nextLabel}
        onFirst={(t, ms) => {
          const right = rightInCheck(t);
          setVerdict({ text: checkWords(t), right });
          done({ kind: "task", finished: t.reached, right, ms });
        }}
        onNext={next}
      />
    </div>
  ) : (
    <div className="flex flex-col gap-4">
      {count}
      <QuestionView key={at} question={item.question} seed={`${seed} ${at}`} nextLabel={nextLabel} onDone={done} onNext={next} />
    </div>
  );
}
