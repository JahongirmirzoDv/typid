"use client";

import { useRef, useState } from "react";
import type { Layout } from "@/content/types";
import type { KeyKnowledge } from "@/engine/mastery";
import type { KnowledgeEvent } from "@/features/learn/knowledge";
import type { SixFinger } from "./keyset";
import { answerQueue, continueQueue, currentItem, startQueue, type Queue, type QueueItem } from "./queue";
import type { Answer } from "./score";

/** How the round's answers get out of an exercise. */
export interface RoundHooks {
  /** `performance.now()` when the round started. */
  startedAt: number;
  /** Takes one answer and what it teaches about the key. */
  report(answer: Answer, events: readonly KnowledgeEvent[]): void;
  /** Ends the round. `unreached` are keys that were never asked (time ran out). */
  finish(unreached?: readonly string[]): void;
  /** Tells the learner (and a screen reader) whether the answer was right. */
  say(text: string, tone: "right" | "wrong" | "info"): void;
}

/** What every exercise is given. */
export interface ViewProps extends RoundHooks {
  layout: Layout;
  /** The keys in play, as recall keys (unshifted characters). */
  keys: readonly string[];
  /** The keys this round asks about: every key in play, or only the ones being practised again. */
  asked: readonly string[];
  knowledge: readonly KeyKnowledge[];
  /** Epoch ms when the round started: seeds its random order and is its "now". */
  seed: number;
  shape: "ansi" | "iso";
  legends: "mac" | "pc";
  six: SixFinger;
}

/**
 * Runs a round of one-answer questions: asks them in order, times each answer,
 * reports it, and brings missed questions back (see `queue.ts`).
 *
 * `build` makes the questions once. `eventsFor` says what an answer teaches.
 */
export function useQuestions<Q extends { key: string }>(
  build: () => Q[],
  eventsFor: (q: Q, correct: boolean, ms: number) => KnowledgeEvent[],
  hooks: RoundHooks,
): {
  queue: Queue<Q>;
  /** The question on screen, or `null` when the round is over. */
  item: QueueItem<Q> | null;
  /** True while a wrong answer's correction is on show. */
  wrong: boolean;
  /** Judges the current question. Returns what was asked and whether it was right; `null` if no question is open. */
  answer(judge: (q: Q) => boolean): { q: Q; correct: boolean } | null;
  /** After a wrong answer: goes on to the next question. Returns false if there was nothing to leave. */
  next(): boolean;
  /** True while a wrong answer is on show, read at call time (safe in key handlers). */
  isWrong(): boolean;
  /** Starts timing the current question from now (after speech, say). */
  restartClock(): void;
} {
  const [queue, setQueue] = useState<Queue<Q>>(() => startQueue(build()));
  // Two key presses can arrive before React renders again: handlers read the queue from here.
  const live = useRef(queue);
  const askedAt = useRef(hooks.startedAt);

  const move = (next: Queue<Q>, t: number) => {
    live.current = next;
    setQueue(next);
    if (next.phase === "asking") askedAt.current = t;
    if (next.phase === "done") hooks.finish();
  };

  const answer = (judge: (q: Q) => boolean) => {
    const now = live.current;
    const item = currentItem(now);
    if (!item || now.phase !== "asking") return null;
    const correct = judge(item.q);
    const t = performance.now();
    const ms = Math.max(0, Math.round(t - askedAt.current));
    hooks.report({ key: item.q.key, correct, ms, scored: !item.retry }, eventsFor(item.q, correct, ms));
    move(answerQueue(now, correct), t);
    return { q: item.q, correct };
  };

  const next = () => {
    const now = live.current;
    if (now.phase !== "wrong") return false;
    // The correction belongs to the question being left behind.
    hooks.say("", "info");
    move(continueQueue(now), performance.now());
    return true;
  };

  return {
    queue,
    item: currentItem(queue),
    wrong: queue.phase === "wrong",
    answer,
    next,
    isWrong: () => live.current.phase === "wrong",
    restartClock: () => {
      askedAt.current = performance.now();
    },
  };
}
