import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VimLight } from "@/content/vim/types";
import { DAY_MS } from "./review";
import { CHOOSE_DAYS, DO_DAYS, KNOW_DAYS, isLearned, newVimKnowledge, readVimKnowledge, recordVim, type VimKnowledge } from "./vimSkill";

// The learner's calendar is the one of the device. These tests bring their own.
beforeEach(() => void vi.stubEnv("TZ", "UTC"));
afterEach(() => void vi.unstubAllEnvs());

const T0 = Date.UTC(2026, 11, 1, 12);
/** Noon, `n` days after 1 December 2026. */
const at = (n: number) => T0 + n * DAY_MS;
/** The day of `at(n)`, for n up to 30. */
const day = (n: number) => `2026-12-${String(1 + n).padStart(2, "0")}`;
/** The last millisecond of that day: noon and 12 hours, less one. */
const endOf = (n: number) => at(n) + DAY_MS / 2 - 1;
const ALL: readonly VimLight[] = ["know", "do", "choose"];

const record = (k: VimKnowledge, light: VimLight, right: boolean, n: number, lights = ALL) => recordVim(k, light, right, { day: day(n), now: at(n), until: endOf(n), lights });
/** Right on each of these days. */
const rightOn = (k: VimKnowledge, light: VimLight, days: readonly number[], lights = ALL) => days.reduce((x, n) => record(x, light, true, n, lights), k);

describe("newVimKnowledge", () => {
  it("has no lights, no counts, and its first review tomorrow", () => {
    const dark = { streak: 0, lastDay: null, lit: false };
    expect(newVimKnowledge("word-forward", T0)).toEqual({
      id: "word-forward",
      introduced: T0,
      know: dark,
      do: dark,
      choose: dark,
      used: 0,
      missed: 0,
      // One day is 86 400 000 ms.
      review: { box: 0, due: T0 + 86_400_000, last: null },
    });
  });
});

describe("the lights", () => {
  it("need 2 days to know, 3 to do and 2 to choose", () => {
    expect([KNOW_DAYS, DO_DAYS, CHOOSE_DAYS]).toEqual([2, 3, 2]);
    const k = newVimKnowledge("find", T0);
    expect(rightOn(k, "know", [0]).know.lit).toBe(false);
    expect(rightOn(k, "know", [0, 1]).know.lit).toBe(true);
    expect(rightOn(k, "do", [0, 1]).do.lit).toBe(false);
    expect(rightOn(k, "do", [0, 1, 5]).do.lit).toBe(true);
    expect(rightOn(k, "choose", [0]).choose.lit).toBe(false);
    expect(rightOn(k, "choose", [0, 9]).choose.lit).toBe(true);
  });

  it("count a day once, however often it was right", () => {
    const k = rightOn(newVimKnowledge("find", T0), "do", [0, 0, 0, 0]);
    expect(k.do).toEqual({ streak: 1, lastDay: "2026-12-01", lit: false });
    // Every use is counted all the same.
    expect(k.used).toBe(4);
  });

  it("go off with a miss, and only the one that was missed", () => {
    let k = rightOn(newVimKnowledge("find", T0), "do", [0, 1, 2]);
    k = rightOn(k, "know", [0, 1]);
    const after = record(k, "do", false, 3);
    expect(after.do).toEqual({ streak: 0, lastDay: "2026-12-03", lit: false });
    expect(after.know).toBe(k.know);
    expect(after.missed).toBe(1);
    expect(after.used).toBe(k.used);
  });

  it("are not earned where a command cannot earn them", () => {
    const k = newVimKnowledge("window-close", T0);
    expect(record(k, "do", true, 1, ["know"])).toBe(k);
    expect(record(k, "choose", false, 1, ["know"])).toBe(k);
  });

  it("leave the note they were given as it was", () => {
    const k = Object.freeze(newVimKnowledge("find", T0));
    expect(record(k, "do", true, 0)).not.toBe(k);
    expect(k.used).toBe(0);
  });
});

describe("the review day", () => {
  it("goes on with a right Do once it is due", () => {
    const k = newVimKnowledge("find", T0);
    // Due on day 1. Right then: the first interval is 1 day, so due again on day 2, one box up.
    expect(record(k, "do", true, 1).review).toEqual({ box: 1, due: at(2), last: at(1) });
    // Right again on day 2: 2 days more.
    expect(rightOn(k, "do", [1, 2]).review).toEqual({ box: 2, due: at(4), last: at(2) });
  });

  it("goes on at any hour of the day it is due", () => {
    // Met at 20:00 on day 0 and used at 18:00 on day 1, two hours early: that was today's review.
    const evening = T0 + 8 * 3_600_000;
    const early = evening + DAY_MS - 2 * 3_600_000;
    const k = recordVim(newVimKnowledge("find", evening), "do", true, { day: day(1), now: early, until: endOf(1), lights: ALL });
    expect(k.review).toEqual({ box: 1, due: early + DAY_MS, last: early });
  });

  it("does not move on the day the command was met, also when that day has 25 hours", () => {
    // Berlin, 25 October 2026: the clock goes back in the night. Met at 0:30, used at noon.
    vi.stubEnv("TZ", "Europe/Berlin");
    const met = newVimKnowledge("find", new Date(2026, 9, 25, 0, 30).getTime());
    const noon = new Date(2026, 9, 25, 12).getTime();
    const k = recordVim(met, "do", true, { day: "2026-10-25", now: noon, until: new Date(2026, 9, 25, 23, 59, 59, 999).getTime(), lights: ALL });
    expect(k.review).toEqual(met.review);
  });

  it("does not move before it is due, so that ten uses in a lesson are not ten reviews", () => {
    const k = newVimKnowledge("find", T0);
    expect(rightOn(k, "do", [0, 0, 0]).review).toEqual(k.review);
  });

  it("does not move for Know or Choose where Do can be earned", () => {
    const k = newVimKnowledge("find", T0);
    expect(record(k, "know", true, 3).review).toEqual(k.review);
    expect(record(k, "choose", true, 3).review).toEqual(k.review);
    // Without Choose there is still Do.
    expect(record(k, "know", true, 3, ["know", "do"]).review).toEqual(k.review);
  });

  it("moves for Know where that is the only light, and a right answer is its use", () => {
    const k = record(newVimKnowledge("window-close", T0), "know", true, 1, ["know"]);
    expect(k.review).toEqual({ box: 1, due: at(2), last: at(1) });
    expect(k.used).toBe(1);
  });

  it("comes back at once with any miss, from the first box", () => {
    const k = rightOn(newVimKnowledge("find", T0), "do", [1, 2, 4]);
    // Boxes 0, 1, 2 done: next after 1 + 2 + 4 days.
    expect(k.review).toEqual({ box: 3, due: at(8), last: at(4) });
    for (const light of ALL) expect(record(k, light, false, 5).review).toEqual({ box: 0, due: at(5), last: at(5) });
  });
});

describe("isLearned", () => {
  it("asks for every light the command can earn", () => {
    let k = rightOn(newVimKnowledge("find", T0), "know", [0, 1]);
    expect(isLearned(k, ["know"])).toBe(true);
    expect(isLearned(k, ALL)).toBe(false);
    k = rightOn(k, "do", [0, 1, 2]);
    expect(isLearned(k, ["know", "do"])).toBe(true);
    expect(isLearned(k, ALL)).toBe(false);
    expect(isLearned(rightOn(k, "choose", [3, 4]), ALL)).toBe(true);
  });

  it("is never true for a command without lights", () => {
    expect(isLearned(newVimKnowledge("find", T0), [])).toBe(false);
  });
});

describe("readVimKnowledge", () => {
  const good = rightOn(newVimKnowledge("find", T0), "do", [0, 1, 2]);

  it("reads what was written, also through JSON", () => {
    expect(readVimKnowledge(good)).toEqual(good);
    expect(readVimKnowledge(JSON.parse(JSON.stringify(good)))).toEqual(good);
  });

  it("leaves out what it does not know", () => {
    expect(readVimKnowledge({ ...good, extra: 1 })).toEqual(good);
  });

  it("refuses anything that is not a whole note", () => {
    const light = good.do;
    const bad: unknown[] = [
      null,
      undefined,
      7,
      "find",
      [],
      {},
      { ...good, id: "" },
      { ...good, id: 4 },
      { ...good, introduced: "now" },
      { ...good, introduced: Number.NaN },
      { ...good, know: undefined },
      { ...good, do: { ...light, streak: -1 } },
      { ...good, do: { ...light, streak: 1.5 } },
      { ...good, do: { ...light, lastDay: "yesterday" } },
      { ...good, do: { ...light, lastDay: 5 } },
      { ...good, choose: { ...light, lit: "yes" } },
      { ...good, used: -1 },
      { ...good, missed: Number.POSITIVE_INFINITY },
      { ...good, review: null },
      { ...good, review: { ...good.review, box: 6 } },
      { ...good, review: { ...good.review, box: -1 } },
      { ...good, review: { ...good.review, due: null } },
      { ...good, review: { ...good.review, last: "never" } },
    ];
    for (const value of bad) expect(readVimKnowledge(value), JSON.stringify(value)).toBeNull();
  });
});
