"use client";

import { createRng } from "@/engine/rng";
import { KeyCapture } from "../KeyCapture";
import { baseKey, codeOf, keyLabel, roundSize, rowsFor } from "../keyset";
import { GoOn, Prompt, RoundProgress } from "../parts";
import { neighbourAnswer, neighbourPrompt, neighbourQuestions } from "../questions";
import { useQuestions, type ViewProps } from "../useQuestions";
import { KeyboardVisual } from "../visuals";

/**
 * Neighbours: "What is above D?", "What is left of K?". The learner answers
 * by typing the key. A keyboard picture appears only after a miss.
 */
export function Neighbours(p: ViewProps) {
  const { layout } = p;
  const round = useQuestions(
    () => neighbourQuestions(layout, p.keys, p.knowledge, p.seed, createRng(p.seed), roundSize(p.asked.length), p.asked),
    (q, correct, ms) => [{ kind: "place", key: q.key, correct, ms }],
    p,
  );

  const onChar = (ch: string) => {
    if (round.isWrong()) {
      if (ch === " ") round.next();
      return;
    }
    const typed = baseKey(layout, ch);
    if (typed === null) return;
    const out = round.answer((q) => q.key === typed);
    if (!out) return;
    if (out.correct) p.say(`Right. ${neighbourAnswer(layout, out.q)}`, "right");
    else p.say(`Not quite. You typed ${keyLabel(layout, typed)}. ${neighbourAnswer(layout, out.q)}`, "wrong");
  };

  const item = round.item;
  if (!item) return null;
  const from = codeOf(layout, item.q.from);
  const answer = codeOf(layout, item.q.key);

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={round.queue.index} total={round.queue.items.length} />
      <KeyCapture label="Type the key that answers the question" onChar={onChar} onEnter={round.next}>
        <Prompt className="py-6">
          <span className="block text-3xl font-semibold sm:text-4xl">{neighbourPrompt(layout, item.q)}</span>
          <span className="mt-3 block text-sm text-sub">Type the key</span>
        </Prompt>
        {round.wrong && from && answer && (
          <>
            <KeyboardVisual
              layout={layout}
              shape={p.shape}
              legends={p.legends}
              rows={rowsFor(layout, p.keys)}
              marked={[from]}
              next={[answer]}
              size="md"
              label={`Keyboard. ${neighbourAnswer(layout, item.q)}`}
            />
            <GoOn onNext={round.next} keys />
          </>
        )}
      </KeyCapture>
    </div>
  );
}
