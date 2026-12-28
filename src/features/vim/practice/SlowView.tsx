"use client";

import { useState } from "react";
import { vimHabit } from "@/content/vim/habits";
import type { VimHint } from "@/content/vim/types";
import type { SlowItem } from "@/engine/vim/generate.types";
import { parseKeys } from "@/engine/vim/keys";
import { Button, Kbd } from "@/ui";
import { VimPlayer } from "../box";
import { noteHabit } from "../store";
import { keysText, keysUsed, type Outcome } from "./summary";
import { TaskView } from "./TaskView";
import { useDoneKeys } from "./useDoneKeys";

/** What is better about the ways that have as many keys as the slow one. */
const AS_LONG: Readonly<Record<string, string>> = {
  "arrow-keys": "There is another way, and your hand stays on the letters.",
  "back-then-word": "There is a way that works from the middle of the word.",
};

/** A long way is played, and then the learner finds a short one to the same place. */
export function SlowView({ item, hint, met, nextLabel, onDone, onNote, onNext }: {
  item: SlowItem;
  hint: VimHint;
  met: ReadonlySet<string>;
  nextLabel?: string;
  onDone(outcome: Outcome): void;
  onNote(note: Promise<unknown>): void;
  onNext(): void;
}) {
  const { task, slow } = item;
  const [watching, setWatching] = useState(true);
  const [played, setPlayed] = useState(false);
  const keys = keysText(keysUsed(task, parseKeys(slow)));
  const mine = () => setWatching(false);
  useDoneKeys(watching ? { Enter: mine } : null);

  if (watching) {
    return (
      <section aria-label="The slow way" className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <div>
          <p className="text-sm text-sub">Watch the slow way</p>
          <h2 className="mt-1 text-xl leading-relaxed text-text">{task.say}</h2>
        </div>
        <VimPlayer start={task.start} before={task.before} beats={[{ keys: slow, say: `${vimHabit(item.habit)?.name ?? "A long way"}: ${keys}.` }]} autoPlay onEnd={() => setPlayed(true)} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5">
          <Button variant={played ? "primary" : "secondary"} onClick={mine}>
            My turn
            <Kbd>Enter</Kbd>
          </Button>
          <p className="text-sub">{AS_LONG[item.habit] ?? "There is a shorter way."} Can you find it?</p>
        </div>
      </section>
    );
  }
  return (
    <TaskView
      mode="slow"
      task={task}
      hint={hint}
      met={met}
      nextLabel={nextLabel}
      onTry={(t, seen, first) => {
        const dropped = first && t.reached && t.proved && !t.helped && seen.rating !== "long" && !seen.habits.includes(item.habit);
        if (dropped) onNote(noteHabit(item.habit, "dropped", Date.now()));
      }}
      onDone={onDone}
      onNote={onNote}
      onNext={onNext}
    />
  );
}
