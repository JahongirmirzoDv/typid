// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import { useToday } from "@/features/motivation/today";
import { useSyncStatus } from "@/features/sync/engine";
import { useVimWrites } from "@/features/vim/read";
import { addDayXp, getDays, localDay, recentResults, saveRun, wipeData, type DayRow, type ResultRow } from "@/store/db";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { calendarGrid, periodTotals } from "./calendar";
import { overview } from "./series";
import { useStatsData, withDayChange, type StatsData } from "./useStatsData";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A finished run of `text`, one key every 150 ms. */
function stats(text: string) {
  const s = session(text);
  type(s, text, 0, 150);
  return computeStats(s.record());
}

let host: HTMLDivElement;
let root: Root;
/** What the page's sections are given, as of the last render. */
let data: StatsData;

/** Stands in for the page: it hands on what the sections would be given. */
function Page({ onData }: { onData(seen: StatsData): void }) {
  const seen = useStatsData();
  useEffect(() => {
    onData(seen);
  });
  return null;
}

async function showPage() {
  await act(async () => {
    root.render(
      <Page
        onData={(seen) => {
          data = seen;
        }}
      />,
    );
  });
  for (let i = 0; i < 50 && !data.ready; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  expect(data.ready).toBe(true);
}

beforeEach(async () => {
  await wipeData();
  // The site's shell reads the saved settings and progress; it is not on this page.
  await useSettings.persist.rehydrate();
  useProgress.getState().reset();
  useProgress.setState({ hydrated: true });
  useToday.setState({ day: null, activeMs: 0 });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** Lets the database answer until `done`, or gives up. */
async function until(done: () => boolean) {
  for (let i = 0; i < 50 && !done(); i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

describe("withDayChange", () => {
  const days: DayRow[] = [
    { day: "2026-12-24", activeMs: 1000, runs: 1, chars: 10, xp: 2 },
    { day: "2026-12-26", activeMs: 3000, runs: 3, chars: 30, xp: 6 },
  ];

  it("puts the day as it now stands in place of the old one", () => {
    const row = { day: "2026-12-26", activeMs: 2000, runs: 2, chars: 20, xp: 6 };
    expect(withDayChange(days, { day: "2026-12-26", row })).toEqual([days[0], row]);
  });

  it("takes a day off the list when nothing is left of it", () => {
    expect(withDayChange(days, { day: "2026-12-24", row: null })).toEqual([days[1]]);
  });

  it("adds a day that was not listed, keeping the oldest first", () => {
    const row = { day: "2026-12-25", activeMs: 500, runs: 1, chars: 5, xp: 0 };
    expect(withDayChange(days, { day: "2026-12-25", row })).toEqual([days[0], row, days[1]]);
  });

  it("leaves the list it was given alone", () => {
    withDayChange(days, { day: "2026-12-24", row: null });
    expect(days).toHaveLength(2);
  });
});

describe("the stats page after a result is deleted", () => {
  const now = Date.now();
  const today = localDay(now);
  let kept: ResultRow;
  let gone: ResultRow;

  beforeEach(async () => {
    // "cat dog": 7 keys, 900 ms. "cat": 3 keys, 300 ms. Both today.
    kept = await saveRun({ kind: "test", mode: "time-30", stats: stats("cat dog"), at: now - 2000, xp: 12 });
    gone = await saveRun({ kind: "test", mode: "time-30", stats: stats("cat"), at: now - 1000, xp: 3 });
    await addDayXp(today, 5);
    await showPage();
  });

  it("starts from both results and the day as saved", () => {
    expect(data.results.map((r) => r.id)).toEqual([gone.id, kept.id]);
    expect(data.days).toEqual([{ day: today, activeMs: 1200, runs: 2, chars: 10, xp: 20 }]);
  });

  it("counts the day again without it: the typing time and the runs go down, the points stay", async () => {
    await act(() => data.removeResult(gone));
    expect(data.results.map((r) => r.id)).toEqual([kept.id]);
    // 1200 ms - 300 ms; 2 runs - 1; 10 characters - 3; 12 + 3 + 5 points as before.
    expect(data.days).toEqual([{ day: today, activeMs: 900, runs: 1, chars: 7, xp: 20 }]);
    // What is on the page is what is stored.
    expect(await getDays()).toEqual(data.days);
    expect((await recentResults({})).map((r) => r.id)).toEqual([kept.id]);
  });

  it("no longer counts it in the time typed, the activity calendar or this week's total", async () => {
    await act(() => data.removeResult(gone));
    const { results, days, streak, xp } = data;
    expect(overview({ results, days, streak, today, xp }).totalMs).toBe(900);
    expect(calendarGrid(days, today, data.goalMinutes).totalMs).toBe(900);
    expect(periodTotals(days, today, data.goalMinutes).week.activeMs).toBe(900);
  });

  it("takes the day off the calendar when its last result goes and it holds no points", async () => {
    await wipeData();
    const only = await saveRun({ kind: "test", mode: "time-30", stats: stats("cat"), at: now - 1000 });
    act(() => root.unmount());
    root = createRoot(host);
    await showPage();
    expect(calendarGrid(data.days, today, data.goalMinutes).activeDays).toBe(1);

    await act(() => data.removeResult(only));
    expect(data.days).toEqual([]);
    expect(calendarGrid(data.days, today, data.goalMinutes).activeDays).toBe(0);
  });

  it("shows the header today's time without it", async () => {
    await act(() => data.removeResult(gone));
    expect(useToday.getState()).toEqual(expect.objectContaining({ day: today, activeMs: 900 }));
  });

  it("leaves the learner's points and streak as they are", async () => {
    useProgress.setState({ xp: 20, streak: { current: 3, best: 5, lastDay: today, freezes: 1 } });
    await act(() => data.removeResult(gone));
    expect(useProgress.getState().xp).toBe(20);
    expect(useProgress.getState().streak).toEqual({ current: 3, best: 5, lastDay: today, freezes: 1 });
  });

  it("puts everything back when the delete is undone", async () => {
    const before = data.days;
    await act(() => data.removeResult(gone));
    await act(() => data.restoreResult(gone));
    expect(data.results.map((r) => r.id)).toEqual([gone.id, kept.id]);
    expect(data.days).toEqual(before);
    expect(await getDays()).toEqual(before);
    expect(useToday.getState().activeMs).toBe(1200);
  });
});

describe("the stats page while syncing brings something in", () => {
  /** A round changed what is stored here. */
  const arrive = () => act(async () => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));

  it("shows the results that arrived from another device, without a blank page in between", async () => {
    const today = localDay(Date.now());
    await showPage();
    expect(data.results).toEqual([]);
    const theirs = await saveRun({ kind: "test", mode: "time-30", stats: stats("cat dog"), at: Date.now() - 1000, xp: 12 });
    const seen: boolean[] = [];
    await act(async () => root.render(<Page onData={(d) => { data = d; seen.push(d.ready); }} />));
    await arrive();
    await until(() => data.results.length > 0);
    expect(data.results.map((r) => r.id)).toEqual([theirs.id]);
    expect(data.days).toEqual([{ day: today, activeMs: 900, runs: 1, chars: 7, xp: 12 }]);
    expect(seen).not.toContain(false);
  });

  it("shows a round of Vim practice that was left open and is saved only now", async () => {
    await showPage();
    expect(data.results).toEqual([]);
    const late = await saveRun({ kind: "test", mode: "time-30", stats: stats("cat dog"), at: Date.now() - 1000 });
    await act(async () => useVimWrites.setState((s) => ({ count: s.count + 1 })));
    await until(() => data.results.length > 0);
    expect(data.results.map((r) => r.id)).toEqual([late.id]);
  });

  it("reads nothing again when a round brought nothing", async () => {
    await showPage();
    const before = data.results;
    await act(async () => useSyncStatus.setState({ working: true, syncedAt: Date.now() }));
    await until(() => data.results !== before);
    expect(data.results).toBe(before);
  });
});
