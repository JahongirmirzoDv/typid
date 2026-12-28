import { describe, expect, it } from "vitest";
import type { VimState } from "@/engine/vim/types";
import { matcherOf } from "./matches";

const state = (searchShown: string | null, hlsearch = true) => ({ searchShown, options: { hlsearch, ignorecase: false, smartcase: false } }) as VimState;

describe("matcherOf", () => {
  it("finds every match on a line", () => {
    expect(matcherOf(state("an"))!("banana")).toEqual([[1, 3], [3, 5]]);
    expect(matcherOf(state("\\<at\\>"))!("at a bat at")).toEqual([[0, 2], [9, 11]]);
    expect(matcherOf(state("x*"))!("axxb")).toEqual([[1, 3]]);
  });
  it("is the same function for the same pattern", () => {
    expect(matcherOf(state("a"))).toBe(matcherOf(state("a")));
    expect(matcherOf(state("a"))).not.toBe(matcherOf(state("b")));
  });
  it("marks nothing without a search, or for a pattern that makes no sense", () => {
    expect(matcherOf(state(null))).toBeNull();
    expect(matcherOf(state("a", false))).toBeNull();
    expect(matcherOf(state("\\(a"))).toBeNull();
  });
});
