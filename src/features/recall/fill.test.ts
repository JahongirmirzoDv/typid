import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import { FILL_SECONDS, fillAnswer, fillClock, fillCurrent, fillDone, fillSeconds, fillSummary, startFill } from "./fill";

const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");

describe("fill the keyboard", () => {
  it("gives 80 seconds for all 26 letters", () => {
    expect(FILL_SECONDS).toBe(80);
    expect(fillSeconds(LETTERS.length)).toBe(80);
  });

  it("gives fewer letters the same pace, in whole seconds", () => {
    // Half the alphabet gets half the time: 13 × 80 / 26 = 40.
    expect(fillSeconds(13)).toBe(40);
    // 4 × 80 / 26 = 12.31, and a started second is given whole: 13.
    expect(fillSeconds(4)).toBe(13);
    // 2 × 80 / 26 = 6.15 -> 7.
    expect(fillSeconds(2)).toBe(7);
    // 1 × 80 / 26 = 3.08 -> 4.
    expect(fillSeconds(1)).toBe(4);
    // 25 × 80 / 26 = 76.92 -> 77: never more than the whole alphabet gets.
    expect(fillSeconds(25)).toBe(77);
    expect(fillSeconds(0)).toBe(0);
  });

  it("offers every letter once, in a random order that depends on the seed", () => {
    const fill = startFill(LETTERS, createRng(4));
    expect([...fill.order].sort()).toEqual(LETTERS);
    expect(fill.order).not.toEqual(LETTERS);
    expect(startFill(LETTERS, createRng(4)).order).toEqual(fill.order);
    expect(startFill(LETTERS, createRng(5)).order).not.toEqual(fill.order);
  });

  it("offers one letter at a time and moves on after each answer, right or wrong", () => {
    let fill = startFill(["a", "b", "c"], createRng(1));
    const [first, second, third] = fill.order;
    expect(fillCurrent(fill)).toBe(first);
    fill = fillAnswer(fill, true);
    expect(fillCurrent(fill)).toBe(second);
    fill = fillAnswer(fill, false);
    expect(fillCurrent(fill)).toBe(third);
    expect(fillDone(fill)).toBe(false);
    fill = fillAnswer(fill, true);
    expect(fillCurrent(fill)).toBeNull();
    expect(fillDone(fill)).toBe(true);
  });

  it("sums up what was placed, misplaced and never reached", () => {
    let fill = startFill(["a", "b", "c", "d"], createRng(2));
    const [first, second, third, fourth] = fill.order;
    fill = fillAnswer(fill, true);
    fill = fillAnswer(fill, false);
    fill = fillAnswer(fill, true);
    // Time ran out before the fourth letter.
    expect(fillSummary(fill)).toEqual({ placed: [first, third], misplaced: [second], unreached: [fourth] });
  });

  it("ignores answers after the last letter", () => {
    let fill = startFill(["a"], createRng(2));
    fill = fillAnswer(fill, true);
    expect(fillAnswer(fill, false)).toBe(fill);
  });

  it("is done at once with no letters", () => {
    expect(fillDone(startFill([], createRng(1)))).toBe(true);
  });
});

describe("fillClock", () => {
  it("writes the time left as minutes and seconds, rounding up", () => {
    expect(fillClock(80_000)).toBe("1:20");
    // 79.2 s left still shows 1:20 until the second is used up.
    expect(fillClock(79_200)).toBe("1:20");
    expect(fillClock(59_000)).toBe("0:59");
    expect(fillClock(900)).toBe("0:01");
    expect(fillClock(0)).toBe("0:00");
    expect(fillClock(-50)).toBe("0:00");
  });
});
