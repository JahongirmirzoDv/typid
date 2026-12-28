"use client";

import { useRef, useState } from "react";
import { keyName } from "@/content/keyboard";
import { createRng } from "@/engine/rng";
import { codeOf, keyLabel, rowsFor, whereIs } from "../keyset";
import { BigKey, GoOn, Prompt, RoundProgress, TurnPhone } from "../parts";
import { keyQuestions } from "../questions";
import { useQuestions, type ViewProps } from "../useQuestions";
import { KeyboardVisual } from "../visuals";

/** The letter written on a key of the blank keyboard, once its place is given away. */
export function Reveal({ children }: { children: string }) {
  return <span className="text-[2em] font-medium leading-none">{children}</span>;
}

/** Puts the keyboard focus back on the picture's current key, so the arrow keys carry on from there. */
export function focusPicture(holder: HTMLElement | null): void {
  holder?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
}

/**
 * Place the letter: a letter is named and the learner clicks the key where it
 * lives on a keyboard with no letters. The arrow keys and Enter work too.
 */
export function PlaceLetter(p: ViewProps) {
  const { layout } = p;
  const round = useQuestions(
    () => keyQuestions(p.asked, p.knowledge, p.seed, createRng(p.seed), "place"),
    (q, correct, ms) => [{ kind: "place", key: q.key, correct, ms }],
    p,
  );
  const [pressed, setPressed] = useState<{ code: string; correct: boolean; at: number } | null>(null);
  const picture = useRef<HTMLDivElement>(null);

  const choose = (code: string) => {
    const out = round.answer((q) => codeOf(layout, q.key) === code);
    if (!out) return;
    setPressed({ code, correct: out.correct, at: performance.now() });
    const name = keyLabel(layout, out.q.key);
    if (out.correct) p.say(`Right. ${name}.`, "right");
    else p.say(`Not quite. That is the ${keyName(layout, code)} key. ${name} is the lit key. ${whereIs(layout, out.q.key, p.six)}`, "wrong");
  };

  const next = () => {
    if (round.next()) focusPicture(picture.current);
  };

  const item = round.item;
  if (!item) return null;
  const name = keyLabel(layout, item.q.key);
  const target = codeOf(layout, item.q.key);
  const shown = round.wrong && target ? target : null;

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={round.queue.index} total={round.queue.items.length} />
      <div className="flex flex-col items-center gap-6 py-4">
        <Prompt>
          <span className="block text-sm text-sub">Click the key where this letter lives</span>
          <span className="sr-only">{name}</span>
        </Prompt>
        <BigKey name={name} />
        <TurnPhone />
        <div ref={picture} className="flex w-full justify-center">
          <KeyboardVisual
            layout={layout}
            blank
            shape={p.shape}
            legends={p.legends}
            rows={rowsFor(layout, p.keys)}
            onKeyClick={choose}
            pressed={pressed}
            next={shown ? [shown] : undefined}
            renderKey={shown ? (key) => (key.code === shown ? <Reveal>{name}</Reveal> : null) : undefined}
            size="lg"
            label={`Blank keyboard. Choose the key where ${name} lives.`}
          />
        </div>
        {round.wrong && <GoOn onNext={next} focus />}
      </div>
    </div>
  );
}
