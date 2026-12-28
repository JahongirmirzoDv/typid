"use client";

import { useEffect, useRef } from "react";
import type { PredictItem } from "@/engine/vim/generate.types";
import { VimKeys, VimStill } from "../box";
import { describeMarked } from "../box/words";
import { Ticked } from "../Ticked";
import { noteAnswer } from "../store";
import { Choices, useHeadingFocus } from "./Choices";
import type { Outcome } from "./summary";

/** Keys and a text: what will be there afterwards? */
export function PredictView({ item, nextLabel, onDone, onNote, onNext }: {
  item: PredictItem;
  nextLabel?: string;
  onDone(outcome: Outcome): void;
  onNote(note: Promise<unknown>): void;
  onNext(): void;
}) {
  const heading = useHeadingFocus();
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  return (
    <section aria-label="Question" className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <h2 ref={heading} tabIndex={-1} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xl leading-relaxed text-text outline-none">
        You press <VimKeys keys={item.keys} /> here. What is there then?
      </h2>
      <VimStill text={item.start} />
      <Choices
        wide
        choices={item.choices.map((text) => ({ show: <VimStill text={text} size="sm" />, words: describeMarked(text).join(" ") }))}
        answer={item.answer}
        why={<Ticked text={item.why} />}
        nextLabel={nextLabel}
        onAnswer={(right) => {
          onNote(noteAnswer(item.skills, right, Date.now()));
          onDone({ kind: "question", finished: true, right, ms: Math.round(performance.now() - shownAt.current), skills: item.skills, keys: null, par: null, rating: null, helped: false });
        }}
        onNext={onNext}
      />
    </section>
  );
}
