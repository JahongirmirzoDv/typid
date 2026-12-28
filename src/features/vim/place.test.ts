// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { PLACES_KEPT, PLACE_KEY, forgetPlace, forgetVimPlaces, keepPlace, readPlace, type VimPlace } from "./place";

const NOON = Date.UTC(2026, 11, 28, 12);
const STEPS = ["vim-words.1", "vim-words.2", "vim-words.3"];
const done = { kind: "task" as const, finished: true, right: true, ms: 900 };
const place = (over: Partial<VimPlace> = {}): VimPlace => ({ step: "vim-words.2", done: { "vim-words.1": [done], "vim-words.2": [done, { ...done, right: false }] }, at: NOON, ...over });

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
    localStorage.setItem("typid.settings", "{}");
    forgetVimPlaces();
    expect(Object.keys(localStorage)).toEqual(["typid.settings"]);
  });
});
