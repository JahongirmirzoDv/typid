"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { VimKnowledge } from "@/engine/vimSkill";
import type { Completed } from "@/features/progress/complete";
import { finishRound, readVim } from "../store";
import type { VimModeId } from "./catalog";
import { doneOf, movedOn, summarize, type Moved, type Outcome, type Summary } from "./summary";

export interface Finished {
  summary: Summary;
  /** The commands that moved on in this round. */
  moved: Moved[];
  /** The saved result with what it earned, or null when it could not be saved. */
  run: Completed | null;
}

export interface Recorder {
  outcomes: readonly (Outcome | undefined)[];
  /** Puts down how item `n` ended. A second call for it takes the place of the first. */
  put(n: number, outcome: Outcome): void;
  has(n: number): boolean;
  /** A note that is on its way to the store: the end of the round waits for it. */
  keep(note: Promise<unknown>): void;
  /** Ends the round and saves it, once. */
  finish(): Promise<Finished>;
}

/**
 * Keeps what came of a round and saves one result for it: at its end, or when the learner leaves in the middle.
 * `before`: what was known of the commands when the round began. `single`: one task is a whole round, so it is saved
 * as soon as that one is done, however the learner goes on.
 */
export function useRecorder(mode: VimModeId, before: Readonly<Record<string, VimKnowledge>>, single = false): Recorder {
  const [outcomes, setOutcomes] = useState<readonly (Outcome | undefined)[]>([]);
  const now = useRef<(Outcome | undefined)[]>([]);
  const notes = useRef<Promise<unknown>[]>([]);
  const saved = useRef(false);

  const put = useCallback((n: number, outcome: Outcome) => {
    now.current = [...now.current];
    now.current[n] = outcome;
    setOutcomes(now.current);
  }, []);
  const has = useCallback((n: number) => now.current[n] !== undefined, []);
  const keep = useCallback((note: Promise<unknown>) => {
    notes.current.push(note);
  }, []);

  const save = useCallback(
    async (left: boolean) => {
      if (saved.current) return null;
      const done = now.current.flatMap((o) => (o ? [doneOf(o)] : []));
      if (done.length === 0) return null;
      const whole = single && done.some((d) => d.finished);
      saved.current = true;
      await Promise.all(notes.current);
      return finishRound(mode, { done, at: Date.now(), left: left && !whole });
    },
    [mode, single],
  );

  const finish = useCallback(async (): Promise<Finished> => {
    const run = await save(false);
    const all = now.current.flatMap((o) => o ?? []);
    const after = await readVim().then((v) => v.skills, () => before);
    return { summary: summarize(all), moved: movedOn(before, after), run };
  }, [save, before]);

  // A round that is left is saved too, when enough of it was done.
  useEffect(() => {
    const onHide = (e: PageTransitionEvent) => {
      if (!e.persisted) void save(true);
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      void save(true);
    };
  }, [save]);

  return useMemo(() => ({ outcomes, put, has, keep, finish }), [outcomes, put, has, keep, finish]);
}
