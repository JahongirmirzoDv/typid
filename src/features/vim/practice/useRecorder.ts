"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { VimKnowledge } from "@/engine/vimSkill";
import type { Completed } from "@/features/progress/complete";
import { forgetRoundPlace, keepRoundPlace, readRoundPlaces } from "../place";
import { ROUND_MIN_TASKS, finishRound, holdRound, readVim } from "../store";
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
 * A page that is closed cannot save anything any more. So a round that is worth saving is also kept in this browser
 * (`place.ts`), and the next page about Vim saves it.
 * `before`: what was known of the commands when the round began. `single`: one task is a whole round, so it is saved
 * as soon as that one is done, however the learner goes on. `name`: for a round that there is only one of, whatever tab
 * it is played in.
 */
export function useRecorder(mode: VimModeId, before: Readonly<Record<string, VimKnowledge>>, single = false, name?: string): Recorder {
  const [outcomes, setOutcomes] = useState<readonly (Outcome | undefined)[]>([]);
  const now = useRef<(Outcome | undefined)[]>([]);
  const notes = useRef<Promise<unknown>[]>([]);
  const saved = useRef(false);
  const [id] = useState(() => name ?? randomId());
  /** Set once the round is kept: the way to let go of it. */
  const held = useRef<ReturnType<typeof holdRound> | null>(null);

  /** Everything was erased in another tab since the round was kept: then nothing of it may come back. */
  const seeErased = useCallback(() => {
    if (held.current && !readRoundPlaces().some((round) => round.id === id)) saved.current = true;
  }, [id]);

  const put = useCallback(
    (n: number, outcome: Outcome) => {
      seeErased();
      now.current = [...now.current];
      now.current[n] = outcome;
      setOutcomes(now.current);
      const done = now.current.flatMap((o) => (o ? [doneOf(o)] : []));
      if (saved.current || done.filter((d) => d.finished).length < (single ? 1 : ROUND_MIN_TASKS)) return;
      held.current ??= holdRound(id);
      keepRoundPlace({ id, mode, done, at: Date.now() });
    },
    [id, mode, single, seeErased],
  );
  const has = useCallback((n: number) => now.current[n] !== undefined, []);
  const keep = useCallback((note: Promise<unknown>) => {
    notes.current.push(note);
  }, []);

  const save = useCallback(
    async (left: boolean) => {
      seeErased();
      const done = now.current.flatMap((o) => (o ? [doneOf(o)] : []));
      if (saved.current || !done.some((d) => d.finished)) return null;
      saved.current = true;
      await Promise.all(notes.current);
      const run = await finishRound(mode, { id, done, at: Date.now(), left: left && !single });
      // When it could not be stored, the next page tries once more.
      if (run) forgetRoundPlace(id);
      (await held.current)?.();
      return run;
    },
    [id, mode, single, seeErased],
  );

  const finish = useCallback(async (): Promise<Finished> => {
    const run = await save(false);
    const all = now.current.flatMap((o) => o ?? []);
    const after = await readVim().then((v) => v.skills, () => before);
    return { summary: summarize(all), moved: movedOn(before, after), run };
  }, [save, before]);

  // A browser may keep a page that was left, let go of its locks, and bring it back as it was.
  useEffect(() => {
    const onBack = (e: PageTransitionEvent) => {
      if (!e.persisted || !held.current || saved.current) return;
      void holdRound(id).then((free) => {
        if (free) held.current = Promise.resolve(free);
      });
    };
    window.addEventListener("pageshow", onBack);
    return () => window.removeEventListener("pageshow", onBack);
  }, [id]);

  // The learner went on to another page of the site.
  useEffect(() => () => void save(true), [save]);

  return useMemo(() => ({ outcomes, put, has, keep, finish }), [outcomes, put, has, keep, finish]);
}

/** `crypto.randomUUID` is missing on a page that was opened over plain http. */
const randomId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(36)).join("-");
