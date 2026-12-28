"use client";

import { useRef, useState } from "react";
import { vimSkill } from "@/content/vim/skills";
import type { VimHint, VimTask } from "@/content/vim/types";
import type { Advice } from "@/engine/vim/coach.types";
import { VimBox } from "../box";
import { commandLeftOut, lookAt, type Seen } from "../learn/afterTry";
import { useInSight } from "../learn/inSight";
import { noteHabit, noteTry } from "../store";
import { isFirstTry, type VimTry } from "../types";
import type { VimModeId } from "./catalog";
import { cleanRepeats, keysOfPar, keysUsed, type Outcome } from "./summary";
import { MODE_WANTS } from "./wants";

/** What a try at a task was worth, for the sums of the round. */
export function outcomeOf(t: VimTry, seen: Seen, mode: VimModeId): Outcome {
  return {
    kind: "task",
    finished: t.reached,
    right: isFirstTry(t),
    ms: t.waitMs + t.ms,
    skills: t.task.skills,
    keys: t.reached ? keysUsed(t.task, t.keys) : null,
    par: t.reached ? keysOfPar(t.task) : null,
    rating: t.reached ? seen.rating : null,
    helped: t.helped,
    habit: seen.habits[0],
    repeats: mode === "dot" && t.reached ? cleanRepeats(t.task, t.events) : undefined,
  };
}

export interface TaskViewProps {
  mode: VimModeId;
  task: VimTask;
  hint: VimHint;
  met: ReadonlySet<string>;
  nextLabel?: string;
  /** Only what went right is noted: for tasks that are meant to be too hard. */
  onlyGood?: boolean;
  /** Each try that ended. `first`: the one that counts. */
  onTry?(result: VimTry, seen: Seen, first: boolean): void;
  /** How the task ended: the first try, or the first one that also passed the second text. */
  onDone(outcome: Outcome): void;
  onNote(note: Promise<unknown>): void;
  onNext(): void;
}

/** One task in the practice box, with the coach and the notes that belong to it. */
export function TaskView({ mode, task, hint, met, nextLabel, onlyGood = false, onTry, onDone, onNote, onNext }: TaskViewProps) {
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [aim, setAim] = useState<string | null>(null);
  /** The try that counts has ended. */
  const counted = useRef(false);
  const spent = useRef(0);

  const take = (t: VimTry) => {
    const now = Date.now();
    const seen = lookAt(t, met);
    setAdvice(t.proved ? seen.advice : null);
    // A review is about the command that is due. In the other rounds the learner chooses.
    setAim(mode === "review" ? commandLeftOut(t, seen.used) : null);
    if (t.asked !== undefined) return onNote(noteTry(t, { used: seen.used, rating: seen.rating }, now));
    onTry?.(t, seen, !counted.current);
    if (counted.current) return;
    // Keys that failed on the second text are not the end of it: the learner tries again.
    counted.current = t.proved || !t.reached;
    spent.current += t.waitMs + t.ms;
    onDone({ ...outcomeOf(t, seen, mode), ms: spent.current });
    if (!counted.current) return;
    const { used, rating, habits } = seen;
    onNote(noteTry(onlyGood ? { ...t, hint: "prompted" } : t, { used, rating, oneThing: MODE_WANTS[mode].oneThing }, now));
    for (const habit of habits) onNote(noteHabit(habit, "seen", now));
  };

  const area = useRef<HTMLDivElement>(null);
  useInSight(area);
  return (
    <div ref={area}>
      <VimBox task={task} hint={hint} met={met} advice={advice} aim={aim === null ? null : vimSkill(aim)} nextLabel={nextLabel} autoFocus onTry={take} onNext={onNext} />
    </div>
  );
}
