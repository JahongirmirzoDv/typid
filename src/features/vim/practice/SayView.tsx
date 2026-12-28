"use client";

import { Lightbulb } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SayItem } from "@/engine/vim/generate.types";
import type { VimKey } from "@/engine/vim/types";
import { Button, Kbd } from "@/ui";
import { VimKeys } from "../box";
import { capsOf, describeCaps } from "../box/caps";
import type { ScreenHandle } from "../box/Screen";
import { useInSight } from "../learn/inSight";
import { noteAnswer } from "../store";
import { KeysBox } from "./KeysBox";
import { SayTrial } from "./sayTrial";
import type { Outcome } from "./summary";
import { useDoneKeys } from "./useDoneKeys";

type End = "right" | "wrong" | "shown";

/**
 * A sentence, and the learner presses the command for it. The text stands still until the command is complete: then it
 * shows what the keys have done.
 */
export function SayView({ item, nextLabel = "Next", onDone, onNote, onNext }: {
  item: SayItem;
  nextLabel?: string;
  onDone(outcome: Outcome): void;
  onNote(note: Promise<unknown>): void;
  onNext(): void;
}) {
  const [trial] = useState(() => new SayTrial(item));
  const root = useRef<HTMLElement>(null);
  const screen = useRef<ScreenHandle>(null);
  const [keys, setKeys] = useState<readonly VimKey[]>([]);
  const [end, setEnd] = useState<End | null>(null);
  const shownAt = useRef(0);
  /** The first answer is the one that counts. */
  const counted = useRef(false);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    shownAt.current = performance.now();
    screen.current?.show(trial.start);
  }, [trial]);
  useInSight(root);

  const answer = (how: End) => {
    screen.current?.freeze(true);
    setEnd(how);
    if (how === "right") {
      screen.current?.show(trial.state, { note: { tone: "done", text: "Yes. This is what it does." }, done: true });
      screen.current?.say("Yes. Press Enter to go on.");
    } else if (how === "wrong") {
      const text = trial.didNothing ? "Your keys change nothing here." : "Your keys did this instead.";
      screen.current?.show(trial.state, { note: { tone: "next", text } });
      screen.current?.say(`${text} The right keys are ${spokenKeys(item.best)}. Press 1 to try again, or Enter to go on.`);
    } else {
      screen.current?.show(trial.answer(), { note: { tone: "info", text: "This is what the keys do." } });
      screen.current?.say(`The keys are ${spokenKeys(item.best)}. Press Enter to go on.`);
    }
    if (counted.current) return;
    counted.current = true;
    const right = how === "right";
    onNote(noteAnswer(item.skills, right, Date.now()));
    onDone({ kind: "question", finished: how !== "shown", right, ms: Math.round(performance.now() - shownAt.current), skills: item.skills, keys: null, par: null, rating: null, helped: how === "shown" });
  };

  const onKey = (key: VimKey) => {
    if (end) return;
    const verdict = trial.press(key);
    setKeys(trial.keys);
    screen.current?.pressed(verdict === "dropped" ? null : key);
    if (verdict === "right" || verdict === "wrong") answer(verdict);
  };

  const again = () => {
    trial.reset();
    setKeys([]);
    setEnd(null);
    screen.current?.pressed(null);
    screen.current?.freeze(false);
    screen.current?.show(trial.start);
    screen.current?.focus();
  };
  useDoneKeys(end ? { Enter: onNext, ...(end === "right" ? {} : { "1": again }) } : null);

  return (
    <section ref={root} aria-label="Say it" className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div>
        <h2 className="text-xl leading-relaxed text-text">{item.say}</h2>
        <p className="mt-1 text-sub">Press the keys for it. The text changes when your command is complete.</p>
        {/* Both answers have their place from the start. */}
        <dl className="mt-4 grid min-h-[5.75rem] content-start gap-x-8 gap-y-3 sm:min-h-10 sm:grid-cols-2">
          <Pressed name={end === "shown" ? "The keys" : "Your keys"} keys={end === "shown" ? item.best : keys} />
          {end === "wrong" && <Pressed name="The right keys" keys={item.best} />}
        </dl>
      </div>
      <KeysBox
        ref={screen}
        label={`${item.say} Press the keys for it.`}
        rows={trial.start.lines.length + 1}
        frozen={end !== null}
        onKey={onKey}
        onFocusBox={() => screen.current?.focus()}
      >
        {end ? (
          <>
            <Button ref={primary} variant="primary" onClick={onNext}>
              {nextLabel}
              <Kbd>Enter</Kbd>
            </Button>
            {end !== "right" && (
              <Button onClick={again}>
                Try again
                <Kbd>1</Kbd>
              </Button>
            )}
          </>
        ) : (
          <Button variant="ghost" onClick={() => answer("shown")}>
            <Lightbulb aria-hidden className="size-4" />
            I do not know. Show me
          </Button>
        )}
      </KeysBox>
    </section>
  );
}

function Pressed({ name, keys }: { name: string; keys: string | readonly VimKey[] }) {
  return (
    <div className="flex min-h-10 items-center gap-3">
      <dt className="shrink-0 text-sm text-sub">{name}</dt>
      <dd>{keys.length > 0 ? <VimKeys keys={keys} /> : <span aria-hidden className="block size-10 rounded-md border border-dashed border-line" />}</dd>
    </div>
  );
}

const spokenKeys = (keys: string) => describeCaps(capsOf(keys));
