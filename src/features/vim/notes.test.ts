import { describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { VIM_UNITS } from "@/content/vim/units";
import { betterVimBest, isVimUnitId, readVimBest, readVimDaily, readVimHabit } from "./notes";

const NOON = Date.UTC(2026, 11, 28, 12);

describe("isVimUnitId", () => {
  it("knows the units of the two courses apart", () => {
    expect(VIM_UNITS.every((u) => isVimUnitId(u.id))).toBe(true);
    expect(UNIT_LIST.some((u) => isVimUnitId(u.id))).toBe(false);
  });
});

describe("reading a note back", () => {
  it("takes a habit note as it was written, and nothing that is damaged", () => {
    const note = { id: "steps-down", n: 4, fixed: 1, last: NOON };
    expect(readVimHabit({ ...note, more: 1 })).toEqual(note);
    for (const bad of [null, 3, [], { ...note, id: "" }, { ...note, n: -1 }, { ...note, fixed: 0.5 }, { ...note, last: "x" }]) expect(readVimHabit(bad)).toBeNull();
  });

  it("takes a best score as it was written, and nothing that is damaged", () => {
    const best = { keys: 9, ms: 4200, at: NOON };
    expect(readVimBest({ ...best, more: 1 })).toEqual(best);
    expect(readVimBest({ ...best, helped: true })).toEqual({ ...best, helped: true });
    expect(readVimBest({ ...best, helped: "yes" })).toEqual(best);
    for (const bad of [undefined, "9", { ...best, keys: 0 }, { ...best, keys: 2.5 }, { ...best, ms: -1 }, { ...best, at: null }]) expect(readVimBest(bad)).toBeNull();
  });

  it("keeps the good days of a daily log", () => {
    const day = { at: NOON, keys: 7, helped: false };
    expect(readVimDaily({ "2026-12-28": day, "2026-12-27": { ...day, helped: "yes" }, yesterday: day, "2026-12-26": null })).toEqual({ "2026-12-28": day });
    expect(readVimDaily({ "2026-12-28": { ...day, helped: true } })).toEqual({ "2026-12-28": { ...day, helped: true } });
    for (const bad of [null, "x", [], 4]) expect(readVimDaily(bad)).toEqual({});
  });
});

describe("betterVimBest", () => {
  const best = (keys: number, ms: number, at = NOON) => ({ keys, ms, at });

  it("is the one with fewer keys, then the faster one, then the one that came first", () => {
    expect(betterVimBest(best(8, 9000), best(9, 1000))).toEqual(best(8, 9000));
    expect(betterVimBest(best(9, 1000), best(8, 9000))).toEqual(best(8, 9000));
    expect(betterVimBest(best(8, 9000), best(8, 7000))).toEqual(best(8, 7000));
    expect(betterVimBest(best(8, 7000, NOON + 5), best(8, 7000, NOON))).toEqual(best(8, 7000, NOON));
  });

  it("is the one without help, however many keys it took", () => {
    const helped = { ...best(5, 1000), helped: true as const };
    expect(betterVimBest(helped, best(90, 9000))).toEqual(best(90, 9000));
    expect(betterVimBest(best(90, 9000), helped)).toEqual(best(90, 9000));
    expect(betterVimBest(helped, { ...best(4, 1000), helped: true })).toEqual({ ...best(4, 1000), helped: true });
  });
});
