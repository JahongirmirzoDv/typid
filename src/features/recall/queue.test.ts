import { describe, expect, it } from "vitest";
import { MAX_RETURNS, RETURN_GAP, answerQueue, continueQueue, currentItem, startQueue, type Queue } from "./queue";

interface Q {
  key: string;
}

const qs = (keys: string): Q[] => keys.split("").map((key) => ({ key }));
const order = (queue: Queue<Q>): string => queue.items.map((i) => (i.retry ? i.q.key.toUpperCase() : i.q.key)).join("");

/** Answers the current question; after a miss, goes on to the next one. */
function play(queue: Queue<Q>, correct: boolean): Queue<Q> {
  const next = answerQueue(queue, correct);
  return next.phase === "wrong" ? continueQueue(next) : next;
}

describe("a round's queue of questions", () => {
  it("starts by asking the first question", () => {
    const queue = startQueue(qs("abc"));
    expect(queue.phase).toBe("asking");
    expect(queue.index).toBe(0);
    expect(currentItem(queue)).toEqual({ q: { key: "a" }, retry: false });
  });

  it("is done at once when there is nothing to ask", () => {
    const queue = startQueue<Q>([]);
    expect(queue.phase).toBe("done");
    expect(currentItem(queue)).toBeNull();
  });

  it("moves straight on after a right answer", () => {
    const queue = answerQueue(startQueue(qs("abc")), true);
    expect(queue.phase).toBe("asking");
    expect(currentItem(queue)?.q.key).toBe("b");
    expect(order(queue)).toBe("abc");
  });

  it("stops on a wrong answer until the learner goes on", () => {
    const wrong = answerQueue(startQueue(qs("abc")), false);
    expect(wrong.phase).toBe("wrong");
    // Still the same question, so the right answer can be shown.
    expect(currentItem(wrong)?.q.key).toBe("a");
    const next = continueQueue(wrong);
    expect(next.phase).toBe("asking");
    expect(currentItem(next)?.q.key).toBe("b");
  });

  it("brings a missed key back after three other questions", () => {
    expect(RETURN_GAP).toBe(3);
    // a is missed at position 0; it returns after b, c and d (shown in capitals).
    const wrong = answerQueue(startQueue(qs("abcdefg")), false);
    expect(order(wrong)).toBe("abcdAefg");
    expect(wrong.items[4]).toEqual({ q: { key: "a" }, retry: true });
  });

  it("brings it back at the end when fewer than three questions are left", () => {
    let queue = startQueue(qs("abc"));
    queue = play(queue, true);
    // b is missed with only c left: b returns after c.
    queue = answerQueue(queue, false);
    expect(order(queue)).toBe("abcB");
    // The last question missed comes straight back.
    queue = continueQueue(queue);
    queue = play(queue, true);
    queue = answerQueue(queue, false);
    expect(order(queue)).toBe("abcBB");
  });

  it("stops bringing a key back after two returns", () => {
    expect(MAX_RETURNS).toBe(2);
    let queue = startQueue(qs("a"));
    queue = play(queue, false);
    expect(order(queue)).toBe("aA");
    queue = play(queue, false);
    expect(order(queue)).toBe("aAA");
    // The third miss of the same key ends the round instead of looping for ever.
    queue = play(queue, false);
    expect(order(queue)).toBe("aAA");
    expect(queue.phase).toBe("done");
  });

  it("finishes after the last question", () => {
    let queue = startQueue(qs("ab"));
    queue = play(queue, true);
    queue = play(queue, true);
    expect(queue.phase).toBe("done");
    expect(currentItem(queue)).toBeNull();
  });

  it("ignores an answer while the right answer is on show, or after the end", () => {
    const wrong = answerQueue(startQueue(qs("abc")), false);
    expect(answerQueue(wrong, true)).toBe(wrong);
    const asking = startQueue(qs("abc"));
    expect(continueQueue(asking)).toBe(asking);
    const done = play(startQueue(qs("a")), true);
    expect(answerQueue(done, true)).toBe(done);
  });

  it("leaves the queue it was given untouched", () => {
    const queue = startQueue(qs("abcdef"));
    const copy = structuredClone(queue);
    answerQueue(queue, false);
    expect(queue).toEqual(copy);
  });
});
