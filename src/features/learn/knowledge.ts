"use client";

import { useCallback, useEffect, useState } from "react";
import type { HintMode } from "@/content/curriculum/types";
import { recordFinger, recordPlace, recordPress, type HintLevel, type KeyKnowledge } from "@/engine/mastery";
import { applyReview, dueFirst } from "@/engine/review";
import { getKnowledge, localDay, updateKnowledge } from "@/store/db";

/**
 * What the learner knows about each key, and how it gets recorded.
 *
 * Lessons, recall exercises and the daily session all report through a
 * KnowledgeRecorder; the mastery map and hint fading read the same data.
 */

export type KnowledgeEvent =
  /** A key was typed. `hinted` is true when the keyboard showed where it was. */
  | { kind: "press"; key: string; correct: boolean; hinted: boolean }
  /** The key was (or was not) found on a blank keyboard, in `ms` milliseconds. */
  | { kind: "place"; key: string; correct: boolean; ms: number }
  /** The right (or wrong) finger was picked for the key. */
  | { kind: "finger"; key: string; correct: boolean }
  /** A timed review of the key was passed or missed. */
  | { kind: "review"; key: string; correct: boolean };

/** Applies events for one key, in order, and returns the new knowledge. Pure. */
export function applyKnowledgeEvents(
  k: KeyKnowledge,
  events: readonly KnowledgeEvent[],
  now: number,
  day: string,
): KeyKnowledge {
  let next = k;
  for (const e of events) {
    switch (e.kind) {
      case "press":
        next = recordPress(next, { correct: e.correct, hinted: e.hinted }, day);
        break;
      case "place":
        next = recordPlace(next, { correct: e.correct, ms: e.ms }, day);
        break;
      case "finger":
        next = recordFinger(next, e.correct, day);
        break;
      case "review":
        next = { ...next, review: applyReview(next.review, e.correct, now) };
        break;
    }
  }
  return next;
}

/** Groups events by key, keeping order. Space and Enter are not tracked as keys to learn. */
export function groupByKey(events: readonly KnowledgeEvent[]): Map<string, KnowledgeEvent[]> {
  const out = new Map<string, KnowledgeEvent[]>();
  for (const e of events) {
    if (e.key.trim() === "") continue;
    const list = out.get(e.key);
    if (list) list.push(e);
    else out.set(e.key, [e]);
  }
  return out;
}

const LEVEL_MODE: Record<HintLevel, Exclude<HintMode, "auto">> = { 0: "full", 1: "finger", 2: "blank", 3: "hidden" };

/**
 * The hint mode to actually use for a step. `auto` follows the least-known of
 * the keys in play, so help fades as the learner improves.
 */
export function resolveHint(
  mode: HintMode,
  byKey: Readonly<Record<string, KeyKnowledge>>,
  keys: readonly string[],
): Exclude<HintMode, "auto"> {
  if (mode !== "auto") return mode;
  let level: HintLevel = 3;
  for (const key of keys) {
    const hint = byKey[key]?.hint ?? 0;
    if (hint < level) level = hint;
  }
  return LEVEL_MODE[keys.length === 0 ? 0 : level];
}

/** True when a hint mode shows where the key is (so the press does not count as unhinted). */
export function isHinted(mode: Exclude<HintMode, "auto">): boolean {
  return mode === "full" || mode === "finger";
}

/**
 * Collects knowledge events while the learner works and writes them in one
 * go, so typing never waits on the database.
 */
export class KnowledgeRecorder {
  private events: KnowledgeEvent[] = [];

  constructor(private layout: string) {}

  add(event: KnowledgeEvent): void {
    this.events.push(event);
  }

  get pending(): number {
    return this.events.length;
  }

  /** Saves everything collected so far and returns the keys' new knowledge. */
  async flush(now: number): Promise<KeyKnowledge[]> {
    const batch = this.events;
    this.events = [];
    const day = localDay(now);
    const saved: KeyKnowledge[] = [];
    for (const [key, events] of groupByKey(batch)) {
      saved.push(await updateKnowledge(this.layout, key, now, (k) => applyKnowledgeEvents(k, events, now, day)));
    }
    return saved;
  }
}

/** Marks keys as taught (creating their knowledge and making them due for review). */
export async function introduceKeys(layout: string, keys: readonly string[], now: number): Promise<void> {
  for (const key of keys) {
    if (key.trim() !== "") await updateKnowledge(layout, key, now, (k) => k);
  }
}

/** Keys whose review is due, most overdue first. */
export function dueKeys(list: readonly KeyKnowledge[], now: number): KeyKnowledge[] {
  return dueFirst(list, (k) => k.review, now);
}

/** Loads the learner's key knowledge for a layout. `reload` re-reads it after a flush. */
export function useKnowledge(layout: string): {
  list: KeyKnowledge[];
  byKey: Record<string, KeyKnowledge>;
  ready: boolean;
  reload(): void;
} {
  const [state, setState] = useState<{ list: KeyKnowledge[]; ready: boolean }>({ list: [], ready: false });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    getKnowledge(layout)
      .then((list) => alive && setState({ list, ready: true }))
      .catch(() => alive && setState({ list: [], ready: true }));
    return () => {
      alive = false;
    };
  }, [layout, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const byKey: Record<string, KeyKnowledge> = {};
  for (const k of state.list) byKey[k.key] = k;
  return { list: state.list, byKey, ready: state.ready, reload };
}
