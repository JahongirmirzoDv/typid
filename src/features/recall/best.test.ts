import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db, setValue, updateValue, wipeData } from "@/store/db";
import { bestKey, getAllKeysPref, getBest, getBests, saveBest, setAllKeysPref } from "./best";

const NOON = Date.UTC(2026, 11, 26, 12);

beforeEach(async () => {
  await wipeData();
});

describe("best scores", () => {
  it("has none before the first round", async () => {
    expect(await getBest("qwerty", "find")).toBeUndefined();
    expect(await getBests("qwerty")).toEqual({});
  });

  it("keeps the first score as the best", async () => {
    const saved = await saveBest("qwerty", "find", { correct: 17, total: 20, avgMs: 1400 }, NOON);
    expect(saved.isNew).toBe(true);
    expect(saved.previous).toBeUndefined();
    expect(await getBest("qwerty", "find")).toEqual({ correct: 17, total: 20, avgMs: 1400, at: NOON });
  });

  it("replaces it only with a better score", async () => {
    await saveBest("qwerty", "find", { correct: 17, total: 20, avgMs: 1400 }, NOON);
    const worse = await saveBest("qwerty", "find", { correct: 12, total: 20, avgMs: 900 }, NOON + 1);
    expect(worse.isNew).toBe(false);
    expect(worse.best?.correct).toBe(17);
    const better = await saveBest("qwerty", "find", { correct: 19, total: 20, avgMs: 1600 }, NOON + 2);
    expect(better.isNew).toBe(true);
    expect(better.previous?.correct).toBe(17);
    expect(await getBest("qwerty", "find")).toEqual({ correct: 19, total: 20, avgMs: 1600, at: NOON + 2 });
  });

  it("keeps scores apart by exercise and by keyboard layout", async () => {
    await saveBest("qwerty", "find", { correct: 17, total: 20, avgMs: 1400 }, NOON);
    await saveBest("qwerty", "fill", { correct: 21, total: 26, avgMs: 2100 }, NOON);
    await saveBest("dvorak", "find", { correct: 5, total: 20, avgMs: 4000 }, NOON);
    expect(bestKey("qwerty", "find")).not.toBe(bestKey("dvorak", "find"));
    expect(await getBests("qwerty")).toEqual({
      find: { correct: 17, total: 20, avgMs: 1400, at: NOON },
      fill: { correct: 21, total: 26, avgMs: 2100, at: NOON },
    });
    expect((await getBest("dvorak", "find"))?.correct).toBe(5);
  });

  it("keeps one best for the two QWERTYs", async () => {
    await saveBest("qwerty", "find", { correct: 17, total: 20, avgMs: 1400 }, NOON);
    expect((await getBest("qwerty-uk", "find"))?.correct).toBe(17);
    await saveBest("qwerty-uk", "find", { correct: 19, total: 20, avgMs: 1400 }, NOON);
    expect((await getBest("qwerty", "find"))?.correct).toBe(19);
    expect(bestKey("qwerty-uk", "find")).toBe("recall.best.qwerty.find");
  });

  it("does not trust stored values of the wrong shape", async () => {
    await setValue(bestKey("qwerty", "find"), "junk", NOON);
    await setValue(bestKey("qwerty", "place"), { correct: "many", total: 20 }, NOON);
    await setValue(bestKey("qwerty", "name"), { correct: 3, total: 0, avgMs: null, at: NOON }, NOON);
    expect(await getBests("qwerty")).toEqual({});
  });

  it("does not write over a better round that arrives from another device at the same moment", async () => {
    await saveBest("qwerty", "find", { correct: 12, total: 20, avgMs: 1400 }, NOON);
    const theirs = { correct: 20, total: 20, avgMs: 900, at: NOON + 1 };
    // Both are asked for in one breath: the round that arrives is stored before this one can be.
    const [saved] = await Promise.all([
      saveBest("qwerty", "find", { correct: 15, total: 20, avgMs: 1400 }, NOON + 2),
      updateValue(bestKey("qwerty", "find"), () => theirs, NOON + 1),
    ]);
    expect(await getBest("qwerty", "find")).toEqual(theirs);
    // What it says matches what was stored when it was compared.
    expect(saved).toMatchObject({ isNew: true, previous: { correct: 12 }, best: { correct: 15 } });

    const late = await saveBest("qwerty", "find", { correct: 16, total: 20, avgMs: 1400 }, NOON + 3);
    expect(late).toEqual({ isNew: false, previous: theirs, best: theirs });
  });

  it("writes nothing for a round that is not better", async () => {
    await saveBest("qwerty", "find", { correct: 17, total: 20, avgMs: 1400 }, NOON);
    await saveBest("qwerty", "find", { correct: 12, total: 20, avgMs: 1400 }, NOON + 5);
    expect((await db().kv.get(bestKey("qwerty", "find")))?.updatedAt).toBe(NOON);
  });

  it("does not save a round with no questions", async () => {
    const saved = await saveBest("qwerty", "find", { correct: 0, total: 0, avgMs: null }, NOON);
    expect(saved.isNew).toBe(false);
    expect(await getBest("qwerty", "find")).toBeUndefined();
  });
});

describe("the All keys choice", () => {
  it("is off until the learner turns it on, and is remembered", async () => {
    expect(await getAllKeysPref()).toBe(false);
    await setAllKeysPref(true, NOON);
    expect(await getAllKeysPref()).toBe(true);
    await setAllKeysPref(false, NOON);
    expect(await getAllKeysPref()).toBe(false);
  });
});
