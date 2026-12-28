// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { createRng } from "@/engine/rng";
import { DAY_MS } from "@/engine/review";
import { newVimKnowledge } from "@/engine/vimSkill";
import * as database from "@/store/db";
import { localDay, recentResults, setValue } from "@/store/db";
import { getProgress } from "@/store/progress";
import { StoreHydrator } from "@/features/shell/StoreHydrator";
import { forgetVimPlaces, readRoundPlaces } from "../place";
import { readVim, useVimWrites } from "../read";
import { useVimKnowledge } from "../useVim";
import type { VimModeId } from "./catalog";
import { dailyStage, dailyTask } from "./pick";
import { buildRound, type RoundItem } from "./round";
import { loadPools } from "./session";
import { TestPage } from "./testPage";
import { VimPracticePlayer } from "./VimPracticePlayer";
import { stagesFor } from "./wants";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const NOON = new Date(2026, 11, 28, 12).getTime();
const SEED = "test";

/** The locks of a browser, which lets go of all that a page held when it is gone. */
class Locks {
  private readonly held = new Map<string, () => void>();
  request = async (name: string, _options: object, job: (lock: object | null) => unknown) => {
    if (this.held.has(name)) return job(null);
    let letGo!: () => void;
    const gone = new Promise<void>((done) => (letGo = done));
    this.held.set(name, letGo);
    await Promise.race([job({ name }), gone]);
    // After `letGo` somebody else may have it.
    if (this.held.get(name) === letGo) this.held.delete(name);
  };
  letGo() {
    for (const free of this.held.values()) free();
    this.held.clear();
  }
}

let locks: Locks;
let page: TestPage;
const more: TestPage[] = [];

beforeEach(async () => {
  locks = new Locks();
  Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
  page = await TestPage.fresh();
  vi.spyOn(Date, "now").mockReturnValue(NOON);
  for (const { id } of VIM_SKILLS) {
    const note = newVimKnowledge(id, NOON - 3 * DAY_MS);
    await setValue(`vim.skill.${id}`, { ...note, review: { ...note.review, due: NOON + DAY_MS } }, NOON);
  }
});
afterEach(async () => {
  page.close();
  for (const one of more.splice(0)) one.close();
  await rest();
});

const rest = () => new Promise((done) => setTimeout(done, 60));
const rows = () => recentResults({ kind: "vim" });

/** The page is gone, as after a reload, a typed address or a closed tab: what it still wants to store never gets there. */
async function pageIsGone() {
  const store = vi.spyOn(database, "saveRun").mockRejectedValue(new Error("The page is gone."));
  window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
  await rest();
  store.mockRestore();
  locks.letGo();
}

/** Any page that shows something about Vim. */
function Hub() {
  return <p>{useVimKnowledge().ready ? "ready" : "not yet"}</p>;
}
async function openHub(tabs = 1): Promise<void> {
  const now = Date.now();
  const hub = new TestPage();
  vi.spyOn(Date, "now").mockReturnValue(now);
  more.push(hub);
  hub.show(Array.from({ length: tabs }, (_, i) => <Hub key={i} />));
  await hub.until(() => hub.text === "ready".repeat(tabs));
  await act(rest);
}

async function start(mode: VimModeId): Promise<RoundItem[]> {
  const notes = await readVim();
  const pools = await loadPools(stagesFor(mode, new Set(Object.keys(notes.skills))));
  page.show(<VimPracticePlayer mode={mode} seed={SEED} />);
  await page.until(() => !page.text.includes("One moment"));
  return mode === "daily" ? [] : buildRound(mode, { pools, notes, due: [], seen: new Set(), now: NOON, rng: createRng(`${SEED} 0`) });
}
function solve(items: readonly RoundItem[]) {
  for (const item of items) {
    if (item.kind !== "task") throw new Error("not a task");
    page.type(item.task.best);
    page.goOn();
  }
}

describe("a round whose page is closed", () => {
  it("is saved at the next start of a page about Vim, once, with its points and the day", async () => {
    const items = await start("dot");
    solve(items.slice(0, 5));
    await pageIsGone();
    expect(await rows()).toEqual([]);

    await openHub();
    expect(await rows()).toMatchObject([{ mode: "vim-practice-dot", at: NOON, info: { round: "dot", right: 5, total: 5 } }]);
    const { xp, streak } = getProgress();
    expect(xp).toBeGreaterThan(0);
    expect(streak).toMatchObject({ current: 1, lastDay: localDay(NOON) });

    await openHub();
    // A browser may bring the old page back as it was, and the round goes on there.
    page.leave();
    await rest();
    expect(await rows()).toHaveLength(1);
    expect(getProgress().xp).toBe(xp);
  });

  it("is saved at the start of the site, whatever page it is", async () => {
    const items = await start("dot");
    solve(items.slice(0, 5));
    await pageIsGone();
    const other = new TestPage();
    vi.spyOn(Date, "now").mockReturnValue(NOON);
    more.push(other);
    other.show(<StoreHydrator />);
    await vi.waitFor(async () => expect(await rows()).toMatchObject([{ info: { round: "dot", right: 5, total: 5 } }]), { timeout: 20_000 });
  });

  it("waits for the next time when the browser could not store it", async () => {
    const items = await start("dot");
    solve(items.slice(0, 5));
    await pageIsGone();
    const store = vi.spyOn(database, "saveRun").mockRejectedValue(new Error("The disk is full."));
    await openHub();
    expect(await rows()).toEqual([]);
    store.mockRestore();
    await openHub();
    await vi.waitFor(() => expect(readRoundPlaces()).toEqual([]));
    expect(await rows()).toHaveLength(1);
  });

  it("is not brought back after everything was erased in another tab", async () => {
    const items = await start("dot");
    solve(items.slice(0, 4));
    expect(readRoundPlaces()).toHaveLength(1);
    forgetVimPlaces();
    solve(items.slice(4, 5));
    expect(readRoundPlaces()).toEqual([]);
    page.leave();
    await rest();
    await openHub();
    expect(await rows()).toEqual([]);
    expect(getProgress().xp).toBe(0);
  });

  it("is not brought back either by somebody who leaves without another answer", async () => {
    const items = await start("dot");
    solve(items.slice(0, 4));
    forgetVimPlaces();
    page.leave();
    await rest();
    expect(await rows()).toEqual([]);
  });

  it("tells the pages that show results that there is a new one", async () => {
    const items = await start("dot");
    const { count: atStart } = useVimWrites.getState();
    solve(items.slice(0, 5));
    // Every answer stores a note of its own, and raises the count when that is done.
    const count = atStart + 5;
    await vi.waitFor(() => expect(useVimWrites.getState().count).toBe(count), { timeout: 20_000 });
    await pageIsGone();
    await openHub();
    expect(useVimWrites.getState().count).toBe(count + 1);
    await openHub();
    expect(useVimWrites.getState().count).toBe(count + 1);
  });

  it("is held again by a page that the browser brings back as it was", async () => {
    const items = await start("dot");
    solve(items.slice(0, 5));
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    locks.letGo();
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    await openHub();
    expect(await rows()).toEqual([]);
    page.leave();
    await vi.waitFor(async () => expect(await rows()).toHaveLength(1));
  });

  it("is not saved with fewer than three finished tasks", async () => {
    const items = await start("dot");
    solve(items.slice(0, 2));
    page.click("Skip this one");
    await pageIsGone();
    await openHub();
    expect(await rows()).toEqual([]);
    expect(getProgress().streak.lastDay).toBeNull();
  });

  it("counts for the day it was made", async () => {
    const items = await start("dot");
    solve(items.slice(0, 3));
    await pageIsGone();
    vi.mocked(Date.now).mockReturnValue(NOON + DAY_MS);
    await openHub();
    expect(await rows()).toMatchObject([{ at: NOON, day: localDay(NOON) }]);
    expect(getProgress().streak).toMatchObject({ current: 1, lastDay: localDay(NOON) });
  });

  it("is left alone while it still goes on in another tab, and is then saved there as one", async () => {
    const items = await start("dot");
    solve(items.slice(0, 5));
    await openHub();
    expect(await rows()).toEqual([]);
    act(() => page.field!.focus());
    solve(items.slice(5));
    await page.until(() => page.text.includes("Something else"));
    expect(await rows()).toMatchObject([{ info: { total: 10 } }]);
    await openHub();
    expect(await rows()).toHaveLength(1);
  });

  it("is saved by one of two tabs that open at the same time", async () => {
    const items = await start("dot");
    solve(items.slice(0, 5));
    await pageIsGone();
    await openHub(2);
    expect(await rows()).toHaveLength(1);
  });

  it("is a whole one after the Edit of the day", async () => {
    const day = localDay(NOON);
    const { tasks } = await loadPools([dailyStage(day)]);
    await start("daily");
    page.type(dailyTask(day, () => tasks).best);
    await act(rest);
    await pageIsGone();
    await openHub();
    expect(await rows()).toMatchObject([{ mode: "vim-practice-daily", info: { right: 1, total: 1 } }]);
  });
});

