import { describe, expect, it } from "vitest";
import type { WordState } from "@/engine/types";
import { letterModel } from "./model";

function word(target: string, typed: string, extra: Partial<WordState> = {}): WordState {
  return { target, typed, sep: " ", indent: 0, committed: false, sepTyped: false, ...extra };
}

const states = (w: WordState, blind = false) => letterModel(w, blind).letters.map((l) => `${l.text}:${l.state}`);

describe("letterModel", () => {
  it("shows untyped letters as pending", () => {
    expect(states(word("cat", ""))).toEqual(["c:pending", "a:pending", "t:pending"]);
  });

  it("marks typed letters right or wrong, keeping the target letter visible", () => {
    expect(states(word("cat", "cx"))).toEqual(["c:correct", "a:incorrect", "t:pending"]);
  });

  it("appends what was typed past the end of the word as extra letters", () => {
    expect(states(word("cat", "catzz"))).toEqual(["c:correct", "a:correct", "t:correct", "z:extra", "z:extra"]);
  });

  it("underlines a submitted word that is wrong, but not one still being typed", () => {
    expect(letterModel(word("cat", "cx"), false).error).toBe(false);
    expect(letterModel(word("cat", "cx", { committed: true }), false).error).toBe(true);
    expect(letterModel(word("cat", "cat", { committed: true }), false).error).toBe(false);
  });

  it("adds a visible Enter mark after a word that ends a line", () => {
    const m = letterModel(word("cat", "", { sep: "\n" }), false);
    expect(m.letters.at(-1)).toEqual({ text: "↵", state: "mark" });
    expect(m.typeable).toBe(3);
  });

  it("hides mistakes in blind mode", () => {
    expect(states(word("cat", "cxtz"), true)).toEqual(["c:correct", "a:correct", "t:correct", "z:correct"]);
    expect(letterModel(word("cat", "cx", { committed: true }), true).error).toBe(false);
  });
});
