"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getLayout } from "@/content/layouts";
import type { Layout } from "@/content/types";
import type { KeyStat } from "@/engine/adaptive";
import { loadToday } from "@/features/motivation/today";
import { useSyncStatus } from "@/features/sync/status";
import { useVimWrites } from "@/features/vim/read";
import { useHydrated } from "@/lib/useHydrated";
import {
  deleteResult,
  getDays,
  getKeyStats,
  getMissedWords,
  getPairStats,
  localDay,
  recentResults,
  restoreResult as putResultBack,
  type DayChange,
  type DayRow,
  type MissedWordRow,
  type ResultRow,
} from "@/store/db";
import { useProgress, type Progress } from "@/store/progress";
import { useSettings } from "@/store/settings";

/** How many missed words the page lists. */
const MISSED_WORDS = 20;

function onSettingsLoaded(listener: () => void): () => void {
  return useSettings.persist.onFinishHydration(listener);
}

interface Stored {
  layoutId: string;
  results: ResultRow[];
  days: DayRow[];
  keyStats: Record<string, KeyStat>;
  pairStats: Record<string, KeyStat>;
  missed: MissedWordRow[];
  /** When the data was read, epoch ms. Everything on the page is worked out as of this moment. */
  now: number;
  /** The local day of `now`, "YYYY-MM-DD". */
  today: string;
}

const EMPTY: Omit<Stored, "layoutId"> = {
  results: [],
  days: [],
  keyStats: {},
  pairStats: {},
  missed: [],
  now: 0,
  today: "1970-01-01",
};

export interface StatsData extends Omit<Stored, "layoutId"> {
  /** False while prerendering and until everything has been read; until then the page shows a fresh start. */
  ready: boolean;
  /** True when the browser would not let the saved data be read. */
  failed: boolean;
  layout: Layout;
  shape: "ansi" | "iso";
  legends: "mac" | "pc";
  sixFinger: "left" | "right";
  targetWpm: number;
  goalMinutes: number;
  xp: number;
  streak: Progress["streak"];
  units: Progress["units"];
  /**
   * Deletes a result and takes it off the page: out of the history, and out of
   * its day's typing time and runs, which are counted again from the results
   * that remain. Points, streak and key statistics stay as they are.
   */
  removeResult(row: ResultRow): Promise<void>;
  /** Puts a deleted result back, and its day's typing time and runs with it. */
  restoreResult(row: ResultRow): Promise<void>;
}

/**
 * The days, oldest first, after one of them was counted again: the day as it
 * now stands takes the old one's place, or leaves the list when nothing is
 * left of it.
 */
export function withDayChange(days: readonly DayRow[], change: DayChange): DayRow[] {
  const others = days.filter((d) => d.day !== change.day);
  if (!change.row) return others;
  return [...others, change.row].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** True on Apple computers and phones, where the keys beside Space are named differently. */
function looksLikeMac(): boolean {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

/**
 * Everything the stats page shows, read after hydration, and again when syncing
 * brought something in: settings and course progress from their stores, and
 * results, daily activity, per-key and per-pair statistics and missed words
 * from IndexedDB.
 */
export function useStatsData(): StatsData {
  const hydrated = useHydrated();
  const settingsReady = useSyncExternalStore(
    onSettingsLoaded,
    () => useSettings.persist.hasHydrated(),
    () => false,
  );
  const progressReady = useProgress((s) => s.hydrated);

  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legendSetting = useSettings((s) => s.legends);
  const sixFinger = useSettings((s) => s.sixFinger);
  const targetWpm = useSettings((s) => s.targetWpm);
  const goalMinutes = useSettings((s) => s.dailyGoalMinutes);
  const xp = useProgress((s) => s.xp);
  const streak = useProgress((s) => s.streak);
  const units = useProgress((s) => s.units);
  const arrived = useSyncStatus((s) => s.arrived);
  // A round of Vim practice whose page was closed is saved by the next page, and that may be this one.
  const written = useVimWrites((s) => s.count);

  const [stored, setStored] = useState<Stored | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!hydrated || !settingsReady) return;
    let live = true;
    const now = Date.now();
    Promise.all([recentResults(), getDays(), getKeyStats(layoutId), getPairStats(layoutId), getMissedWords(MISSED_WORDS)])
      .then(([results, days, keyStats, pairStats, missed]) => {
        if (!live) return;
        setStored({ layoutId, results, days, keyStats, pairStats, missed, now, today: localDay(now) });
        setFailed(false);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [hydrated, settingsReady, layoutId, arrived, written]);

  const removeResult = useCallback(async (row: ResultRow) => {
    const change = await deleteResult(row.id);
    setStored((s) =>
      s
        ? { ...s, results: s.results.filter((r) => r.id !== row.id), days: change ? withDayChange(s.days, change) : s.days }
        : s,
    );
    // The header shows today's typing time, which a result of today was part of.
    await loadToday(Date.now());
  }, []);

  const restoreResult = useCallback(async (row: ResultRow) => {
    const change = await putResultBack(row);
    setStored((s) =>
      s
        ? {
            ...s,
            results: [...s.results.filter((r) => r.id !== row.id), row].sort((a, b) => b.at - a.at),
            days: withDayChange(s.days, change),
          }
        : s,
    );
    await loadToday(Date.now());
  }, []);

  const current = stored && stored.layoutId === layoutId ? stored : null;
  const ready = hydrated && settingsReady && progressReady && current !== null;
  const data = ready && current ? current : EMPTY;

  return {
    ...data,
    ready,
    failed,
    // A saved layout this version does not know falls back to QWERTY.
    layout: getLayout(layoutId) ?? getLayout("qwerty"),
    shape,
    legends: legendSetting === "auto" ? (hydrated && looksLikeMac() ? "mac" : "pc") : legendSetting,
    sixFinger,
    targetWpm,
    goalMinutes,
    xp: ready ? xp : 0,
    streak: ready ? streak : { current: 0, best: 0, lastDay: null, freezes: 0 },
    units: ready ? units : {},
    removeResult,
    restoreResult,
  };
}
