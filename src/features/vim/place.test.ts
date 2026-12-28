// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  PLACES_KEPT,
  PLACE_KEY,
  forgetJobPlace,
  forgetPlace,
  forgetRoundPlace,
  forgetVimPlaces,
  keepJobPlace,
  keepPlace,
  keepRoundPlace,
  readJobPlace,
  readPlace,
  readRoundPlaces,
  type JobPlace,
  type VimPlace,
} from "./place";

const NOON = Date.UTC(2026, 11, 28, 12);
const STEPS = ["vim-words.1", "vim-words.2", "vim-words.3"];
const done = { kind: "task" as const, finished: true, right: true, ms: 900 };
const place = (over: Partial<VimPlace> = {}): VimPlace => ({ step: "vim-words.2", done: { "vim-words.1": [done], "vim-words.2": [done, { ...done, right: false }] }, at: NOON, ...over });

const job = (over: Partial<JobPlace> = {}): JobPlace => ({ text: "tea 5 ▮euro\nmilk", done: [{ notes: [2, 0], keys: 9, par: 4, rating: "long" }], keys: 3, helped: [0], ms: 8000, at: NOON, ...over });

beforeEach(() => localStorage.clear());

describe("the place in a half-done unit", () => {
  it("is kept in this browser under one name, for each unit by itself", () => {
    keepPlace("vim-words", place());
    keepPlace("vim-hjkl", place({ step: "vim-hjkl.1", done: {} }));
    expect(readPlace("vim-words", STEPS)).toEqual(place());
    expect(readPlace("vim-hjkl", ["vim-hjkl.1"])).toEqual(place({ step: "vim-hjkl.1", done: {} }));
    expect(PLACE_KEY).toBe("typid-vim-place");
    expect(Object.keys(localStorage)).toEqual([PLACE_KEY]);
  });

  it("is gone once the unit is finished, and the others stay", () => {
    keepPlace("vim-words", place());
    keepPlace("vim-hjkl", place());
    forgetPlace("vim-words");
    expect(readPlace("vim-words", STEPS)).toBeNull();
    expect(readPlace("vim-hjkl", STEPS)).not.toBeNull();
    forgetPlace("vim-hjkl");
    expect(localStorage.length).toBe(0);
  });

  it("keeps the few units that were opened last", () => {
    for (let i = 0; i <= PLACES_KEPT; i++) keepPlace(`vim-${i}`, place({ at: NOON + i }));
    expect(readPlace("vim-0", STEPS)).toBeNull();
    expect(readPlace("vim-1", STEPS)).not.toBeNull();
    expect(readPlace(`vim-${PLACES_KEPT}`, STEPS)).not.toBeNull();
  });

  it("starts afresh when the unit no longer has the step, and drops results of steps that are gone", () => {
    keepPlace("vim-words", place());
    expect(readPlace("vim-words", ["vim-words.1"])).toBeNull();
    expect(readPlace("vim-words", ["vim-words.2"])?.done).toEqual({ "vim-words.2": place().done["vim-words.2"] });
  });

  it("does not believe anything that is damaged", () => {
    const damaged: unknown[] = ["{", 7, "null", [], { v: 2, units: { "vim-words": place() } }, { v: 1 }, { v: 1, units: [] }, { v: 1, units: { "vim-words": 3 } }];
    for (const value of damaged) {
      localStorage.setItem(PLACE_KEY, typeof value === "string" ? value : JSON.stringify(value));
      expect(readPlace("vim-words", STEPS), JSON.stringify(value)).toBeNull();
      // And it can be written over.
      keepPlace("vim-words", place());
      expect(readPlace("vim-words", STEPS)).toEqual(place());
    }
    localStorage.setItem(PLACE_KEY, JSON.stringify({ v: 1, units: { "vim-words": { ...place(), done: { "vim-words.1": [done, { kind: "game" }], "vim-words.2": "x" } } } }));
    expect(readPlace("vim-words", STEPS)?.done).toEqual({ "vim-words.1": [done] });
  });

  it("forgets every place after everything was erased or a backup was restored", () => {
    keepPlace("vim-words", place());
    keepJobPlace("job-soup", job());
    keepRoundPlace({ id: "a", mode: "dot", done: [done], at: NOON });
    localStorage.setItem("typid.settings", "{}");
    forgetVimPlaces();
    expect(Object.keys(localStorage)).toEqual(["typid.settings"]);
  });
});

describe("a job with some of its notes done", () => {
  it("is kept until it is forgotten, beside the places in units", () => {
    keepPlace("vim-words", place());
    keepJobPlace("job-soup", job());
    expect(readJobPlace("job-soup", 3)).toEqual(job());
    expect(readPlace("vim-words", STEPS)).toEqual(place());
    forgetJobPlace("job-soup");
    expect(readJobPlace("job-soup", 3)).toBeNull();
    expect(readPlace("vim-words", STEPS)).toEqual(place());
  });

  it("begins at the start when it is damaged, or when the job has fewer notes now", () => {
    keepJobPlace("job-soup", job());
    expect(readJobPlace("job-soup", 2)).toBeNull();
    for (const bad of [{ text: 4 }, { done: null }, { done: [{ notes: [], keys: 1, par: 1, rating: "par" }] }, { done: [{ notes: [1], keys: 1, par: 1, rating: "good" }] }, { keys: -1 }, { helped: ["0"] }, { ms: null }]) {
      keepJobPlace("job-soup", { ...job(), ...bad } as JobPlace);
      expect(readJobPlace("job-soup", 3), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("the rounds that go on", () => {
  it("are there until each is forgotten", () => {
    const round = { id: "a", mode: "dot", done: [done, done, done], at: NOON };
    keepRoundPlace({ ...round, done: [done] });
    keepRoundPlace(round);
    keepRoundPlace({ ...round, id: "b", mode: "hop", at: NOON + 1 });
    expect(readRoundPlaces()).toEqual([{ ...round, id: "b", mode: "hop", at: NOON + 1 }, round]);
    forgetRoundPlace("b");
    expect(readRoundPlaces()).toEqual([round]);
    forgetRoundPlace("a");
    expect(localStorage.length).toBe(0);
  });

  it("are not believed when they are damaged", () => {
    localStorage.setItem(PLACE_KEY, JSON.stringify({ v: 1, rounds: { a: 3, b: { mode: 1, done: [], at: 1 }, c: { mode: "dot", done: [{ kind: "x" }, done], at: NOON } } }));
    expect(readRoundPlaces()).toEqual([{ id: "c", mode: "dot", done: [done], at: NOON }]);
  });
});
