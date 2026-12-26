import { describe, expect, it } from "vitest";
import { createRng } from "../rng";
import { keyGroups, lessonWords, mixedKeys, reachReturn, repeatDrill, tellApart } from "./drills";
import { isCleanWord } from "./words";

/** True when no item appears three times in a row. */
const noTriples = (xs: readonly string[]) => xs.every((x, i) => i < 2 || x !== xs[i - 1] || x !== xs[i - 2]);
const countOf = (xs: readonly string[], x: string) => xs.filter((y) => y === x).length;

describe("repeatDrill", () => {
  it("gives the same groups for the same seed", () => {
    expect(repeatDrill(["f", "j"], createRng("r"))).toEqual(repeatDrill(["f", "j"], createRng("r")));
  });

  it("returns twelve three-character groups by default", () => {
    const out = repeatDrill(["f", "j"], createRng(1));
    expect(out).toHaveLength(12);
    for (const g of out) expect(g).toMatch(/^[fj]{3}$/);
  });

  it("opens with each key on its own, in the order given", () => {
    expect(repeatDrill(["f", "j"], createRng(2)).slice(0, 2)).toEqual(["fff", "jjj"]);
    expect(repeatDrill(["d", "k", "s"], createRng(2), 3)).toEqual(["ddd", "kkk", "sss"]);
  });

  it("then mixes two keys in every group", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const mixed = repeatDrill(["f", "j"], createRng(seed), 40).slice(2);
      for (const g of mixed) expect(new Set(g).size).toBe(2);
      // No group straight after an identical one.
      for (let i = 1; i < mixed.length; i++) expect(mixed[i]).not.toBe(mixed[i - 1]);
    }
  });

  it("uses every key in the mixed part", () => {
    const keys = ["a", "s", "d", "f"];
    const mixed = repeatDrill(keys, createRng(3), 16).slice(4).join("");
    for (const k of keys) expect(mixed).toContain(k);
  });

  it("can only repeat a single key", () => {
    expect(repeatDrill(["f"], createRng(1), 4)).toEqual(["fff", "fff", "fff", "fff"]);
  });

  it("avoids rude mixes", () => {
    // p and o mix six ways: pop, ppo, poo, opo, oop, opp. One in six would be "poo".
    const mixed = repeatDrill(["p", "o"], createRng(8), 200).slice(2);
    expect(mixed).toHaveLength(198);
    for (const g of mixed) expect(isCleanWord(g)).toBe(true);
  });

  it("honours the number of groups and returns nothing without keys", () => {
    expect(repeatDrill(["f", "j"], createRng(1), 5)).toHaveLength(5);
    expect(repeatDrill(["f", "j"], createRng(1), 1)).toEqual(["fff"]);
    expect(repeatDrill([], createRng(1))).toEqual([]);
  });
});

describe("reachReturn", () => {
  it("goes home, key, home, ten times by default", () => {
    expect(reachReturn("e", "d")).toEqual(Array(10).fill("ded"));
  });

  it("honours the number of times", () => {
    expect(reachReturn("u", "j", 3)).toEqual(["juj", "juj", "juj"]);
    expect(reachReturn("u", "j", 0)).toEqual([]);
  });

  it("just repeats a key that is its own home key", () => {
    expect(reachReturn("f", "f", 2)).toEqual(["fff", "fff"]);
  });
});

describe("tellApart", () => {
  const rivals = ["d", "c", "w", "r"];

  it("gives the same order for the same seed and a different one otherwise", () => {
    expect(tellApart("e", rivals, createRng("t"))).toEqual(tellApart("e", rivals, createRng("t")));
    expect(tellApart("e", rivals, createRng("t"))).not.toEqual(tellApart("e", rivals, createRng("u")));
  });

  it("returns twenty single characters by default", () => {
    const out = tellApart("e", rivals, createRng(1));
    expect(out).toHaveLength(20);
    for (const ch of out) expect(["e", ...rivals]).toContain(ch);
  });

  it("makes the new key 40% and shares the rest between the rivals", () => {
    const out = tellApart("e", rivals, createRng(2));
    // 40% of 20 = 8. The other 12 split evenly over four rivals: 3 each.
    expect(countOf(out, "e")).toBe(8);
    for (const r of rivals) expect(countOf(out, r)).toBe(3);
  });

  it("shares an uneven remainder as evenly as it can", () => {
    const five = ["d", "c", "w", "r", "s"];
    const out = tellApart("e", five, createRng(3));
    // 12 over five rivals: 2 each and 2 left over, so the counts are 3, 3, 2, 2, 2.
    expect(five.map((r) => countOf(out, r)).sort()).toEqual([2, 2, 2, 3, 3]);
  });

  it("keeps the share for other counts", () => {
    // 40% of 200 = 80; 40% of 5 = 2.
    expect(countOf(tellApart("e", rivals, createRng(4), 200), "e")).toBe(80);
    expect(countOf(tellApart("e", rivals, createRng(4), 5), "e")).toBe(2);
    // One prompt is always the new key.
    expect(tellApart("e", rivals, createRng(4), 1)).toEqual(["e"]);
  });

  it("never shows the same character three times running", () => {
    for (let seed = 0; seed < 300; seed++) {
      expect(noTriples(tellApart("e", rivals, createRng(seed)))).toBe(true);
      // The hardest case: one rival, so 12 of one character and 8 of the other.
      const two = tellApart("e", ["d"], createRng(seed));
      expect(countOf(two, "d")).toBe(12);
      expect(noTriples(two)).toBe(true);
    }
  });

  it("really shuffles: the order differs from seed to seed", () => {
    const orders = new Set<string>();
    for (let seed = 0; seed < 50; seed++) orders.add(tellApart("e", rivals, createRng(seed)).join(""));
    expect(orders.size).toBeGreaterThan(45);
  });

  it("ignores a rival that is the key itself or listed twice", () => {
    const out = tellApart("e", ["e", "d", "d"], createRng(5));
    expect(countOf(out, "e")).toBe(8);
    expect(countOf(out, "d")).toBe(12);
  });

  it("can only repeat the key when it has no rivals", () => {
    expect(tellApart("e", [], createRng(1), 4)).toEqual(["e", "e", "e", "e"]);
  });
});

describe("mixedKeys", () => {
  const known = ["f", "j", "d", "k", "s", "l"];

  it("gives the same prompts for the same seed", () => {
    expect(mixedKeys(["e", "i"], known, createRng("m"))).toEqual(mixedKeys(["e", "i"], known, createRng("m")));
  });

  it("returns thirty single keys, 40% of them new, by default", () => {
    const out = mixedKeys(["e", "i"], known, createRng(1));
    expect(out).toHaveLength(30);
    // 40% of 30 = 12, split over two new keys: 6 each.
    expect(countOf(out, "e")).toBe(6);
    expect(countOf(out, "i")).toBe(6);
    // The other 18 go round the six known keys: 3 each.
    for (const k of known) expect(countOf(out, k)).toBe(3);
  });

  it("honours the count and the share", () => {
    const out = mixedKeys(["e"], known, createRng(2), 50, 0.5);
    expect(out).toHaveLength(50);
    // Half of 50 = 25 new; 25 over six known keys is 4 each and one over.
    expect(countOf(out, "e")).toBe(25);
    expect(known.map((k) => countOf(out, k)).sort()).toEqual([4, 4, 4, 4, 4, 5]);
  });

  it("covers as many known keys as fit when there are more keys than prompts", () => {
    const many = [..."abcdfghjklmnopqrstuvwxyz"];
    const out = mixedKeys(["e"], many, createRng(3));
    // 30 prompts, 12 new, 18 known: eighteen different known keys, once each.
    const used = out.filter((k) => k !== "e");
    expect(used).toHaveLength(18);
    expect(new Set(used).size).toBe(18);
  });

  it("never shows the same key three times running", () => {
    for (let seed = 0; seed < 200; seed++) {
      expect(noTriples(mixedKeys(["e"], known, createRng(seed)))).toBe(true);
      expect(noTriples(mixedKeys(["e"], ["d"], createRng(seed), 30, 0.6))).toBe(true);
    }
  });

  it("does not count a new key as a known one", () => {
    const out = mixedKeys(["e"], ["e", "d"], createRng(4));
    expect(countOf(out, "e")).toBe(12);
    expect(countOf(out, "d")).toBe(18);
  });

  it("uses whichever list is there when the other is empty", () => {
    expect(mixedKeys(["e"], [], createRng(1), 3)).toEqual(["e", "e", "e"]);
    expect(new Set(mixedKeys([], ["f", "j"], createRng(1), 10))).toEqual(new Set(["f", "j"]));
    expect(mixedKeys([], [], createRng(1))).toEqual([]);
  });
});

describe("keyGroups", () => {
  const keys = ["f", "j", "d", "k"];

  it("gives the same groups for the same seed", () => {
    expect(keyGroups(keys, createRng("k"), 20)).toEqual(keyGroups(keys, createRng("k"), 20));
  });

  it("returns the requested number of four-character groups from the keys", () => {
    const out = keyGroups(keys, createRng(1), 100);
    expect(out).toHaveLength(100);
    for (const g of out) expect(g).toMatch(/^[fjdk]{4}$/);
  });

  it("honours the group size", () => {
    for (const g of keyGroups(keys, createRng(2), 50, 6)) expect(g).toHaveLength(6);
    for (const g of keyGroups(keys, createRng(2), 50, 2)) expect(g).toHaveLength(2);
  });

  it("puts at least two different characters in every group", () => {
    // With two keys and size 2, a quarter of plain random groups would be "ff" or "jj".
    for (const g of keyGroups(["f", "j"], createRng(3), 300, 2)) expect(new Set(g).size).toBe(2);
    for (const g of keyGroups(keys, createRng(3), 300)) expect(new Set(g).size).toBeGreaterThanOrEqual(2);
  });

  it("never repeats a character three times running inside a group", () => {
    for (const g of keyGroups(["f", "j"], createRng(4), 300, 6)) expect(g).not.toMatch(/(.)\1\1/);
  });

  it("uses every key", () => {
    const all = keyGroups(keys, createRng(5), 40).join("");
    for (const k of keys) expect(all).toContain(k);
  });

  it("repeats the only key when there is just one, or the size is one", () => {
    expect(keyGroups(["f"], createRng(1), 2, 3)).toEqual(["fff", "fff"]);
    for (const g of keyGroups(keys, createRng(1), 20, 1)) expect(g).toMatch(/^[fjdk]$/);
  });

  it("avoids rude letter combinations", () => {
    // s, e and x in groups of three: one random group in 27 would be "sex".
    const out = keyGroups(["s", "e", "x"], createRng(6), 500, 3);
    expect(out).toHaveLength(500);
    for (const g of out) expect(isCleanWord(g)).toBe(true);
  });

  it("returns nothing without keys or for a count of zero", () => {
    expect(keyGroups([], createRng(1), 5)).toEqual([]);
    expect(keyGroups(keys, createRng(1), 0)).toEqual([]);
  });
});

describe("lessonWords", () => {
  const HOME = "asdfjkl";
  /** Twelve words of each kind; no word in the "e" row has an i, and the other way round. */
  const HOME_ONLY = ["sad", "lad", "ask", "dad", "fall", "flask", "salad", "all", "add", "alas", "lass", "fad"];
  const WITH_E = ["sale", "lake", "desk", "safe", "fake", "jade", "seal", "lead", "deal", "feel", "keel", "sell"];
  const WITH_I = ["kid", "lid", "slid", "said", "dial", "skill", "fail", "jail", "sail", "silk", "disk", "laid"];
  const OTHER = ["the", "with", "world", "jump", "quick", "a"];
  const POOL = [...HOME_ONLY, ...WITH_E, ...WITH_I, ...OTHER];
  const allowedEI = new Set(HOME + "ei");

  it("gives the same words for the same seed", () => {
    const a = lessonWords(POOL, allowedEI, ["e", "i"], createRng("l"), 20);
    expect(a).toEqual(lessonWords(POOL, allowedEI, ["e", "i"], createRng("l"), 20));
    expect(a).not.toEqual(lessonWords(POOL, allowedEI, ["e", "i"], createRng("m"), 20));
  });

  it("uses real words that contain a new key when there are enough", () => {
    const out = lessonWords(POOL, allowedEI, ["e", "i"], createRng(1), 20);
    expect(out).toHaveLength(20);
    for (const w of out) expect([...WITH_E, ...WITH_I]).toContain(w);
  });

  it("gives each new key an equal share of the words", () => {
    const out = lessonWords(POOL, allowedEI, ["e", "i"], createRng(2), 20);
    // 20 words over two new keys: 10 each. No test word has both letters.
    expect(out.filter((w) => w.includes("e"))).toHaveLength(10);
    expect(out.filter((w) => w.includes("i"))).toHaveLength(10);
    // An odd count leaves one key a single word ahead.
    const odd = lessonWords(POOL, allowedEI, ["e", "i"], createRng(2), 21);
    const e = odd.filter((w) => w.includes("e")).length;
    expect([10, 11]).toContain(e);
  });

  it("does not repeat a word within three words", () => {
    const out = lessonWords(POOL, allowedEI, ["e", "i"], createRng(3), 200);
    for (let i = 0; i < out.length; i++) {
      for (let back = 1; back <= 3 && back <= i; back++) expect(out[i]).not.toBe(out[i - back]);
    }
  });

  it("makes up words when no real word fits the keys", () => {
    // f, j, d and k spell no word in the pool.
    const out = lessonWords(POOL, new Set("fjdk"), ["d", "k"], createRng(4), 12);
    expect(out).toHaveLength(12);
    for (const w of out) {
      expect(w).toMatch(/^[fjdk]{2,}$/);
      expect(w.includes("d") || w.includes("k")).toBe(true);
    }
    // Six words were made for each new key.
    expect(out.filter((w) => w.includes("d")).length).toBeGreaterThanOrEqual(6);
    expect(out.filter((w) => w.includes("k")).length).toBeGreaterThanOrEqual(6);
  });

  it("tops up with made-up words when only a few real ones fit", () => {
    const pool = ["sad", "lad", "sale", "desk", "the"];
    const allowed = new Set(HOME + "e");
    const out = lessonWords(pool, allowed, ["e"], createRng(5), 30);
    expect(out).toHaveLength(30);
    for (const w of out) {
      expect(w).toContain("e");
      for (const ch of w) expect(allowed.has(ch)).toBe(true);
    }
    // Both real words are used, alongside made-up ones.
    expect(out).toContain("sale");
    expect(out).toContain("desk");
    expect(out.some((w) => !pool.includes(w))).toBe(true);
  });

  it("attaches a new punctuation key to real words", () => {
    const out = lessonWords(POOL, new Set(HOME + ";"), ["a", ";"], createRng(6), 20);
    const withMark = out.filter((w) => w.includes(";"));
    const plain = out.filter((w) => !w.includes(";"));
    // Ten words for each new key. Every home-row test word has an "a".
    expect(withMark).toHaveLength(10);
    for (const w of withMark) {
      expect(w.endsWith(";")).toBe(true);
      expect(HOME_ONLY).toContain(w.slice(0, -1));
    }
    for (const w of plain) expect(HOME_ONLY).toContain(w);
  });

  it("capitalises real words for a new capital letter", () => {
    const out = lessonWords(POOL, new Set(HOME + "ei"), ["D"], createRng(7), 24);
    expect(out).toHaveLength(24);
    for (const w of out) expect(w).toMatch(/^D[asdfjklei]+$/);
    // Words in the pool that start with d: dad, desk, deal, dial, disk.
    const real = ["Dad", "Desk", "Deal", "Dial", "Disk"];
    expect(out.filter((w) => real.includes(w)).length).toBeGreaterThan(12);
  });

  it("works when the new keys are missing from the allowed set", () => {
    const out = lessonWords(POOL, new Set(HOME), ["e"], createRng(8), 10);
    for (const w of out) expect(WITH_E).toContain(w);
  });

  it("uses any fitting word when there is no new key", () => {
    const out = lessonWords(POOL, new Set(HOME), [], createRng(9), 15);
    expect(out).toHaveLength(15);
    for (const w of out) expect(HOME_ONLY).toContain(w);
  });

  it("leaves out one-letter words", () => {
    expect(lessonWords(POOL, new Set(HOME), ["a"], createRng(10), 100)).not.toContain("a");
  });

  it("returns nothing for a count of zero or when there is nothing to build from", () => {
    expect(lessonWords(POOL, allowedEI, ["e"], createRng(1), 0)).toEqual([]);
    expect(lessonWords(POOL, new Set<string>(), [], createRng(1), 5)).toEqual([]);
  });
});
