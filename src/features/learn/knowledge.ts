"use client";

import { useCallback, useEffect, useState } from "react";
import type { HintMode } from "@/content/curriculum/types";
import { locate } from "@/content/keyboard";
import { LAYOUTS } from "@/content/layouts";
import type { Layout, LayoutId } from "@/content/types";
import {
  recordFinger,
  recordPlace,
  recordPress,
  type HintLevel,
  type KeyKnowledge,
  type StreakLight,
} from "@/engine/mastery";
import { applyReview, dueFirst, newReview } from "@/engine/review";
import { getKnowledge, localDay, updateKnowledge } from "@/store/db";

/**
 * What the learner knows about each key, and how it gets recorded.
 *
 * Lessons, recall exercises and the daily session all report through a
 * KnowledgeRecorder; the mastery map and hint fading read the same data.
 */

export type KnowledgeEvent =
  /**
   * A key was typed. `hinted` is true when the keyboard showed where it was.
   * `fade` is false when the step set the hints itself (the key always lit, or
   * the keyboard always hidden) instead of following the key's own hint level:
   * such a press leaves that level alone. Left out, the press moves it.
   */
  | { kind: "press"; key: string; correct: boolean; hinted: boolean; fade?: boolean }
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
        next = recordPress(next, { correct: e.correct, hinted: e.hinted, fade: e.fade }, day);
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

/**
 * A key's knowledge once the unit that teaches it is learned at `now`. A key
 * that has never had a review answer waits one day from here for its first
 * review, however long ago it was first met (in the keyboard tour, say, or a
 * unit opened ahead of the course): a key learned today is not reviewed
 * today. A key with an answer keeps its schedule, so one missed in the unit's
 * key check stays due now. Pure.
 */
export function taughtAt(k: KeyKnowledge, now: number): KeyKnowledge {
  return k.review.last === null ? { ...k, review: newReview(now) } : k;
}

/**
 * Marks keys as taught when their unit is finished: creates their knowledge,
 * and starts the day's wait for the first review of a key that has not had
 * one (see `taughtAt`).
 *
 * That wait starts once, the first time the unit is learned. Pass
 * `again: true` when the unit had been learned before this run: then only the
 * keys with no knowledge yet are created, and every key already stored is
 * left as it is, so a review that is due stays due until it has been done.
 */
export async function introduceKeys(
  layout: string,
  keys: readonly string[],
  now: number,
  options: { again?: boolean } = {},
): Promise<void> {
  const stored = options.again ? new Set((await getKnowledge(layout)).map((k) => k.key)) : null;
  for (const key of keys) {
    if (key.trim() === "" || stored?.has(key)) continue;
    await updateKnowledge(layout, key, now, (k) => taughtAt(k, now));
  }
}

/** Keys whose review is due, most overdue first. */
export function dueKeys(list: readonly KeyKnowledge[], now: number): KeyKnowledge[] {
  return dueFirst(list, (k) => k.review, now);
}

function strongerLight(a: StreakLight, b: StreakLight): StreakLight {
  if (a.lit !== b.lit) return a.lit ? a : b;
  return a.streak >= b.streak ? a : b;
}

/**
 * The two characters of one physical key ("e" and "E", "1" and "!") sit in the
 * same place and are pressed by the same finger, so they share that key's
 * Place and Finger lights: learning where one is means knowing where the other
 * is. Fluency is never shared: each character has to be typed well itself.
 */
export function shareKeyLights(layout: Layout, list: readonly KeyKnowledge[]): KeyKnowledge[] {
  const codeOf = (k: KeyKnowledge) => (k.key.length === 1 ? (locate(layout, k.key)?.key.code ?? null) : null);
  const byCode = new Map<string, KeyKnowledge[]>();
  for (const k of list) {
    const code = codeOf(k);
    if (!code) continue;
    const group = byCode.get(code);
    if (group) group.push(k);
    else byCode.set(code, [k]);
  }
  return list.map((k) => {
    const code = codeOf(k);
    const group = code ? byCode.get(code) : undefined;
    if (!group || group.length < 2) return k;
    return {
      ...k,
      place: group.map((g) => g.place).reduce(strongerLight),
      finger: group.map((g) => g.finger).reduce(strongerLight),
    };
  });
}

/** Key knowledge for a layout as every screen should see it: loaded, with shared key lights applied. */
export async function loadKnowledge(layout: string): Promise<KeyKnowledge[]> {
  const list = await getKnowledge(layout);
  const known = LAYOUTS[layout as LayoutId];
  return known ? shareKeyLights(known, list) : list;
}

/**
 * Loads the learner's key knowledge for a layout. `reload` re-reads it after a
 * flush, and so does another `version`: a page that only shows it hands on how
 * often something arrived from another device. The old list stays until the new one is there.
 */
export function useKnowledge(layout: string, version = 0): {
  list: KeyKnowledge[];
  byKey: Record<string, KeyKnowledge>;
  ready: boolean;
  reload(): void;
} {
  const [state, setState] = useState<{ list: KeyKnowledge[]; ready: boolean }>({ list: [], ready: false });
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let alive = true;
    loadKnowledge(layout)
      .then((list) => alive && setState({ list, ready: true }))
      .catch(() => alive && setState({ list: [], ready: true }));
    return () => {
      alive = false;
    };
  }, [layout, version, reloads]);

  const reload = useCallback(() => setReloads((n) => n + 1), []);
  const byKey: Record<string, KeyKnowledge> = {};
  for (const k of state.list) byKey[k.key] = k;
  return { list: state.list, byKey, ready: state.ready, reload };
}
