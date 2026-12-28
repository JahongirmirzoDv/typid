"use client";

import { Check, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Button, Kbd } from "@/ui";
import { nothingHasFocus } from "../box/Screen";
import { GUARD_MS, useDoneKeys } from "./useDoneKeys";

export interface Choice {
  /** What is on the card. */
  show: ReactNode;
  /** The same in words, where a screen reader cannot read the card. */
  words?: string;
}

export interface ChoicesProps {
  choices: readonly Choice[];
  answer: number;
  /** Pictures of a text stand side by side, sentences under each other. */
  wide?: boolean;
  /** Said after the answer. */
  why: ReactNode;
  nextLabel?: string;
  /** Once, with the first answer. */
  onAnswer(right: boolean): void;
  onNext(): void;
}

/**
 * For the heading of a question, with `tabIndex={-1}`: the focus was on a button that went away with the question before.
 * On the heading, a screen reader reads the new one.
 */
export function useHeadingFocus(): RefObject<HTMLHeadingElement | null> {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (nothingHasFocus()) heading.current?.focus({ preventScroll: true });
  }, []);
  return heading;
}

/** Room under the button, when the page has to move to show it. */
const BELOW = 24;

/** Two to four answers to choose from, by number, by click or by touch. After the answer it says which was right, and why. */
export function Choices({ choices, answer, wide = false, why, nextLabel = "Next", onAnswer, onNext }: ChoicesProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const done = picked !== null;

  const pick = (i: number) => {
    if (done) return;
    setPicked(i);
    onAnswer(i === answer);
  };
  // Nothing is typed here, so a number may come as soon as it is wanted.
  useDoneKeys(done ? null : Object.fromEntries(choices.map((_, i) => [String(i + 1), () => pick(i)])), 0);
  useDoneKeys(done ? { Enter: onNext } : null);
  // On a phone the answer and the button come up below the screen.
  useEffect(() => {
    if (!done) return;
    const missing = next.current!.getBoundingClientRect().bottom + BELOW - window.innerHeight;
    if (missing > 0) window.scrollBy(0, missing);
  }, [done]);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => next.current?.focus({ preventScroll: true }), GUARD_MS);
    return () => window.clearTimeout(timer);
  }, [done]);

  return (
    <div className="flex flex-col gap-6">
      <ul aria-label="Answers" className={`grid grid-cols-1 gap-3 ${wide ? "md:grid-cols-2" : ""}`}>
        {choices.map((choice, i) => {
          const isRight = done && i === answer;
          const isWrong = done && i === picked && i !== answer;
          const frame = isRight ? "border-success bg-surface" : isWrong ? "border-error bg-surface" : done ? "border-line bg-transparent" : "border-line bg-surface hover:border-main has-[:focus-visible]:border-main";
          return (
            <li key={i} className={`relative flex min-h-14 items-center gap-4 rounded-theme border-2 p-3 pr-10 transition-colors motion-reduce:transition-none ${frame}`}>
              <button
                type="button"
                aria-label={choice.words ? `Answer ${i + 1}: ${choice.words}` : undefined}
                aria-labelledby={choice.words ? undefined : `choice-${i}`}
                aria-disabled={done}
                onClick={() => pick(i)}
                className={`absolute inset-0 rounded-theme ${done ? "cursor-default" : ""}`}
              />
              <Kbd>{i + 1}</Kbd>
              <div id={`choice-${i}`} aria-hidden={choice.words !== undefined} className="min-w-0 flex-1 whitespace-pre-line text-text [&_.vb-still]:border-0 [&_.vb-still]:bg-transparent [&_.vb-still]:p-0">
                {choice.show}
              </div>
              {isRight && <Check aria-label="right" className="absolute right-3 top-3 size-5 text-success" />}
              {isWrong && <X aria-label="your answer" className="absolute right-3 top-3 size-5 text-error" />}
            </li>
          );
        })}
      </ul>

      {/* Room is kept for the answer, so that the page stays where it is. */}
      <div className="flex min-h-36 flex-col items-start gap-4">
        <div role="status" className="max-w-2xl text-text">
          {done && (
            <>
              <p className={`font-medium ${picked === answer ? "text-success" : "text-text"}`}>{picked === answer ? "Right." : `Not quite. Answer ${answer + 1} is right.`}</p>
              <p className="mt-1">{why}</p>
            </>
          )}
        </div>
        {done ? (
          <Button ref={next} variant="primary" onClick={onNext}>
            {nextLabel}
            <Kbd>Enter</Kbd>
          </Button>
        ) : (
          <p className="text-sm text-sub">
            <span className="hidden sm:inline">Press the number, or click it.</span>
            <span className="sm:hidden">Tap the right one.</span>
          </p>
        )}
      </div>
    </div>
  );
}
