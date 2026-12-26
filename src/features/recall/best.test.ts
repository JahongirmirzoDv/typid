import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { setValue, wipeData } from "@/store/db";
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

  it("does not trust stored values of the wrong shape", async () => {
    await setValue(bestKey("qwerty", "find"), "junk", NOON);
    await setValue(bestKey("qwerty", "place"), { correct: "many", total: 20 }, NOON);
    await setValue(bestKey("qwerty", "name"), { correct: 3, total: 0, avgMs: null, at: NOON }, NOON);
    expect(await getBests("qwerty")).toEqual({});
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
