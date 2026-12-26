"use client";

import { createRng } from "@/engine/rng";
import { KeyCapture } from "../KeyCapture";
import { baseKey, codeOf, keyLabel, placeInWords, rowsFor } from "../keyset";
import { GoOn, Prompt, RoundProgress } from "../parts";
import { keyQuestions } from "../questions";
import { useQuestions, type ViewProps } from "../useQuestions";
import { KeyboardVisual } from "../visuals";
import { Reveal } from "./PlaceLetter";

/**
 * What key is this? One key of a blank keyboard lights up and the learner
 * types the letter that lives there.
 */
export function NameKey(p: ViewProps) {
  const { layout } = p;
  const rows = rowsFor(layout, p.keys);
  const round = useQuestions(
    () => keyQuestions(p.asked, p.knowledge, p.seed, createRng(p.seed), "place"),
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
    const name = keyLabel(layout, out.q.key);
    if (out.correct) p.say(`Right. ${name}.`, "right");
    else p.say(`Not quite. You typed ${keyLabel(layout, typed)}. The lit key is ${name}.`, "wrong");
  };

  const item = round.item;
  if (!item) return null;
  const name = keyLabel(layout, item.q.key);
  const code = codeOf(layout, item.q.key);

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={round.queue.index} total={round.queue.items.length} />
      <KeyCapture label="Type the letter that lives on the lit key" onChar={onChar} onEnter={round.next}>
        <Prompt>
          Type the letter that lives on the lit key
          <span className="sr-only">: {placeInWords(layout, item.q.key, rows)}</span>
        </Prompt>
        {code && (
          <KeyboardVisual
            layout={layout}
            blank
            shape={p.shape}
            legends={p.legends}
            rows={rows}
            next={[code]}
            renderKey={round.wrong ? (key) => (key.code === code ? <Reveal>{name}</Reveal> : null) : undefined}
            size="lg"
            label="Blank keyboard with one key lit"
          />
        )}
        {round.wrong && <GoOn onNext={round.next} keys />}
      </KeyCapture>
    </div>
  );
}
