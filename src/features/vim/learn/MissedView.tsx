"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { countMarks } from "@/features/learn/steps/shared";
import { Button, Kbd } from "@/ui";
import { VimStill } from "../box";
import { useHeadingFocus } from "../practice/Choices";
import { useDoneKeys } from "../practice/useDoneKeys";
import { Ticked } from "../Ticked";
import { CoachedBox } from "./CoachedBox";
import { Count, Counted } from "./parts";
import { bare, choicesAreTexts } from "./QuestionView";
import type { CheckItem } from "./steps";

export interface MissedViewProps {
  items: readonly CheckItem[];
  met: ReadonlySet<string>;
  /** What the button after the last one says. */
  leave: string;
  /** Time spent on one of them. */
  onSpent(ms: number): void;
  onEnd(): void;
  onBack(): void;
}

/** What was missed in a check, once with the keys shown. Nothing counts here. */
export function MissedView({ items, met, leave, onSpent, onEnd, onBack }: MissedViewProps) {
  const [at, setAt] = useState(0);
  const item = items[at];
  const last = at + 1 >= items.length;
  const next = () => (last ? onEnd() : setAt(at + 1));
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">Once more, with the keys</h2>
        <p className="text-lg text-sub">Press the keys that light up. Nothing counts here.</p>
      </div>
      <div className="flex-1">
        <Counted count={items.length > 1 && <Count what="Number" at={at} marks={countMarks(at, items.length)} />}>
          {item.kind === "task" ? (
            <CoachedBox key={at} task={item.task} hint="guided" met={met} nextLabel={last ? leave : "Next"} onFirst={(_, ms) => onSpent(ms)} onNext={next} />
          ) : (
            <Answer key={at} item={item} nextLabel={last ? leave : "Next"} onNext={next} />
          )}
        </Counted>
      </div>
      <footer className="flex min-h-12 items-center">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden className="size-4" />
          Back to the result
        </Button>
      </footer>
    </div>
  );
}

/** A question that was missed, with its answer. */
function Answer({ item, nextLabel, onNext }: { item: Extract<CheckItem, { kind: "question" }>; nextLabel: string; onNext(): void }) {
  const { question } = item;
  const right = question.choices[question.answer];
  const heading = useHeadingFocus();
  useDoneKeys({ Enter: onNext });
  return (
    <section aria-label="Question" className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h3 ref={heading} tabIndex={-1} className="text-xl leading-relaxed text-text">
        <Ticked text={question.ask} />
      </h3>
      {question.text !== undefined && (
        <div className="max-h-[26rem] overflow-y-auto rounded-theme">
          <VimStill text={question.text} />
        </div>
      )}
      <div className="flex flex-col gap-2 rounded-theme border-2 border-success bg-surface p-4">
        <p className="text-sm text-success">The right answer</p>
        {choicesAreTexts(question) ? (
          <VimStill text={bare(right)} size="sm" />
        ) : (
          <p className="whitespace-pre-line text-text">
            <Ticked text={right} />
          </p>
        )}
      </div>
      <p className="max-w-2xl text-text">
        <Ticked text={question.why} />
      </p>
      <div>
        <Button variant="primary" onClick={onNext}>
          {nextLabel}
          <Kbd>Enter</Kbd>
        </Button>
      </div>
    </section>
  );
}
