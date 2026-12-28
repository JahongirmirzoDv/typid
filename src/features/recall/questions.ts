/**
 * Builds the questions of a recall round. Pure: the caller passes the time
 * (`now`) and a seeded `Rng`, so the same seed always gives the same round.
 */
import { keyName, neighbour, type Direction } from "@/content/keyboard";
import type { Finger, Layout } from "@/content/types";
import type { KeyKnowledge } from "@/engine/mastery";
import type { Rng } from "@/engine/rng";
import { dueKeys } from "@/features/learn/knowledge";
import type { ExerciseId, LightName } from "./exercises";
import { QUIZ_FINGERS, codeOf, keysOfFinger, roundSize, type SixFinger } from "./keyset";

function isUnlit(k: KeyKnowledge, light: LightName | undefined): boolean {
  if (light) return !k[light].lit;
  return !k.place.lit || !k.finger.lit || !k.fluency.lit;
}

/**
 * Chooses which keys to ask, in order, `count` of them.
 *
 * First the keys due for review (most overdue first), then keys never seen,
 * then keys whose light is still off, then the rest; each of the last three
 * groups in random order. `light` names the one light the exercise can move;
 * without it, a key counts as unlit while any of its three lights is off.
 *
 * When there are fewer keys than questions, the round goes over all of them
 * again in a fresh random order, never asking the same key twice in a row.
 */
export function pickQuestions(
  keys: readonly string[],
  knowledge: readonly KeyKnowledge[],
  now: number,
  rng: Rng,
  count: number,
  light?: LightName,
): string[] {
  const pool = [...new Set(keys)];
  if (pool.length === 0 || count <= 0) return [];

  const inPlay = new Set(pool);
  const known = new Map<string, KeyKnowledge>();
  for (const k of knowledge) if (inPlay.has(k.key)) known.set(k.key, k);

  const due = dueKeys([...known.values()], now).map((k) => k.key);
  const isDue = new Set(due);
  const unseen: string[] = [];
  const unlit: string[] = [];
  const rest: string[] = [];
  for (const key of pool) {
    if (isDue.has(key)) continue;
    const k = known.get(key);
    if (!k) unseen.push(key);
    else if (isUnlit(k, light)) unlit.push(key);
    else rest.push(key);
  }

  const out = [...due, ...rng.shuffle(unseen), ...rng.shuffle(unlit), ...rng.shuffle(rest)];
  while (out.length < count) {
    const again = rng.shuffle(pool);
    // Do not open a new pass with the key that closed the last one.
    if (again.length > 1 && again[0] === out[out.length - 1]) {
      const swap = 1 + rng.int(again.length - 1);
      [again[0], again[swap]] = [again[swap], again[0]];
    }
    out.push(...again);
  }
  return out.slice(0, count);
}

/** A question about one key: find it, place it, name it, or pick its finger. */
export interface KeyQuestion {
  key: string;
}

/** A full round of one-key questions for the keys in play (see `pickQuestions` and `roundSize`). */
export function keyQuestions(
  keys: readonly string[],
  knowledge: readonly KeyKnowledge[],
  now: number,
  rng: Rng,
  light: LightName,
): KeyQuestion[] {
  const count = roundSize(new Set(keys).size);
  return pickQuestions(keys, knowledge, now, rng, count, light).map((key) => ({ key }));
}

/** "What is above D?": `from` and `direction` make the question, `key` is the answer. */
export interface NeighbourQuestion {
  /** The answer: the key next to `from`. Knowledge is recorded for this key. */
  key: string;
  from: string;
  direction: Direction;
}

const DIRECTIONS: readonly Direction[] = ["up", "down", "left", "right"];

/** Every neighbour question whose two keys are both in play. */
export function neighbourPairs(layout: Layout, keys: readonly string[]): NeighbourQuestion[] {
  const keyByCode = new Map<string, string>();
  for (const key of new Set(keys)) {
    const code = codeOf(layout, key);
    if (code) keyByCode.set(code, key);
  }
  const pairs: NeighbourQuestion[] = [];
  for (const [code, from] of keyByCode) {
    for (const direction of DIRECTIONS) {
      const next = neighbour(code, direction, layout);
      const key = next ? keyByCode.get(next) : undefined;
      if (key !== undefined) pairs.push({ key, from, direction });
    }
  }
  return pairs;
}

const PROMPT: Readonly<Record<Direction, string>> = {
  up: "above",
  down: "below",
  left: "left of",
  right: "right of",
};

/** The question in words: "What is above D?", "What is left of K?". */
export function neighbourPrompt(layout: Layout, q: NeighbourQuestion): string {
  return `What is ${PROMPT[q.direction]} ${keyName(layout, codeOf(layout, q.from) ?? "")}?`;
}

/** The answer in words: "E is above D." */
export function neighbourAnswer(layout: Layout, q: NeighbourQuestion): string {
  const name = (key: string) => keyName(layout, codeOf(layout, key) ?? "");
  return `${name(q.key)} is ${PROMPT[q.direction]} ${name(q.from)}.`;
}

/**
 * `count` neighbour questions. The answers are chosen like any other round
 * (`pickQuestions`, by their Place light); each answer then gets one of the
 * questions that lead to it, a different one each time it comes up.
 *
 * `only` narrows the answers to some of the keys in play (to practise missed
 * keys); the key a question starts from may still be any key in play.
 */
export function neighbourQuestions(
  layout: Layout,
  keys: readonly string[],
  knowledge: readonly KeyKnowledge[],
  now: number,
  rng: Rng,
  count: number,
  only?: readonly string[],
): NeighbourQuestion[] {
  const wanted = only ? new Set(only) : null;
  const byAnswer = new Map<string, NeighbourQuestion[]>();
  for (const pair of neighbourPairs(layout, keys)) {
    if (wanted && !wanted.has(pair.key)) continue;
    const list = byAnswer.get(pair.key);
    if (list) list.push(pair);
    else byAnswer.set(pair.key, [pair]);
  }
  if (byAnswer.size === 0) return [];

  const turn = new Map<string, number>();
  for (const [key, list] of byAnswer) byAnswer.set(key, rng.shuffle(list));

  return pickQuestions([...byAnswer.keys()], knowledge, now, rng, count, "place").map((key) => {
    const list = byAnswer.get(key)!;
    const n = turn.get(key) ?? 0;
    turn.set(key, n + 1);
    return list[n % list.length];
  });
}

/** One finger to sweep: type every key in `keys`. */
export interface SweepQuestion {
  /** The finger again, as the question's identity in the round's queue. */
  key: string;
  finger: Finger;
  /** The keys in play this finger owns, in keyboard order. */
  keys: string[];
}

/**
 * One sweep per finger that owns a key in play. Fingers come in the order of
 * their most pressing key: one due for review first, then one never seen, then
 * one with its Finger light off.
 *
 * `only` keeps just the fingers that own one of those keys (to practise missed
 * keys); such a finger is still swept over all its keys in play.
 */
export function sweepQuestions(
  layout: Layout,
  keys: readonly string[],
  knowledge: readonly KeyKnowledge[],
  now: number,
  rng: Rng,
  six: SixFinger = "right",
  only?: readonly string[],
): SweepQuestion[] {
  const wanted = only ? new Set(only) : null;
  const owner = new Map<string, Finger>();
  const questions = new Map<Finger, SweepQuestion>();
  for (const finger of QUIZ_FINGERS) {
    const owned = keysOfFinger(layout, finger, keys, six);
    if (owned.length === 0) continue;
    if (wanted && !owned.some((key) => wanted.has(key))) continue;
    questions.set(finger, { key: finger, finger, keys: owned });
    for (const key of owned) owner.set(key, finger);
  }

  const order: SweepQuestion[] = [];
  const asked = new Set<Finger>();
  for (const key of pickQuestions([...owner.keys()], knowledge, now, rng, owner.size, "finger")) {
    const finger = owner.get(key)!;
    if (asked.has(finger)) continue;
    asked.add(finger);
    order.push(questions.get(finger)!);
  }
  return order;
}

/**
 * True when an exercise has something to ask. `keys` are the keys in play;
 * `asked` are the ones the round is about (all of them unless given).
 */
export function hasQuestions(
  id: ExerciseId,
  layout: Layout,
  keys: readonly string[],
  asked: readonly string[] = keys,
): boolean {
  const inPlay = new Set(keys);
  const wanted = asked.filter((key) => inPlay.has(key));
  if (wanted.length === 0) return false;
  // Neighbours needs a wanted key that sits next to another key in play.
  if (id === "neighbours") return neighbourPairs(layout, keys).some((pair) => wanted.includes(pair.key));
  return true;
}
