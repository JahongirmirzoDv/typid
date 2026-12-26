"use client";

import { useEffect, useRef, useState } from "react";
import { FINGER_TOKEN, fingerLabel } from "@/content/keyboard";
import type { Finger } from "@/content/types";
import { createRng } from "@/engine/rng";
import { useUi } from "@/store/ui";
import { Kbd } from "@/ui";
import { QUIZ_FINGERS, fingerOf, keyLabel, whoPresses } from "../keyset";
import { BigKey, GoOn, Prompt, RoundProgress } from "../parts";
import { keyQuestions } from "../questions";
import { useQuestions, type ViewProps } from "../useQuestions";
import { Hands } from "../visuals";

/** Swatch per finger colour token. Written out so the theme classes are generated. */
const SWATCH: Readonly<Record<string, string>> = {
  "finger-1": "bg-finger-1",
  "finger-2": "bg-finger-2",
  "finger-3": "bg-finger-3",
  "finger-4": "bg-finger-4",
  "finger-thumb": "bg-finger-thumb",
};

function isTextField(el: Element | null): boolean {
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el as HTMLElement).isContentEditable;
}

/**
 * Which finger? A letter is shown and the learner picks the finger that
 * presses it: on the hands picture, on the numbered buttons, or with the
 * number keys 1 to 8.
 */
export function WhichFinger(p: ViewProps) {
  const { layout } = p;
  const round = useQuestions(
    () => keyQuestions(p.asked, p.knowledge, p.seed, createRng(p.seed), "finger"),
    (q, correct) => [{ kind: "finger", key: q.key, correct }],
    p,
  );
  const [picked, setPicked] = useState<{ finger: Finger; correct: boolean } | null>(null);
  const area = useRef<HTMLDivElement>(null);

  const choose = (finger: Finger) => {
    const out = round.answer((q) => fingerOf(layout, q.key, p.six) === finger);
    if (!out) return;
    setPicked({ finger, correct: out.correct });
    if (out.correct) p.say(`Right. ${whoPresses(layout, out.q.key, p.six)}`, "right");
    else p.say(`Not quite, that is the ${fingerLabel(finger)}. ${whoPresses(layout, out.q.key, p.six)}`, "wrong");
  };

  const next = () => {
    if (!round.next()) return;
    setPicked(null);
    // The Next button is gone: keep the place in the page for people moving with Tab.
    area.current?.focus({ preventScroll: true });
  };

  // The number keys 1 to 8 pick a finger, wherever the focus is.
  const onDigit = useRef(choose);
  useEffect(() => {
    onDigit.current = choose;
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (isTextField(document.activeElement) || useUi.getState().paletteOpen) return;
      const finger = /^[1-8]$/.test(e.key) ? QUIZ_FINGERS[Number(e.key) - 1] : undefined;
      if (!finger) return;
      e.preventDefault();
      onDigit.current(finger);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const item = round.item;
  if (!item) return null;
  const name = keyLabel(layout, item.q.key);
  const right = fingerOf(layout, item.q.key, p.six);

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={round.queue.index} total={round.queue.items.length} />
      <div ref={area} tabIndex={-1} className="flex flex-col items-center gap-6 py-4 outline-none!">
        <Prompt>
          <span className="block text-sm text-sub">Which finger presses this key?</span>
          <span className="sr-only">{name}</span>
        </Prompt>
        <BigKey name={name} />
        <Hands
          onFingerClick={choose}
          active={round.wrong && right ? [right] : undefined}
          // While the right answer is on show, the chosen finger is marked wrong and the right one is lit.
          feedback={round.wrong ? picked : null}
          labels
          size="md"
        />
        <div role="group" aria-label="Fingers, by number" className="grid w-full max-w-2xl grid-cols-4 gap-2 sm:grid-cols-8">
          {QUIZ_FINGERS.map((finger, i) => {
            const [hand, part] = finger.split("-");
            const lit = round.wrong && finger === right;
            return (
              <button
                key={finger}
                type="button"
                onClick={() => choose(finger)}
                aria-label={`${i + 1}: ${fingerLabel(finger)}`}
                className={`flex flex-col items-center gap-1 rounded-theme px-1 py-2 text-xs ${
                  lit ? "bg-surface-2 text-text" : "bg-surface text-sub hover:bg-surface-2 hover:text-text"
                }`}
              >
                <Kbd>{i + 1}</Kbd>
                <span className="flex items-center gap-1">
                  <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${SWATCH[FINGER_TOKEN[finger]]}`} />
                  {part}
                </span>
                <span className="text-[0.6875rem] opacity-80">{hand}</span>
              </button>
            );
          })}
        </div>
        {round.wrong && <GoOn onNext={next} focus />}
      </div>
    </div>
  );
}
