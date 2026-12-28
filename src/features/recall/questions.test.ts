import { describe, expect, it } from "vitest";
import { neighbour } from "@/content/keyboard";
import { LAYOUTS } from "@/content/layouts";
import { newKnowledge, type KeyKnowledge } from "@/engine/mastery";
import { DAY_MS } from "@/engine/review";
import { createRng } from "@/engine/rng";
import { allLetters, codeOf } from "./keyset";
import {
  hasQuestions,
  keyQuestions,
  neighbourAnswer,
  neighbourPairs,
  neighbourPrompt,
  neighbourQuestions,
  pickQuestions,
  sweepQuestions,
} from "./questions";

const qwerty = LAYOUTS.qwerty;
const NOW = Date.UTC(2026, 11, 26, 12);

/** A key the learner has met. `dueIn` is days from NOW (negative: overdue). */
function known(key: string, dueIn: number, lit: Partial<Record<"place" | "finger" | "fluency", boolean>> = {}): KeyKnowledge {
  const k = newKnowledge(key, NOW - 30 * DAY_MS);
  return {
    ...k,
    place: { ...k.place, lit: lit.place ?? false },
    finger: { ...k.finger, lit: lit.finger ?? false },
    fluency: { ...k.fluency, lit: lit.fluency ?? false },
    review: { box: 1, due: NOW + dueIn * DAY_MS, last: NOW - DAY_MS },
  };
}

const ALL_LIT = { place: true, finger: true, fluency: true };

describe("pickQuestions", () => {
  it("returns exactly the number of questions asked for", () => {
    expect(pickQuestions(allLetters(qwerty), [], NOW, createRng(1), 20)).toHaveLength(20);
    expect(pickQuestions(["f", "j"], [], NOW, createRng(1), 6)).toHaveLength(6);
  });

  it("returns nothing for an empty key set or a count of zero", () => {
    expect(pickQuestions([], [], NOW, createRng(1), 20)).toEqual([]);
    expect(pickQuestions(["f"], [], NOW, createRng(1), 0)).toEqual([]);
  });

  it("asks keys due for review first, the most overdue first", () => {
    const knowledge = [
      known("a", 3, ALL_LIT),
      known("s", -1, ALL_LIT),
      known("d", -5, ALL_LIT),
      known("f", 2, ALL_LIT),
      known("j", -2, ALL_LIT),
    ];
    // d is 5 days overdue, j 2 days, s 1 day; a and f are not due.
    const picked = pickQuestions(["a", "s", "d", "f", "j"], knowledge, NOW, createRng(7), 5);
    expect(picked.slice(0, 3)).toEqual(["d", "j", "s"]);
    expect(picked.slice(3).sort()).toEqual(["a", "f"]);
  });

  it("then asks keys never seen, then keys with an unlit light, then the rest", () => {
    const knowledge = [
      known("a", 3, ALL_LIT),
      known("s", 3, { place: true, finger: true, fluency: false }),
      known("d", 3, ALL_LIT),
      known("f", 3, { place: false, finger: true, fluency: true }),
    ];
    // "j" and "k" have no knowledge at all.
    const picked = pickQuestions(["a", "s", "d", "f", "j", "k"], knowledge, NOW, createRng(3), 6);
    expect(picked.slice(0, 2).sort()).toEqual(["j", "k"]);
    expect(picked.slice(2, 4).sort()).toEqual(["f", "s"]);
    expect(picked.slice(4).sort()).toEqual(["a", "d"]);
  });

  it("looks only at the light the exercise can move, when one is named", () => {
    const knowledge = [
      known("a", 3, { place: true, finger: false, fluency: false }),
      known("s", 3, { place: false, finger: true, fluency: true }),
    ];
    // For a placing exercise only "s" still has its Place light off.
    expect(pickQuestions(["a", "s"], knowledge, NOW, createRng(1), 2, "place")).toEqual(["s", "a"]);
    // For a finger exercise only "a" still has its Finger light off.
    expect(pickQuestions(["a", "s"], knowledge, NOW, createRng(1), 2, "finger")).toEqual(["a", "s"]);
  });

  it("ignores what is known about keys that are not in play", () => {
    const picked = pickQuestions(["a", "s"], [known("z", -9), known("a", 3, ALL_LIT), known("s", 3, ALL_LIT)], NOW, createRng(1), 2);
    expect(picked.sort()).toEqual(["a", "s"]);
  });

  it("asks every key once before any key twice", () => {
    const letters = allLetters(qwerty);
    const picked = pickQuestions(letters, [], NOW, createRng(11), 26);
    expect([...picked].sort()).toEqual(letters);
    expect(pickQuestions([...letters, "a", "b"], [], NOW, createRng(11), 26).sort()).toEqual(letters);
  });

  it("goes round a small key set again without asking the same key twice in a row", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const picked = pickQuestions(["f", "j", "d"], [], NOW, createRng(seed), 9);
      expect(picked).toHaveLength(9);
      // Three passes over three keys: each key exactly three times.
      for (const key of ["f", "j", "d"]) expect(picked.filter((k) => k === key), `seed ${seed}`).toHaveLength(3);
      for (let i = 1; i < picked.length; i++) expect(picked[i], `seed ${seed} at ${i}`).not.toBe(picked[i - 1]);
    }
  });

  it("repeats a single key when it is the only one", () => {
    expect(pickQuestions(["f"], [], NOW, createRng(1), 3)).toEqual(["f", "f", "f"]);
  });

  it("gives the same round for the same seed and a different one for another seed", () => {
    const letters = allLetters(qwerty);
    const a = pickQuestions(letters, [], NOW, createRng(42), 20);
    expect(pickQuestions(letters, [], NOW, createRng(42), 20)).toEqual(a);
    expect(pickQuestions(letters, [], NOW, createRng(43), 20)).not.toEqual(a);
  });
});

describe("neighbourPairs", () => {
  it("finds every question whose two keys are both in play", () => {
    // Around D: above is E, below is C, left is S, right is F; and each of those points back at D.
    const pairs = neighbourPairs(qwerty, ["d", "e", "c", "s", "f"]);
    const text = pairs.map((p) => `${p.from} ${p.direction} ${p.key}`).sort();
    expect(text).toEqual(
      ["d up e", "d down c", "d left s", "d right f", "e down d", "c up d", "s right d", "f left d"].sort(),
    );
  });

  it("goes by the keys of a UK keyboard, where \\ is beside Z and # beside '", () => {
    const uk = LAYOUTS["qwerty-uk"];
    const text = (layout: typeof uk) =>
      neighbourPairs(layout, ["\\", "z", "'", "#"]).map((p) => `${p.from} ${p.direction} ${p.key}`);
    expect(text(uk)).toEqual(["\\ right z", "z left \\", "' right #", "# left '"]);
    expect(text(qwerty)).toEqual([]);
  });

  it("has nothing to ask when no two keys in play touch", () => {
    // G sits between F and J's neighbour H, so F and J are not neighbours.
    expect(neighbourPairs(qwerty, ["f", "j"])).toEqual([]);
  });

  it("never asks about a key outside the set", () => {
    const letters = allLetters(qwerty);
    for (const p of neighbourPairs(qwerty, letters)) {
      expect(letters).toContain(p.from);
      expect(letters).toContain(p.key);
      expect(neighbour(codeOf(qwerty, p.from)!, p.direction)).toBe(codeOf(qwerty, p.key));
    }
  });
});

describe("neighbourPrompt", () => {
  it("asks the question in plain words", () => {
    expect(neighbourPrompt(qwerty, { from: "d", direction: "up", key: "e" })).toBe("What is above D?");
    expect(neighbourPrompt(qwerty, { from: "d", direction: "down", key: "c" })).toBe("What is below D?");
    expect(neighbourPrompt(qwerty, { from: "k", direction: "left", key: "j" })).toBe("What is left of K?");
    expect(neighbourPrompt(qwerty, { from: "k", direction: "right", key: "l" })).toBe("What is right of K?");
  });
});

describe("neighbourQuestions", () => {
  it("builds the number of questions asked for, each with a true answer", () => {
    const letters = allLetters(qwerty);
    const qs = neighbourQuestions(qwerty, letters, [], NOW, createRng(5), 20);
    expect(qs).toHaveLength(20);
    for (const q of qs) expect(neighbour(codeOf(qwerty, q.from)!, q.direction)).toBe(codeOf(qwerty, q.key));
  });

  it("asks first for answers that are due for review", () => {
    const keys = ["d", "e", "c", "s", "f"];
    const knowledge = [known("d", 3, ALL_LIT), known("e", 3, ALL_LIT), known("c", -4, ALL_LIT), known("s", 3, ALL_LIT), known("f", 3, ALL_LIT)];
    const qs = neighbourQuestions(qwerty, keys, knowledge, NOW, createRng(2), 5);
    // Only "d down" has the answer C.
    expect(qs[0]).toEqual({ from: "d", direction: "down", key: "c" });
  });

  it("is empty when there is nothing to ask", () => {
    expect(neighbourQuestions(qwerty, ["f", "j"], [], NOW, createRng(2), 6)).toEqual([]);
  });

  it("does not repeat the same question while another one has the same answer", () => {
    // D can be asked four ways; four questions about D in a row must all differ.
    const keys = ["d", "e", "c", "s", "f"];
    const lit = keys.filter((k) => k !== "d").map((k) => known(k, 3, ALL_LIT));
    for (let seed = 1; seed <= 20; seed++) {
      const qs = neighbourQuestions(qwerty, keys, [...lit, known("d", -1)], NOW, createRng(seed), 20).filter((q) => q.key === "d");
      const firstFour = qs.slice(0, 4).map((q) => `${q.from} ${q.direction}`);
      expect(new Set(firstFour).size, `seed ${seed}`).toBe(4);
    }
  });
});

describe("sweepQuestions", () => {
  it("asks each of the eight fingers once, with the keys it owns", () => {
    const letters = allLetters(qwerty);
    const qs = sweepQuestions(qwerty, letters, [], NOW, createRng(9));
    expect(qs).toHaveLength(8);
    expect(new Set(qs.map((q) => q.finger)).size).toBe(8);
    expect(qs.flatMap((q) => q.keys).sort()).toEqual(letters);
    expect(qs.find((q) => q.finger === "left-index")!.keys).toEqual(["r", "t", "f", "g", "v", "b"]);
    // The finger is the question's identity, so a missed finger can come back.
    for (const q of qs) expect(q.key).toBe(q.finger);
  });

  it("leaves out fingers that own no key in play", () => {
    const qs = sweepQuestions(qwerty, ["f", "j"], [], NOW, createRng(9));
    expect(qs.map((q) => q.finger).sort()).toEqual(["left-index", "right-index"]);
  });

  it("starts with the finger that owns a key due for review", () => {
    const letters = allLetters(qwerty);
    const knowledge = letters.map((k) => known(k, k === "o" ? -3 : 3, ALL_LIT));
    for (let seed = 1; seed <= 10; seed++) {
      expect(sweepQuestions(qwerty, letters, knowledge, NOW, createRng(seed))[0].finger).toBe("right-ring");
    }
  });
});

describe("keyQuestions", () => {
  it("asks about 20 keys of a big set, and three passes over a small one", () => {
    expect(keyQuestions(allLetters(qwerty), [], NOW, createRng(1), "place")).toHaveLength(20);
    const few = keyQuestions(["f", "j"], [], NOW, createRng(1), "place");
    expect(few).toHaveLength(6);
    expect(few.every((q) => q.key === "f" || q.key === "j")).toBe(true);
  });
});

describe("neighbourAnswer", () => {
  it("gives the answer as a sentence", () => {
    expect(neighbourAnswer(qwerty, { from: "d", direction: "up", key: "e" })).toBe("E is above D.");
    expect(neighbourAnswer(qwerty, { from: "k", direction: "left", key: "j" })).toBe("J is left of K.");
  });
});

describe("hasQuestions", () => {
  it("needs at least one key", () => {
    expect(hasQuestions("find", qwerty, [])).toBe(false);
    expect(hasQuestions("find", qwerty, ["f"])).toBe(true);
    expect(hasQuestions("fill", qwerty, ["f", "j"])).toBe(true);
  });

  it("needs two keys that touch for Neighbours", () => {
    expect(hasQuestions("neighbours", qwerty, ["f", "j"])).toBe(false);
    expect(hasQuestions("neighbours", qwerty, ["f", "j", "d", "k"])).toBe(true);
  });
});

describe("practising only some keys", () => {
  const letters = allLetters(qwerty);

  it("asks neighbour questions only for the chosen answers, starting from any key in play", () => {
    const qs = neighbourQuestions(qwerty, letters, [], NOW, createRng(3), 6, ["e"]);
    expect(qs).toHaveLength(6);
    expect(qs.every((q) => q.key === "e")).toBe(true);
    // E is right of W, left of R and above D (the 3 key is not in play): three different questions.
    expect([...new Set(qs.map((q) => q.from))].sort()).toEqual(["d", "r", "w"]);
  });

  it("sweeps only the fingers that own a chosen key, with all their keys in play", () => {
    const qs = sweepQuestions(qwerty, letters, [], NOW, createRng(3), "right", ["e", "y"]);
    expect(qs.map((q) => q.finger).sort()).toEqual(["left-middle", "right-index"]);
    expect(qs.find((q) => q.finger === "left-middle")!.keys).toEqual(["e", "d", "c"]);
  });

  it("knows whether there is anything to ask about the chosen keys", () => {
    expect(hasQuestions("neighbours", qwerty, letters, ["e"])).toBe(true);
    // With only F, J and D in play, nothing sits next to J.
    expect(hasQuestions("neighbours", qwerty, ["f", "j", "d"], ["j"])).toBe(false);
    expect(hasQuestions("neighbours", qwerty, ["f", "j", "d"], ["f"])).toBe(true);
    expect(hasQuestions("find", qwerty, letters, [])).toBe(false);
    expect(hasQuestions("sweep", qwerty, letters, ["e"])).toBe(true);
  });
});
