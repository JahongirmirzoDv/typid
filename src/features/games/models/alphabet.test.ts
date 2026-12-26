import { describe, expect, it } from "vitest";
import { createRng } from "@/engine/rng";
import {
  PENALTY_MS,
  createAlphabet,
  ghostProgress,
  keyAlphabet,
  medalFor,
  sequenceFor,
  stepAlphabet,
  timeMs,
  type AlphabetState,
  type AlphabetVariant,
} from "./alphabet";

const LETTERS = [..."abcdefghijklmnopqrstuvwxyz"];

function game(variant: AlphabetVariant = "a-z", letters = LETTERS, seed = 1): AlphabetState {
  return createAlphabet({ variant, letters }, createRng(seed));
}

/** Types every key of the run, `gapMs` apart. */
function finish(state: AlphabetState, gapMs: number): AlphabetState {
  let s = state;
  for (const ch of state.keys) {
    s = keyAlphabet(s, ch);
    s = stepAlphabet(s, gapMs);
  }
  return s;
}

describe("Alphabet Sprint: the keys to type", () => {
  it("goes a to z", () => {
    expect(sequenceFor("a-z", LETTERS, createRng(1)).join("")).toBe("abcdefghijklmnopqrstuvwxyz");
  });

  it("goes z to a", () => {
    expect(sequenceFor("z-a", LETTERS, createRng(1)).join("")).toBe("zyxwvutsrqponmlkjihgfedcba");
  });

  it("puts a space between letters, but not after the last", () => {
    const keys = sequenceFor("spaced", LETTERS, createRng(1));
    // 26 letters + 25 spaces
    expect(keys).toHaveLength(51);
    expect(keys.slice(0, 5).join("")).toBe("a b c");
    expect(keys.at(-1)).toBe("z");
  });

  it("shuffles every letter once in random order, the same way for the same seed", () => {
    const a = sequenceFor("random", LETTERS, createRng(5));
    expect([...a].sort().join("")).toBe(LETTERS.join(""));
    expect(a.join("")).not.toBe(LETTERS.join(""));
    expect(sequenceFor("random", LETTERS, createRng(5))).toEqual(a);
    expect(sequenceFor("random", LETTERS, createRng(6))).not.toEqual(a);
  });

  it("keeps to the letters a beginner knows, in alphabet order", () => {
    const known = ["f", "j", "d", "k", "s", "l"];
    expect(sequenceFor("a-z", known, createRng(1)).join("")).toBe("dfjkls");
    expect(sequenceFor("z-a", known, createRng(1)).join("")).toBe("slkjfd");
    expect(new Set(sequenceFor("random", known, createRng(3)))).toEqual(new Set(known));
    expect(sequenceFor("spaced", known, createRng(1)).join("")).toBe("d f j k l s");
  });

  it("ignores anything that is not a letter, and repeats", () => {
    expect(sequenceFor("a-z", ["b", "a", ";", "A", "b", " "], createRng(1))).toEqual(["a", "b"]);
  });
});

describe("Alphabet Sprint: the clock", () => {
  it("does not run before the first key", () => {
    let s = game();
    s = stepAlphabet(s, 5000);
    expect(s.started).toBe(false);
    expect(s.elapsedMs).toBe(0);
  });

  it("starts on the first key and runs until the last", () => {
    let s = game();
    s = keyAlphabet(s, "a");
    expect(s.started).toBe(true);
    s = stepAlphabet(s, 120);
    s = stepAlphabet(s, 80);
    expect(s.elapsedMs).toBe(200);
    expect(s.index).toBe(1);
  });

  it("starts on a wrong first key too", () => {
    let s = game();
    s = keyAlphabet(s, "q");
    expect(s.started).toBe(true);
    expect(s.index).toBe(0);
    expect(s.mistakes).toBe(1);
  });

  it("stops when the last letter is typed", () => {
    // 26 keys; the clock runs between them: 25 gaps × 100 ms = 2500 ms
    const s = finish(game(), 100);
    expect(s.status).toBe("over");
    expect(s.elapsedMs).toBe(2500);
    expect(timeMs(s)).toBe(2500);
    expect(stepAlphabet(s, 1000).elapsedMs).toBe(2500);
    expect(keyAlphabet(s, "a")).toEqual({ ...s, events: [] });
  });
});

describe("Alphabet Sprint: mistakes", () => {
  it("adds half a second for a wrong key and stays on the same letter", () => {
    expect(PENALTY_MS).toBe(500);
    let s = game();
    s = keyAlphabet(s, "a");
    s = stepAlphabet(s, 300);
    s = keyAlphabet(s, "x");
    expect(s.index).toBe(1);
    expect(s.mistakes).toBe(1);
    // 300 ms on the clock + 500 ms penalty
    expect(timeMs(s)).toBe(800);
    expect(s.events).toEqual([{ type: "wrong", expected: "b", typed: "x" }]);
    s = keyAlphabet(s, "x");
    // 300 + 2 × 500
    expect(timeMs(s)).toBe(1300);
  });

  it("takes capital letters as their small ones", () => {
    let s = game();
    s = keyAlphabet(s, "A");
    expect(s.index).toBe(1);
    expect(s.mistakes).toBe(0);
  });

  it("wants the space in the spaced run", () => {
    let s = game("spaced");
    s = keyAlphabet(s, "a");
    s = keyAlphabet(s, "b");
    expect(s.index).toBe(1);
    expect(s.mistakes).toBe(1);
    s = keyAlphabet(s, " ");
    expect(s.index).toBe(2);
  });

  it("ignores Enter", () => {
    const s = keyAlphabet(game(), "\n");
    expect(s.started).toBe(false);
    expect(s.mistakes).toBe(0);
  });
});

describe("Alphabet Sprint: medals", () => {
  it("gives gold at 4 seconds, silver at 6 and bronze at 10", () => {
    expect(medalFor(3999)).toBe("gold");
    expect(medalFor(4000)).toBe("gold");
    expect(medalFor(4001)).toBe("silver");
    expect(medalFor(6000)).toBe("silver");
    expect(medalFor(6001)).toBe("bronze");
    expect(medalFor(10000)).toBe("bronze");
    expect(medalFor(10001)).toBeNull();
  });

  it("scales the times to the number of keys in the run", () => {
    // 51 keys instead of 26: gold at 4000 × 51 / 26 = 7846 ms
    expect(medalFor(7846, 51)).toBe("gold");
    expect(medalFor(7847, 51)).toBe("silver");
    // 8 keys: bronze at 10000 × 8 / 26 = 3077 ms
    expect(medalFor(3077, 8)).toBe("bronze");
    expect(medalFor(3078, 8)).toBeNull();
  });
});

describe("Alphabet Sprint: the ghost of the best run", () => {
  it("moves at the best run's steady pace", () => {
    expect(ghostProgress(0, 4000)).toBe(0);
    expect(ghostProgress(2000, 4000)).toBe(0.5);
    expect(ghostProgress(5000, 4000)).toBe(1);
  });

  it("stays put when there is no best yet", () => {
    expect(ghostProgress(2000, null)).toBe(0);
    expect(ghostProgress(2000, 0)).toBe(0);
  });
});

describe("Alphabet Sprint: determinism", () => {
  it("plays the same run for the same seed", () => {
    expect(finish(game("random", LETTERS, 8), 90)).toEqual(finish(game("random", LETTERS, 8), 90));
  });

  it("only ever asks for allowed letters and the space", () => {
    const known = ["a", "s", "d", "f"];
    for (const variant of ["a-z", "z-a", "random", "spaced"] as const) {
      for (const key of game(variant, known, 3).keys) expect([...known, " "]).toContain(key);
    }
    expect(game("random", known, 3).keys).not.toContain(" ");
  });
});
