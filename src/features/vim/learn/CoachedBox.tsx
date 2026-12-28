"use client";

import { useRef, useState } from "react";
import { vimSkill } from "@/content/vim/skills";
import type { VimHint, VimTask } from "@/content/vim/types";
import type { Advice } from "@/engine/vim/coach.types";
import { VimBox } from "../box";
import { noteHabit, noteTry } from "../store";
import type { VimTry } from "../types";
import { commandLeftOut, lookAt } from "./afterTry";
import { useInSight } from "./inSight";

export interface CoachedBoxProps {
  task: VimTask;
  hint: VimHint;
  met: ReadonlySet<string>;
  nextLabel: string;
  /** A step for practice: what was solved without the command it is about is asked for once more, with it. */
  practise?: boolean;
  /** Part of a check. */
  check?: boolean;
  /** The first try has ended: the one that counts. `ms` is the time it took. */
  onFirst(result: VimTry, ms: number): void;
  onNext(): void;
}

/** One task in the box, with the coach and the notes about commands that belong to it. Give it a `key` for each task. */
export function CoachedBox({ task, hint, met, nextLabel, practise = false, check, onFirst, onNext }: CoachedBoxProps) {
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [aim, setAim] = useState<string | null>(null);
  const first = useRef(true);
  /** What was done is noted once for each task. */
  const noted = useRef(false);
  /** A slow habit the coach has just spoken about. */
  const toDrop = useRef<string | null>(null);

  const take = (t: VimTry) => {
    const now = Date.now();
    const { used, rating, habits, advice } = lookAt(t, met);
    setAdvice(t.proved ? advice : null);
    setAim(practise ? commandLeftOut(t, used) : null);
    if (first.current) onFirst(t, t.waitMs + t.ms);
    first.current = false;

    const habit = toDrop.current;
    // A try that was asked for counts as helped only because the coach has just shown the keys. Dropping the habit is what that was for.
    if (habit && t.reached && t.proved && (!t.helped || t.asked !== undefined) && rating === "par" && !habits.includes(habit)) {
      void noteHabit(habit, "dropped", now);
      toDrop.current = null;
    }
    if (t.asked !== undefined) return void noteTry(t, { used, rating }, now);
    // Keys that failed on the second text are not the end of it: the learner has another go.
    if (noted.current || (t.reached && !t.proved)) return;
    noted.current = true;
    void noteTry(t, { used, rating }, now);
    for (const id of habits) void noteHabit(id, "seen", now);
    toDrop.current = advice?.habit ?? null;
  };

  const area = useRef<HTMLDivElement>(null);
  useInSight(area);
  return (
    <div ref={area}>
      <VimBox task={task} hint={hint} check={check} met={met} advice={advice} aim={aim === null ? null : vimSkill(aim)} nextLabel={nextLabel} autoFocus onTry={take} onNext={onNext} />
    </div>
  );
}
