import { describe, expect, it } from "vitest";
import { createRng } from "./rng";

describe("createRng", () => {
  it("produces the same sequence for the same seed", () => {
    const a = createRng("lesson-7");
    const b = createRng("lesson-7");
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });

  it("produces different sequences for different seeds", () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
  });

  it("returns numbers in [0, 1)", () => {
    const r = createRng(42);
    for (let i = 0; i < 1000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it("returns integers below the given bound", () => {
    const r = createRng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(r.int(4));
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  it("picks an element of the list", () => {
    const r = createRng(3);
    expect(["a", "b", "c"]).toContain(r.pick(["a", "b", "c"]));
  });

  it("shuffles into a permutation without changing the input", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const out = createRng(9).shuffle(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...out].sort((x, y) => x - y)).toEqual(input);
    expect(out).not.toEqual(input);
  });

  it("never picks an item whose weight is zero", () => {
    const r = createRng(11);
    for (let i = 0; i < 200; i++) expect(r.weighted(["a", "b", "c"], [0, 1, 0])).toBe("b");
  });

  it("picks heavier items more often", () => {
    const r = createRng(13);
    let heavy = 0;
    for (let i = 0; i < 1000; i++) if (r.weighted(["light", "heavy"], [1, 9]) === "heavy") heavy++;
    expect(heavy).toBeGreaterThan(800);
  });
});
