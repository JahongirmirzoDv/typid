import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { groupDrill, wordsContaining } from "./groups";

const POOL = ["the", "and", "then", "other", "cat", "bath", "here", "she", "when", "in", "thing", "into", "find"];

describe("wordsContaining", () => {
  it("returns the first words that contain the group, in pool order", () => {
    // the, then, other and bath have "th"; the limit keeps the first three.
    expect(wordsContaining(POOL, "th", 3)).toEqual(["the", "then", "other"]);
    expect(wordsContaining(POOL, "th", 10)).toEqual(["the", "then", "other", "bath", "thing"]);
  });

  it("finds the group anywhere in the word", () => {
    // Start (into), end (in), middle (thing, find).
    expect(wordsContaining(POOL, "in", 10)).toEqual(["in", "thing", "into", "find"]);
  });

  it("returns nothing for an unknown or empty group, or a limit of zero", () => {
    expect(wordsContaining(POOL, "zz", 5)).toEqual([]);
    expect(wordsContaining(POOL, "", 5)).toEqual([]);
    expect(wordsContaining(POOL, "th", 0)).toEqual([]);
  });
});

describe("groupDrill", () => {
  const groups = ["th", "he", "in"];

  it("gives the same drill for the same seed", () => {
    expect(groupDrill(groups, createRng("g"), { count: 30 })).toEqual(groupDrill(groups, createRng("g"), { count: 30 }));
  });

  it("types every group twice by default, one group after another", () => {
    const out = groupDrill(groups, createRng(1));
    // Three groups, twice each: six items, in pairs.
    expect(out).toHaveLength(6);
    for (let i = 0; i < out.length; i += 2) expect(out[i]).toBe(out[i + 1]);
    expect(new Set(out)).toEqual(new Set(groups));
  });

  it("honours the number of repeats", () => {
    const out = groupDrill(groups, createRng(2), { repeat: 3 });
    // Three groups, three times each: nine items, in threes.
    expect(out).toHaveLength(9);
    for (let i = 0; i < out.length; i += 3) expect(new Set(out.slice(i, i + 3)).size).toBe(1);
    expect(groupDrill(["th"], createRng(2), { repeat: 1 })).toEqual(["th"]);
  });

  it("goes round the groups again until it has the requested number of items", () => {
    const out = groupDrill(groups, createRng(3), { count: 40 });
    expect(out).toHaveLength(40);
    // 40 items in pairs: 20 blocks, so each of the three groups leads 6 or 7 of them.
    for (const g of groups) {
      const blocks = out.filter((x, i) => i % 2 === 0 && x === g).length;
      expect([6, 7]).toContain(blocks);
    }
    // The same group never comes twice in a row.
    for (let i = 2; i < out.length; i += 2) expect(out[i]).not.toBe(out[i - 2]);
  });

  it("cuts the last block short to hit the count exactly", () => {
    expect(groupDrill(groups, createRng(4), { repeat: 3, count: 10 })).toHaveLength(10);
    expect(groupDrill(groups, createRng(4), { count: 1 })).toHaveLength(1);
  });

  it("follows each group with real words that contain it when given a pool", () => {
    // Only "cat" and "bath" contain "at": the drill is "at at" then those two words.
    const out = groupDrill(["at"], createRng(5), { pool: POOL });
    expect(out).toHaveLength(4);
    expect(out.slice(0, 2)).toEqual(["at", "at"]);
    expect([...out.slice(2)].sort()).toEqual(["bath", "cat"]);
  });

  it("honours the number of words per group", () => {
    const out = groupDrill(["th", "in"], createRng(6), { pool: POOL, wordsPerGroup: 3 });
    // Two blocks of 2 repeats + 3 words.
    expect(out).toHaveLength(10);
    for (const start of [0, 5]) {
      const g = out[start];
      expect(out[start + 1]).toBe(g);
      const words = out.slice(start + 2, start + 5);
      expect(new Set(words).size).toBe(3);
      for (const w of words) {
        expect(POOL).toContain(w);
        expect(w).toContain(g);
      }
    }
  });

  it("just repeats a group that no word contains", () => {
    expect(groupDrill(["zq"], createRng(7), { pool: POOL })).toEqual(["zq", "zq"]);
  });

  it("returns nothing without groups or for a count of zero", () => {
    expect(groupDrill([], createRng(1))).toEqual([]);
    expect(groupDrill(["", ""], createRng(1))).toEqual([]);
    expect(groupDrill(groups, createRng(1), { count: 0 })).toEqual([]);
  });
});
