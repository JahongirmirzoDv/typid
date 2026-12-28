// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIM_UNITS } from "@/content/vim/units";
import { DAY_MS } from "@/engine/review";
import { newVimKnowledge, type VimKnowledge } from "@/engine/vimSkill";
import { useSyncStatus } from "@/features/sync/status";
import { setValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { markMet } from "./store";
import { useToday, useVimKnowledge, useVimProgress, type VimKnowledgeView, type VimProgressView } from "./useVim";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const passed: UnitProgress = { stars: 2, checkPassed: true, bestAccuracy: 90, bestWpm: 0, attempts: 1, completedAt: 5 };
const units = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { ...passed }]));
const on = { streak: 3, lastDay: "2026-12-20", lit: true };

let host: HTMLDivElement;
let root: Root;
let known: VimKnowledgeView[] = [];
let progress: VimProgressView[] = [];

function Page() {
  const k = useVimKnowledge();
  const p = useVimProgress();
  useEffect(() => {
    known.push(k);
    progress.push(p);
  });
  return (
    <p>
      {String(k.ready)} {String(p.ready)} {k.met.size} {p.completed.size}
    </p>
  );
}
const show = () => act(async () => root.render(<Page />));
/** Waits until the page has read what `holds` asks for. */
const until = (holds: () => boolean) => vi.waitFor(async () => {
  await act(async () => {});
  if (!holds()) throw new Error("not yet");
});

beforeEach(async () => {
  await wipeData();
  known = [];
  progress = [];
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(async () => root.unmount()));

describe("useVimKnowledge", () => {
  it("shows a newcomer while the page is prerendered, whatever is stored", () => {
    useProgress.setState({ units: units("vim-modes") });
    expect(renderToString(<Page />).replace(/<!-- -->/g, "")).toBe("<p>false false 0 0</p>");
  });

  it("gives the notes, what was met and learned, and today's reviews", async () => {
    const now = Date.now();
    const learned: VimKnowledge = { ...newVimKnowledge("hjkl", now), know: on, do: on, choose: on };
    await setValue("vim.skill.hjkl", learned, now);
    await setValue("vim.skill.find", { ...newVimKnowledge("find", now), review: { box: 0, due: now - DAY_MS, last: null } }, now);
    await show();
    await until(() => known.at(-1)!.ready);
    const seen = known.at(-1)!;
    expect(seen.notes.skills.hjkl).toEqual(learned);
    expect([...seen.met].sort()).toEqual(["find", "hjkl"]);
    expect([...seen.learned]).toEqual(["hjkl"]);
    expect(seen.reviews).toEqual({ skills: ["find"], welcomeBack: false });
  });

  it("reads again when a note was written here, or came from another device", async () => {
    await show();
    await until(() => known.at(-1)!.ready);
    expect(known.at(-1)!.met.size).toBe(0);
    await act(async () => markMet(["find"], Date.now()));
    await until(() => known.at(-1)!.met.has("find"));

    await setValue("vim.skill.till", newVimKnowledge("till", Date.now()), Date.now());
    expect(known.at(-1)!.met.has("till")).toBe(false);
    act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
    await until(() => known.at(-1)!.met.has("till"));
  });
});

describe("a page that is open overnight", () => {
  const EVENING = new Date(2026, 11, 28, 20).getTime();
  const MORNING = EVENING + 12 * 3_600_000;
  const Day = () => <p>{useToday()}</p>;
  const both = () => act(async () => root.render(<><Page /><Day /></>));
  const due = () => known.at(-1)!.reviews.skills;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.spyOn(Date, "now").mockReturnValue(EVENING);
    const find = newVimKnowledge("find", EVENING);
    await setValue("vim.skill.find", { ...find, review: { box: 0, due: MORNING - 1000, last: null } }, EVENING);
    await both();
    await until(() => known.at(-1)!.ready);
    expect(host.textContent).toContain("2026-12-28");
    expect(due()).toEqual([]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("has the new day and its reviews from midnight on, without a click", async () => {
    vi.mocked(Date.now).mockReturnValue(EVENING + 4 * 3_600_000 + 1000);
    act(() => void vi.advanceTimersByTime(4 * 3_600_000 - 1));
    expect(host.textContent).toContain("2026-12-28");
    act(() => void vi.advanceTimersByTime(1001));
    expect(host.textContent).toContain("2026-12-29");
    await until(() => due().includes("find"));
  });

  it("has them when the window gets the focus again: a computer that sleeps counts no time", async () => {
    vi.mocked(Date.now).mockReturnValue(MORNING);
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(host.textContent).toContain("2026-12-29");
    await until(() => due().includes("find"));
  });
});

describe("useVimProgress", () => {
  it("counts Vim units only, and says what comes next", async () => {
    useProgress.setState({ units: { ...units("vim-modes", "home-fj", "vim-gone"), "vim-hjkl": { ...passed, checkPassed: false, stars: 0, completedAt: null } } });
    await show();
    const seen = progress.at(-1)!;
    expect(seen).toMatchObject({ ready: true, started: true, total: VIM_UNITS.length, examPassed: false });
    expect([...seen.completed]).toEqual(["vim-modes"]);
    expect(Object.keys(seen.units).sort()).toEqual(["vim-hjkl", "vim-modes"]);
  });

  it("has nothing for somebody who has only typed, and everything at the end", async () => {
    useProgress.setState({ units: units("home-fj") });
    await show();
    expect(progress.at(-1)).toMatchObject({ started: false, completed: new Set() });
    act(() => useProgress.setState({ units: units(...VIM_UNITS.map((u) => u.id)) }));
    expect(progress.at(-1)).toMatchObject({ started: true, examPassed: true });
    expect(progress.at(-1)!.completed.size).toBe(VIM_UNITS.length);
  });

  it("tells nobody who had finished the course that a unit is missing", async () => {
    const old = VIM_UNITS.filter((u) => u.id !== "vim-at-work").map((u) => u.id);
    useProgress.setState({ units: units(...old) });
    await show();
    // 90 of 90, as before the unit came.
    expect(progress.at(-1)).toMatchObject({ total: 90, examPassed: true });
    expect(progress.at(-1)!.completed.size).toBe(90);
    expect(progress.at(-1)!.aside.map((u) => u.id)).toEqual(["vim-at-work"]);
    act(() => useProgress.setState({ units: units(...old, "vim-at-work") }));
    expect(progress.at(-1)).toMatchObject({ total: 91, aside: [] });
  });

  it("shows a newcomer until saved progress has loaded", async () => {
    useProgress.setState({ hydrated: false, units: units("vim-modes") });
    await show();
    expect(progress.at(-1)).toMatchObject({ ready: false, started: false });
  });
});
