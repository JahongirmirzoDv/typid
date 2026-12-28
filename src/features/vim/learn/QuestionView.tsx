"use client";

import { useEffect, useRef, useState } from "react";
import type { VimQuestion } from "@/content/vim/types";
import { createRng } from "@/engine/rng";
import { VimStill } from "../box";
import { describeMarked } from "../box/words";
import { Choices, useHeadingFocus, type Choice } from "../practice/Choices";
import type { VimDone } from "../scoring";
import { noteAnswer } from "../store";
import { MARGIN } from "./inSight";
import { Ticked } from "../Ticked";

/** Lines of a text that are shown without scrolling. */
const MOST_LINES = 14;

/** Letters that fit on a card beside another in the normal size. */
const FITS = 24;

/** A choice that is a text. A few are written between backticks. */
export const bare = (choice: string) => choice.replace(/^`([^]*)`$/, "$1");

/** A question about what keys make of a text: its choices are texts, not words. They may leave out where the cursor is. */
export function choicesAreTexts({ runs, choices, answer }: VimQuestion): boolean {
  const right = bare(choices[answer]);
  return runs !== undefined && (right === runs.gives || right === runs.gives.replace("▮", ""));
}

/** The text of a question. A long one scrolls by itself, and begins where its cursor is. */
function QuestionText({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const long = text.split("\n").length > MOST_LINES;
  useEffect(() => {
    const el = box.current;
    const cursor = el?.querySelector<HTMLElement>(".vb-block");
    if (!el || !cursor) return;
    const { top, height } = cursor.getBoundingClientRect();
    el.scrollTop += top - el.getBoundingClientRect().top - (el.clientHeight - height) / 2;
  }, []);
  if (!long) return <VimStill text={text} />;
  return (
    <div ref={box} tabIndex={0} role="group" aria-label="The text of the question" className="max-h-[26rem] overflow-y-auto overscroll-contain rounded-theme">
      <VimStill text={text} />
    </div>
  );
}

export interface QuestionViewProps {
  question: VimQuestion;
  /** The same seed gives the choices in the same order. */
  seed: string;
  nextLabel: string;
  /** With the first answer. */
  onDone(entry: VimDone): void;
  onNext(): void;
}

/** One question with its choices in a mixed order. Notes the answer. Give it a `key` for each question. */
export function QuestionView({ question, seed, nextLabel, onDone, onNext }: QuestionViewProps) {
  const heading = useHeadingFocus();
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  // On a phone the answer and the button come up below the screen.
  const root = useRef<HTMLElement>(null);
  const [answered, setAnswered] = useState(false);
  useEffect(() => {
    const next = answered && root.current!.querySelector("[role=status] + button");
    if (!next) return;
    const missing = next.getBoundingClientRect().bottom + MARGIN - window.innerHeight;
    if (missing > 0) window.scrollBy(0, missing);
  }, [answered]);

  const texts = choicesAreTexts(question);
  const longest = Math.max(...question.choices.flatMap((c) => c.split("\n")).map((line) => line.length));
  // In the course the right one is always written first.
  const order = createRng(seed).shuffle(question.choices.map((_, i) => i));
  const choices = order.map((i): Choice => {
    const choice = question.choices[i];
    if (!texts) return { show: <Ticked text={choice} /> };
    return { show: <VimStill text={bare(choice)} size={longest > FITS ? "sm" : "md"} />, words: describeMarked(bare(choice)).join(" ") };
  });
  return (
    <section ref={root} aria-label="Question" className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h3 ref={heading} tabIndex={-1} className="text-xl leading-relaxed text-text outline-none">
        <Ticked text={question.ask} />
      </h3>
      {question.text !== undefined && <QuestionText text={question.text} />}
      <Choices
        wide={texts}
        choices={choices}
        answer={order.indexOf(question.answer)}
        why={<Ticked text={question.why} />}
        nextLabel={nextLabel}
        onAnswer={(right) => {
          setAnswered(true);
          void noteAnswer(question.skills, right, Date.now());
          onDone({ kind: "question", finished: true, right, ms: Math.round(performance.now() - shownAt.current) });
        }}
        onNext={onNext}
      />
    </section>
  );
}
