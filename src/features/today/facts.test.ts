// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UNIT_LIST } from "@/content/curriculum/meta";
import * as store from "@/store/db";
import { localDay, updateKnowledge, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, type Progress, type UnitProgress } from "@/store/progress";
import { courseInput, daysAway, learnedBefore, lettersUnderWay, readFacts, unitsAhead } from "./facts";

const DAY_MS = 86_400_000;
const NOW = new Date(2026, 11, 29, 18).getTime();
const TODAY = "2026-12-29";
const learned = (at: number | null = 5): UnitProgress => ({ stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: at });
const tried: UnitProgress = { ...learned(null), checkPassed: false };
const units = (ids: readonly string[], at?: number): Progress["units"] => Object.fromEntries(ids.map((id) => [id, learned(at)]));
const upTo = (id: string) => UNIT_LIST.slice(0, UNIT_LIST.findIndex((u) => u.id === id) + 1).map((u) => u.id);
const day = (d: string, activeMs = 60_000) => ({ day: d, activeMs });

describe("daysAway", () => {
  it("counts from the last day with any practice before today", () => {
    expect(daysAway([day("2026-12-10"), day("2026-12-19")], null, TODAY)).toBe(10);
    expect(daysAway([day("2026-12-28")], null, TODAY)).toBe(1);
  });

  it("does not take today's own practice, or a day in the future, for the last time", () => {
    expect(daysAway([day("2026-12-19"), day(TODAY), day("2027-01-05")], TODAY, TODAY)).toBe(10);
  });

  it("goes by the streak too, and leaves out days without any time", () => {
    expect(daysAway([day("2026-12-10"), day("2026-12-27", 0)], "2026-12-20", TODAY)).toBe(9);
  });

  it("is null for someone who has never practised before today", () => {
    expect(daysAway([], null, TODAY)).toBeNull();
    expect(daysAway([day(TODAY)], TODAY, TODAY)).toBeNull();
  });
});

describe("unitsAhead", () => {
  const ids = (u: Progress["units"], profile: Progress["profile"] = "new") => unitsAhead(u, profile).map((x) => x.id);

  it("lists the next units in the order the course offers them", () => {
    expect(ids({}).slice(0, 3)).toEqual(["keyboard-tour", "keyboard-home-position", "keyboard-fingers"]);
    expect(ids(units(["keyboard-tour", "keyboard-fingers"])).slice(0, 2)).toEqual(["keyboard-home-position", "keyboard-space-enter-backspace"]);
    // Someone who says they already know a little starts a step further in.
    expect(ids({}, "relearner")[0]).toBe("keyboard-home-position");
  });

  it("ends with the course", () => {
    expect(ids(units(UNIT_LIST.map((u) => u.id)))).toEqual([]);
    expect(ids(units(UNIT_LIST.slice(0, -1).map((u) => u.id)))).toEqual([UNIT_LIST.at(-1)!.id]);
  });
});

describe("lettersUnderWay", () => {
  it("is true from the first letter unit opened until all of them are learned", () => {
    expect(lettersUnderWay({})).toBe(false);
    expect(lettersUnderWay(units(["keyboard-tour"]))).toBe(false);
    expect(lettersUnderWay({ "home-fj": tried })).toBe(true);
    expect(lettersUnderWay(units(["home-fj"]))).toBe(true);
    expect(lettersUnderWay(units(upTo("bottom-z-slash")))).toBe(false);
  });

  it("is false for someone who began after the letters", () => {
    expect(lettersUnderWay(units(["fluency-top-100"]))).toBe(false);
  });
});

describe("learnedBefore", () => {
  it("leaves out what was learned today, so that a unit finished today does not add reviews to today", () => {
    const all = { ...units(["home-fj"], NOW - DAY_MS), ...units(["home-dk"], NOW), "home-sl": tried, "home-gh": learned(null) };
    expect(Object.keys(learnedBefore(all, TODAY))).toEqual(["home-fj", "home-sl", "home-gh"]);
  });
});

describe("courseInput", () => {
  const input = (u: Progress["units"]) => courseInput({ ...DEFAULT_PROGRESS, profile: "new", units: u }, TODAY);

  it("offers the next unit, and those after it", () => {
    const { nextUnit, upcoming, started, learningLetters } = input({});
    expect(nextUnit?.id).toBe("keyboard-tour");
    expect(upcoming?.[0].id).toBe("keyboard-home-position");
    expect([started, learningLetters]).toEqual([false, false]);
  });

  it("offers no more new keys on a day that has had some", () => {
    const intro = units(upTo("keyboard-posture"));
    expect(input({ ...intro, ...units(["home-fj"], NOW - DAY_MS) }).nextUnit?.id).toBe("home-dk");
    const { nextUnit, upcoming } = input({ ...intro, ...units(["home-fj"], NOW) });
    expect([nextUnit?.id, upcoming]).toEqual(["home-fj", []]);
    // A unit without new keys does not use the day up.
    expect(input(units(["keyboard-tour"], NOW)).nextUnit?.id).toBe("keyboard-home-position");
  });
});

describe("readFacts", () => {
  const progress = (over: Partial<Progress> = {}): Progress => ({ ...DEFAULT_PROGRESS, profile: "new", ...over });
  beforeEach(async () => {
    vi.restoreAllMocks();
    await wipeData();
  });
  const run = (at: number, wpm: number, accuracy: number) =>
    store.db().results.put({ id: `r${at}`, at, day: localDay(at), kind: "test", mode: "time-60", wpm, raw: wpm, accuracy, consistency: 70, durationMs: 60_000, chars: [300, 0, 0, 0], updatedAt: at });

  it("reads the break, the keys that are due, and the figures of someone who types already", async () => {
    await store.db().days.put({ day: "2026-12-19", activeMs: 5000, runs: 1, chars: 9, xp: 3 });
    for (const key of ["f", "j", "e"]) await updateKnowledge("qwerty", key, NOW - 3 * DAY_MS, (k) => k);
    await run(NOW - 1000, 60, 96);
    await run(NOW - 2000, 70, 98);
    await store.db().pairStats.put({ layout: "qwerty", pair: "ed", n: 9, emaMs: 300, emaErr: 0, lastSeen: NOW, updatedAt: NOW });
    const facts = await readFacts(progress({ profile: "experienced", units: units(["home-fj"]) }), "qwerty", NOW);
    // The middle of two is halfway: 65 WPM and 97%. "e" is not taught yet, so it is not reviewed.
    expect(facts).toEqual({ daysAway: 10, due: ["f", "j"], numbers: { wpm: 65, accuracy: 97, slowPairs: ["ed"] } });
  });

  it("takes the speed of the placement test when nothing has been typed since", async () => {
    const facts = await readFacts(progress({ profile: "experienced", placementWpm: 71 }), "qwerty", NOW);
    expect(facts.numbers).toEqual({ wpm: 71, accuracy: null, slowPairs: [] });
  });

  it("looks up no figures for a learner who does not get drills", async () => {
    const results = vi.spyOn(store, "recentResults");
    expect((await readFacts(progress(), "qwerty", NOW)).numbers).toEqual({ wpm: null, accuracy: null, slowPairs: [] });
    expect(results).not.toHaveBeenCalled();
  });

  it("gives a usual day when the storage cannot be read", async () => {
    vi.spyOn(store, "getDays").mockRejectedValue(new Error("no"));
    vi.spyOn(store, "getKnowledge").mockRejectedValue(new Error("no"));
    vi.spyOn(store, "recentResults").mockRejectedValue(new Error("no"));
    vi.spyOn(store, "getPairStats").mockRejectedValue(new Error("no"));
    const facts = await readFacts(progress({ profile: "experienced" }), "qwerty", NOW);
    expect(facts).toEqual({ daysAway: null, due: [], numbers: { wpm: null, accuracy: null, slowPairs: [] } });
  });
});
