"use client";

import { useState } from "react";
import { createRng } from "@/engine/rng";
import { KeyCapture } from "../KeyCapture";
import { baseKey, codeOf, keyLabel, rowsFor, whereIs, whoPresses } from "../keyset";
import { BigKey, GoOn, Prompt, RoundProgress } from "../parts";
import { keyQuestions } from "../questions";
import { useQuestions, type ViewProps } from "../useQuestions";
import { KeyboardVisual } from "../visuals";

/**
 * Find the key: a letter appears large and the learner presses it on the real
 * keyboard. No keyboard picture is shown until a key is missed.
 */
export function FindKey(p: ViewProps) {
  const { layout } = p;
  const round = useQuestions(
    () => keyQuestions(p.asked, p.knowledge, p.seed, createRng(p.seed), "fluency"),
    (q, correct) => [{ kind: "press", key: q.key, correct, hinted: false }],
    p,
  );
  const [slip, setSlip] = useState<{ code: string; correct: boolean; at: number } | null>(null);

  const onChar = (ch: string) => {
    if (round.isWrong()) {
      if (ch === " ") round.next();
      return;
    }
    const typed = baseKey(layout, ch);
    if (typed === null) return;
    const out = round.answer((q) => q.key === typed);
    if (!out) return;
    if (out.correct) {
      p.say(`Right. ${keyLabel(layout, out.q.key)}.`, "right");
      return;
    }
    const code = codeOf(layout, typed);
    if (code) setSlip({ code, correct: false, at: performance.now() });
    p.say(
      `Not quite. You pressed ${keyLabel(layout, typed)}. ${whereIs(layout, out.q.key, p.six)} ${whoPresses(layout, out.q.key, p.six)}`,
      "wrong",
    );
  };

  const item = round.item;
  if (!item) return null;
  const name = keyLabel(layout, item.q.key);
  const code = codeOf(layout, item.q.key);

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={round.queue.index} total={round.queue.items.length} />
      <KeyCapture label="Press the key for the letter shown" onChar={onChar} onEnter={round.next}>
        <Prompt>
          <span className="block text-sm text-sub">Press this key</span>
          <span className="sr-only">{name}</span>
        </Prompt>
        <BigKey name={name} />
        {round.wrong && code && (
          <>
            <KeyboardVisual
              layout={layout}
              shape={p.shape}
              legends={p.legends}
              rows={rowsFor(layout, p.keys)}
              next={[code]}
              pressed={slip}
              size="md"
              label={`Keyboard with the ${name} key lit`}
            />
            <GoOn onNext={round.next} keys />
          </>
        )}
      </KeyCapture>
    </div>
  );
}
