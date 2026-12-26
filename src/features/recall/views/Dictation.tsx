"use client";

import { Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createRng } from "@/engine/rng";
import { Button, Kbd, Switch } from "@/ui";
import { KeyCapture } from "../KeyCapture";
import { baseKey, codeOf, keyLabel, rowsFor, whereIs } from "../keyset";
import { BigKey, GoOn, Prompt, RoundProgress } from "../parts";
import { keyQuestions } from "../questions";
import { canSpeak, hasVoices, speak, spokenName, stopSpeaking } from "../speech";
import { useQuestions, type ViewProps } from "../useQuestions";
import { KeyboardVisual } from "../visuals";

/** How long to wait for the browser to report a voice before showing the letters instead. */
const VOICE_WAIT_MS = 1500;

/**
 * Letter dictation: each letter is spoken and the learner types it with
 * nothing to look at. The letters are shown only when the browser cannot
 * speak, or when the learner asks for them.
 */
export function Dictation(p: ViewProps) {
  const { layout } = p;
  const round = useQuestions(
    () => keyQuestions(p.asked, p.knowledge, p.seed, createRng(p.seed), "fluency"),
    (q, correct) => [{ kind: "press", key: q.key, correct, hinted: false }],
    p,
  );
  /** True when this browser cannot speak: the letters are shown instead. */
  const [silent, setSilent] = useState(() => !canSpeak());
  /** The learner's own choice to see the letters. */
  const [show, setShow] = useState(false);

  const key = round.item?.q.key;
  const index = round.queue.index;
  const asking = round.queue.phase === "asking";

  // Say each new letter as it comes up.
  useEffect(() => {
    if (key === undefined || !asking || silent) return;
    speak(spokenName(key), () => setSilent(true));
  }, [key, index, asking, silent]);

  // Some browsers have the speech feature but no voice to speak with.
  useEffect(() => {
    if (!canSpeak()) return;
    const timer = window.setTimeout(() => {
      if (!hasVoices()) setSilent(true);
    }, VOICE_WAIT_MS);
    return () => {
      window.clearTimeout(timer);
      stopSpeaking();
    };
  }, []);

  const again = () => {
    if (key !== undefined && !silent) speak(spokenName(key), () => setSilent(true));
  };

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
    else p.say(`Not quite. You typed ${keyLabel(layout, typed)}. The letter was ${name}. ${whereIs(layout, out.q.key, p.six)}`, "wrong");
  };

  const item = round.item;
  if (!item) return null;
  const name = keyLabel(layout, item.q.key);
  const code = codeOf(layout, item.q.key);
  const visible = silent || show || round.wrong;

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={round.queue.index} total={round.queue.items.length} />
      {silent ? (
        <p className="text-sm text-sub">This browser cannot read letters aloud, so they are shown instead.</p>
      ) : (
        <div className="w-full max-w-md">
          <Switch
            checked={show}
            onChange={setShow}
            label="Show the letters"
            hint="For when you cannot listen. The letters are still read aloud."
          />
        </div>
      )}
      <KeyCapture
        label="Type the letter you hear"
        onChar={onChar}
        onEnter={() => {
          if (!round.next()) again();
        }}
      >
        {visible ? (
          <>
            <Prompt>
              <span className="block text-sm text-sub">{round.wrong ? "The letter was" : "Type this letter"}</span>
              <span className="sr-only">{name}</span>
            </Prompt>
            <BigKey name={name} />
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 py-6">
            <Volume2 aria-hidden size={56} className="text-main" />
            <p className="text-center text-lg text-text">Listen, then type the letter you hear</p>
          </div>
        )}

        {round.wrong && code ? (
          <>
            <KeyboardVisual
              layout={layout}
              shape={p.shape}
              legends={p.legends}
              rows={rowsFor(layout, p.keys)}
              next={[code]}
              size="md"
              label={`Keyboard with the ${name} key lit`}
            />
            <GoOn onNext={round.next} keys />
          </>
        ) : (
          !silent && (
            <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-sub">
              <Button size="sm" onClick={again}>
                <Volume2 aria-hidden size={16} />
                Say it again
              </Button>
              <span>
                or press <Kbd>Enter</Kbd>
              </span>
            </div>
          )
        )}
      </KeyCapture>

    </div>
  );
}
