/**
 * The questions of one round, in the order they are asked. A right answer
 * moves straight on. A wrong answer stops on the question, so the right answer
 * can be shown, and brings the same question back a little later in the round.
 *
 * Pure: every function returns a new queue and leaves the one it was given.
 */

/** A missed question comes back after this many other questions (or at the end of the round). */
export const RETURN_GAP = 3;
/** How many times one key may come back in a round, so a hard key cannot go on for ever. */
export const MAX_RETURNS = 2;

export interface QueueItem<Q> {
  q: Q;
  /** True when this is a missed question coming back: it no longer counts towards the score. */
  retry: boolean;
}

export interface Queue<Q> {
  items: readonly QueueItem<Q>[];
  /** Position of the question being asked. */
  index: number;
  /** `asking`: waiting for an answer. `wrong`: the right answer is on show. `done`: the round is over. */
  phase: "asking" | "wrong" | "done";
  /** How many times each key has come back so far. */
  returns: Readonly<Record<string, number>>;
}

/** A fresh round asking `questions` in order. */
export function startQueue<Q>(questions: readonly Q[]): Queue<Q> {
  return {
    items: questions.map((q) => ({ q, retry: false })),
    index: 0,
    phase: questions.length > 0 ? "asking" : "done",
    returns: {},
  };
}

/** The question being asked (or whose answer is on show); `null` once the round is over. */
export function currentItem<Q>(queue: Queue<Q>): QueueItem<Q> | null {
  return queue.phase === "done" ? null : (queue.items[queue.index] ?? null);
}

function advance<Q>(queue: Queue<Q>): Queue<Q> {
  const index = queue.index + 1;
  return { ...queue, index, phase: index < queue.items.length ? "asking" : "done" };
}

/**
 * Records the answer to the current question. Right: on to the next question.
 * Wrong: the queue waits in `wrong` (see `continueQueue`) and the question is
 * put back `RETURN_GAP` questions later, unless its key has already come back
 * `MAX_RETURNS` times. Ignored unless a question is being asked.
 */
export function answerQueue<Q extends { key: string }>(queue: Queue<Q>, correct: boolean): Queue<Q> {
  if (queue.phase !== "asking") return queue;
  if (correct) return advance(queue);

  const { q } = queue.items[queue.index];
  const returned = queue.returns[q.key] ?? 0;
  if (returned >= MAX_RETURNS) return { ...queue, phase: "wrong" };

  const at = Math.min(queue.index + 1 + RETURN_GAP, queue.items.length);
  const items = [...queue.items.slice(0, at), { q, retry: true }, ...queue.items.slice(at)];
  return { ...queue, items, phase: "wrong", returns: { ...queue.returns, [q.key]: returned + 1 } };
}

/** Leaves a wrong answer behind and asks the next question. Ignored in any other phase. */
export function continueQueue<Q>(queue: Queue<Q>): Queue<Q> {
  return queue.phase === "wrong" ? advance(queue) : queue;
}
