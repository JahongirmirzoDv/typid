// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vimUnit, vimUnitsOfStage } from "@/content/vim/units";
import type { VimTask } from "@/content/vim/types";
import { DAY_MS } from "@/engine/review";
import { newVimKnowledge } from "@/engine/vimSkill";
import * as store from "@/store/db";
import { getKeyStats, getMissedWords, getValue, localDay, recentResults, setValue, wipeData } from "@/store/db";
import { getProgress, useProgress } from "@/store/progress";
import { keepPlace, readPlace } from "./place";
import type { VimDone } from "./scoring";
import { finishRound, finishUnit, markMet, noteAnswer, noteBest, noteDaily, noteHabit, notePlaced, noteTry, readVim, useVimWrites } from "./store";
import type { VimTry } from "./types";

/** Midday, so that a day later is the next day in every time zone. */
const NOON = new Date(2026, 11, 28, 12).getTime();
const TASK: VimTask = { say: "Delete the word.", start: "one ▮two", goal: "one ", best: "dw", skills: ["delete-move", "word-forward"] };
const aTry = (over: Partial<VimTry> = {}): VimTry => ({ task: TASK, hint: "unaided", reached: true, proved: true, keys: [], events: [], helped: false, restarts: 0, waitMs: 0, ms: 5000, ...over });
const BOTH = { used: ["delete-move", "word-forward"], rating: "par" } as const;

const task = (over: Partial<VimDone> = {}): VimDone => ({ kind: "task", finished: true, right: true, ms: 20_000, ...over });
const skipped = task({ finished: false, right: false });

beforeEach(async () => {
  await wipeData();
  localStorage.clear();
  useProgress.getState().reset();
  useProgress.setState({ hydrated: true });
});
afterEach(() => vi.restoreAllMocks());

describe("readVim", () => {
  it("gives every note of the course by its id, and nothing else", async () => {
    expect(await readVim()).toEqual({ skills: {}, habits: {}, bests: {}, daily: {}, placed: [] });
    const find = newVimKnowledge("find", NOON);
    const habit = { id: "steps-down", n: 2, fixed: 0, last: NOON };
    const best = { keys: 9, ms: 4000, at: NOON };
    const day = { at: NOON, keys: 7, helped: false };
    await setValue("vim.skill.find", find, NOON);
    await setValue("vim.habit.steps-down", habit, NOON);
    await setValue("vim.best.golf-swap", best, NOON);
    await setValue("vim.daily", { "2026-12-28": day }, NOON);
    await setValue("vim.placed", { stages: ["start", "move"], at: NOON }, NOON);
    await setValue("motivation.totals", { v: 1 }, NOON);
    expect(await readVim()).toEqual({ skills: { find }, habits: { "steps-down": habit }, bests: { "golf-swap": best }, daily: { "2026-12-28": day }, placed: ["start", "move"] });
  });

  it("passes over notes that are damaged or stand under another name", async () => {
    await setValue("vim.skill.find", { id: "find" }, NOON);
    await setValue("vim.skill.undo", newVimKnowledge("till", NOON), NOON);
    await setValue("vim.habit.x", 5, NOON);
    await setValue("vim.best.x", null, NOON);
    await setValue("vim.daily", "yes", NOON);
    await setValue("vim.placed", { stages: "start", at: NOON }, NOON);
    await setValue("vim.later", { from: "a newer version" }, NOON);
    expect(await readVim()).toEqual({ skills: {}, habits: {}, bests: {}, daily: {}, placed: [] });
  });
});

describe("markMet", () => {
  it("writes a note for each command, first asked about tomorrow", async () => {
    await markMet(["find", "find-repeat"], NOON);
    const { skills } = await readVim();
    expect(Object.keys(skills).sort()).toEqual(["find", "find-repeat"]);
    expect(skills.find).toEqual(newVimKnowledge("find", NOON));
  });

  it("leaves a command alone that was met before: doing a unit again puts off no review", async () => {
    await markMet(["find"], NOON);
    await noteTry(aTry({ task: { ...TASK, skills: ["find"] }, reached: false }), { used: [], rating: "long" }, NOON + 5);
    const before = (await readVim()).skills.find;
    await markMet(["find"], NOON + DAY_MS);
    expect((await readVim()).skills.find).toEqual(before);
  });

  it("replaces a damaged note, and writes none for a command that does not exist", async () => {
    await setValue("vim.skill.find", { id: "find" }, NOON);
    await markMet(["find", "no-such-command"], NOON);
    expect((await readVim()).skills).toEqual({ find: newVimKnowledge("find", NOON) });
    expect(await getValue("vim.skill.no-such-command")).toBeUndefined();
  });
});

describe("noteTry", () => {
  it("writes every light that was right into one note", async () => {
    await markMet(["delete-move"], NOON - DAY_MS);
    await noteTry(aTry(), BOTH, NOON);
    const { skills } = await readVim();
    const day = localDay(NOON);
    expect(skills["delete-move"]).toMatchObject({
      introduced: NOON - DAY_MS,
      do: { streak: 1, lastDay: day, lit: false },
      choose: { streak: 1, lastDay: day, lit: false },
      know: { streak: 0, lastDay: null, lit: false },
      used: 1,
      missed: 0,
      // It was due just now.
      review: { box: 1, due: NOON + DAY_MS, last: NOON },
    });
    // Used right before its unit was finished: the day counts all the same.
    expect(skills["word-forward"]).toMatchObject({ introduced: NOON, do: { streak: 1 }, review: { box: 0, due: NOON + DAY_MS, last: null } });
  });

  it("lights Do on the third day, and one miss turns it off", async () => {
    for (const n of [0, 1, 2]) await noteTry(aTry(), BOTH, NOON + n * DAY_MS);
    expect((await readVim()).skills["delete-move"].do).toMatchObject({ streak: 3, lit: true });
    await noteTry(aTry({ helped: true }), BOTH, NOON + 3 * DAY_MS);
    const { skills } = await readVim();
    expect(skills["delete-move"]).toMatchObject({ do: { streak: 0, lit: false }, missed: 1, review: { box: 0, due: NOON + 3 * DAY_MS } });
    // Only what the task was about.
    expect(skills["word-forward"]).toMatchObject({ do: { lit: true }, missed: 0 });
  });

  it("asks for no review of a command that was never taught, only because it was missed", async () => {
    await noteTry(aTry({ reached: false }), { used: [], rating: "long" }, NOON);
    expect((await readVim()).skills).toEqual({});
  });

  it("writes nothing for a guided try", async () => {
    await noteTry(aTry({ hint: "guided" }), BOTH, NOON);
    expect((await readVim()).skills).toEqual({});
  });
});

describe("noteAnswer", () => {
  it("is about Know, for each command of the question", async () => {
    await noteAnswer(["delete-move", "find"], true, NOON);
    await noteAnswer(["find"], true, NOON + DAY_MS);
    const { skills } = await readVim();
    expect(skills.find.know).toMatchObject({ streak: 2, lit: true });
    expect(skills["delete-move"].know).toMatchObject({ streak: 1, lit: false });
    await noteAnswer(["find", "till"], false, NOON + DAY_MS);
    const after = (await readVim()).skills;
    expect(after.find).toMatchObject({ know: { lit: false }, missed: 1, review: { due: NOON + DAY_MS } });
    expect(after.till).toBeUndefined();
  });
});

describe("noteHabit", () => {
  it("counts how often a slow way was seen, and how often it was dropped", async () => {
    await noteHabit("steps-down", "seen", NOON);
    await noteHabit("steps-down", "seen", NOON + 5);
    await noteHabit("steps-down", "dropped", NOON + 9);
    await noteHabit("no-such-habit", "seen", NOON);
    expect((await readVim()).habits).toEqual({ "steps-down": { id: "steps-down", n: 2, fixed: 1, last: NOON + 9 } });
  });
});

describe("noteBest", () => {
  it("keeps the answer with fewer keys, then the faster one, and says when it is a new best", async () => {
    expect(await noteBest("golf-swap", { keys: 9, ms: 5000 }, NOON)).toEqual({ best: { keys: 9, ms: 5000, at: NOON }, better: true });
    expect(await noteBest("golf-swap", { keys: 11, ms: 900 }, NOON + 1)).toEqual({ best: { keys: 9, ms: 5000, at: NOON }, better: false });
    expect(await noteBest("golf-swap", { keys: 9, ms: 5000 }, NOON + 2)).toEqual({ best: { keys: 9, ms: 5000, at: NOON }, better: false });
    expect(await noteBest("golf-swap", { keys: 9, ms: 4000 }, NOON + 3)).toEqual({ best: { keys: 9, ms: 4000, at: NOON + 3 }, better: true });
    expect((await readVim()).bests).toEqual({ "golf-swap": { keys: 9, ms: 4000, at: NOON + 3 } });
  });

  it("keeps a job that was done with help until it is done alone", async () => {
    await noteBest("job-soup", { keys: 60, ms: 5000, helped: true }, NOON);
    expect((await readVim()).bests).toEqual({ "job-soup": { keys: 60, ms: 5000, helped: true, at: NOON } });
    expect(await noteBest("job-soup", { keys: 90, ms: 5000 }, NOON + 1)).toMatchObject({ better: true });
    expect(await noteBest("job-soup", { keys: 50, ms: 5000, helped: true }, NOON + 2)).toMatchObject({ better: false });
    expect((await readVim()).bests).toEqual({ "job-soup": { keys: 90, ms: 5000, at: NOON + 1 } });
  });
});

describe("noteDaily", () => {
  it("keeps the first finish of each day", async () => {
    const first = { at: NOON, keys: 9, helped: true };
    expect(await noteDaily("2026-12-28", { keys: 9, helped: true }, NOON)).toEqual(first);
    expect(await noteDaily("2026-12-28", { keys: 6, helped: false }, NOON + 5)).toEqual(first);
    await noteDaily("2026-12-29", { keys: 8, helped: false }, NOON + DAY_MS);
    expect((await readVim()).daily).toEqual({ "2026-12-28": first, "2026-12-29": { at: NOON + DAY_MS, keys: 8, helped: false } });
  });
});

describe("finishUnit", () => {
  const unit = vimUnit("vim-find")!;
  const done = [task({ kind: "step", ms: 30_000 }), task(), task({ right: false }), skipped, task({ kind: "question", ms: 5000 })];

  it("stores the unit, the commands it teaches, and one result", async () => {
    const out = await finishUnit(unit, { done, check: { right: 6, total: 7 }, at: NOON });
    // 6 of 7 is 85.7 percent: two stars.
    expect(out).toMatchObject({ stars: 2, passed: true, first: true });
    expect(getProgress().units).toEqual({ "vim-find": { stars: 2, checkPassed: true, bestAccuracy: 600 / 7, bestWpm: 0, attempts: 1, completedAt: NOON } });
    expect(getProgress().lessons).toEqual({});
    expect(Object.keys((await readVim()).skills).sort()).toEqual([...unit.teaches].sort());

    const rows = await recentResults();
    expect(rows).toHaveLength(1);
    // 30 + 20 + 20 + 20 + 5 = 95 s; three of the four things to do were finished, two of them right.
    expect(rows[0]).toMatchObject({ kind: "vim", mode: "vim-find", wpm: 0, raw: 0, accuracy: 75, consistency: null, durationMs: 95_000, chars: [0, 0, 0, 0], at: NOON });
    expect(rows[0].info).toMatchObject({ unit: "vim-find", right: 2, total: 4 });
    expect(rows[0].seconds).toBeUndefined();
    expect(out.run?.row.id).toBe(rows[0].id);
  });

  it("gives points, a day of practice and the badge, and teaches nothing about typing", async () => {
    const out = await finishUnit(unit, { done: [task({ ms: 60_000 })], check: { right: 5, total: 5 }, at: NOON });
    // 60 s × 2 = 120 points, without the bonus of a typing lesson.
    expect(out.run?.award.xp).toBe(120);
    expect(out.run?.award.newBadges).toEqual(["vim-first-unit"]);
    expect(getProgress()).toMatchObject({ xp: 120, streak: { current: 1 } });
    expect(await getKeyStats("qwerty")).toEqual({});
    expect(await getMissedWords()).toEqual([]);
  });

  it("does not count a unit whose check was not passed, but the practice", async () => {
    const out = await finishUnit(unit, { done, check: { right: 3, total: 7 }, at: NOON });
    expect(out).toMatchObject({ stars: 0, passed: false, first: false });
    expect(getProgress().units["vim-find"]).toMatchObject({ checkPassed: false, stars: 0, attempts: 1, completedAt: null });
    expect((await readVim()).skills).toEqual({});
    expect(await recentResults()).toHaveLength(1);
  });

  it("saves no practice where every task was skipped", async () => {
    const out = await finishUnit(unit, { done: [{ kind: "step", finished: true, right: true, ms: 9000 }, skipped, skipped], check: { right: 0, total: 2 }, at: NOON });
    expect(out).toMatchObject({ passed: false, run: null });
    expect(getProgress().units["vim-find"].checkPassed).toBe(false);
    expect(await recentResults()).toHaveLength(0);
  });

  it("says when a unit was learned before", async () => {
    await finishUnit(unit, { done, check: { right: 7, total: 7 }, at: NOON });
    expect(await finishUnit(unit, { done, check: { right: 5, total: 7 }, at: NOON + 9 })).toMatchObject({ stars: 1, first: false });
    expect(getProgress().units["vim-find"]).toMatchObject({ stars: 3, attempts: 2, completedAt: NOON });
  });

  it("meets every command of a stage when its check is passed", async () => {
    await finishUnit(vimUnit("vim-aim-check")!, { done, check: { right: 8, total: 10 }, at: NOON });
    const taught = vimUnitsOfStage("aim").flatMap((u) => u.teaches);
    expect(taught.length).toBeGreaterThan(3);
    expect(Object.keys((await readVim()).skills).sort()).toEqual([...taught].sort());
  });

  it("forgets the place in the unit", async () => {
    keepPlace(unit.id, { step: "vim-find.2", done: {}, at: NOON });
    await finishUnit(unit, { done, check: { right: 7, total: 7 }, at: NOON });
    expect(readPlace(unit.id, ["vim-find.2"])).toBeNull();
  });

  it("still ends the unit when nothing can be written to the database", async () => {
    vi.spyOn(store, "updateValue").mockRejectedValue(new Error("full"));
    vi.spyOn(store, "saveRun").mockRejectedValue(new Error("full"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await finishUnit(unit, { done, check: { right: 7, total: 7 }, at: NOON });
    expect(out).toMatchObject({ stars: 3, passed: true });
    expect(getProgress().units["vim-find"].checkPassed).toBe(true);
  });
});

describe("notePlaced", () => {
  it("keeps what the last placement found, also when it found less", async () => {
    await notePlaced(["start", "move"], NOON);
    expect((await readVim()).placed).toEqual(["start", "move"]);
    await notePlaced([], NOON + 9);
    expect((await readVim()).placed).toEqual([]);
  });
});

describe("finishRound", () => {
  it("saves one result under the name of its mode", async () => {
    const run = await finishRound("hop", { done: [task(), task({ right: false }), task(), skipped], at: NOON });
    expect(run?.row).toMatchObject({ kind: "vim", mode: "vim-practice-hop", accuracy: 75, durationMs: 80_000, wpm: 0 });
    expect(run?.row.info).toMatchObject({ round: "hop", right: 2, total: 4 });
    expect(await recentResults()).toHaveLength(1);
    expect(getProgress().units).toEqual({});
  });

  it("saves a round that was left once three of its tasks were finished", async () => {
    expect(await finishRound("edit", { done: [task(), task(), skipped], at: NOON, left: true })).toBeNull();
    expect(await recentResults()).toHaveLength(0);
    expect(await finishRound("edit", { done: [task(), task(), skipped, task()], at: NOON, left: true })).not.toBeNull();
    expect(await recentResults()).toHaveLength(1);
  });

  it("saves a short round that was not left, and none where nothing was done", async () => {
    // Looking at the Edit of the day and skipping it is no day of practice.
    expect(await finishRound("daily", { done: [skipped], at: NOON })).toBeNull();
    expect(getProgress().streak.lastDay).toBeNull();
    expect(await finishRound("daily", { done: [task()], at: NOON })).not.toBeNull();
    expect(await finishRound("review", { done: [], at: NOON })).toBeNull();
    expect(await recentResults()).toHaveLength(1);
  });

  it("saves a round that has a name only once", async () => {
    expect(await finishRound("edit", { id: "a", done: [task()], at: NOON })).not.toBeNull();
    const { xp } = getProgress();
    expect(await finishRound("edit", { id: "a", done: [task(), task()], at: NOON + 9 })).toBeNull();
    expect(await finishRound("edit", { id: "b", done: [task()], at: NOON + 9 })).not.toBeNull();
    expect(await recentResults()).toHaveLength(2);
    expect(getProgress().xp).toBe(2 * xp);
  });
});

describe("pages that show the notes", () => {
  it("hear of each write", async () => {
    const before = useVimWrites.getState().count;
    await markMet(["find"], NOON);
    await noteHabit("steps-down", "seen", NOON);
    expect(useVimWrites.getState().count).toBe(before + 2);
  });
});
