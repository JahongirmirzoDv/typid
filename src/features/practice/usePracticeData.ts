"use client";

import { useEffect, useState } from "react";
import { WORDS_200, loadWords, type WordTier } from "@/content/words";
import type { KeyStat } from "@/engine/adaptive";
import type { Quote } from "@/features/test/build";
import { db, getKeyStats, getMissedWords, getPairStats, recentResults } from "@/store/db";
import { toast } from "@/ui";
import { MISSED_LIMIT } from "./builders";
import { resultModeId } from "./catalog";
import { bestWpm, usualWpm } from "./history";
import type { Needs, Options } from "./types";

/** What a mode's builder is given from storage and the word lists. */
export interface PracticeData {
  pools: Partial<Record<WordTier, readonly string[]>>;
  keyStats: Readonly<Record<string, KeyStat>>;
  pairStats: Readonly<Record<string, KeyStat>>;
  missed: readonly { word: string; count: number }[];
  quotes: readonly Quote[];
  averageWpm: number | null;
  bestWpm: number | null;
}

export const NO_DATA: PracticeData = {
  pools: { "200": WORDS_200 },
  keyStats: {},
  pairStats: {},
  missed: [],
  quotes: [],
  averageWpm: null,
  bestWpm: null,
};

async function load(modeId: string, needs: Needs, layout: string, match: Record<string, string | number | boolean>): Promise<PracticeData> {
  const data: { -readonly [K in keyof PracticeData]: PracticeData[K] } = { ...NO_DATA, pools: { "200": WORDS_200 } };
  const jobs: Promise<void>[] = [];

  const tier = needs.tier;
  if (tier && tier !== "200") {
    jobs.push(
      loadWords(tier)
        .then((words) => {
          data.pools = { ...data.pools, [tier]: words };
        })
        .catch(() => {
          toast("That word list could not be loaded. Using the top 200 words for now.", "error");
        }),
    );
  }
  if (needs.stats) {
    jobs.push(
      Promise.all([getKeyStats(layout), getPairStats(layout)]).then(([keys, pairs]) => {
        data.keyStats = keys;
        data.pairStats = pairs;
      }),
    );
  }
  if (needs.missed) {
    jobs.push(
      getMissedWords(MISSED_LIMIT * 2).then((rows) => {
        data.missed = rows.map((r) => ({ word: r.word, count: r.count }));
      }),
    );
  }
  if (needs.quotes) {
    jobs.push(
      import("@/content/quotes.json")
        .then((file) => {
          data.quotes = file.default as Quote[];
        })
        .catch(() => {
          toast("The quotes could not be loaded. Try another mode for now.", "error");
        }),
    );
  }
  if (needs.average) {
    jobs.push(
      recentResults().then((rows) => {
        data.averageWpm = usualWpm(rows);
      }),
    );
  }
  if (needs.best) {
    jobs.push(
      db()
        .results.where("mode")
        .equals(resultModeId(modeId))
        .toArray()
        .then((rows) => {
          data.bestWpm = bestWpm(rows, match);
        }),
    );
  }

  // Storage that cannot be read (private windows, a full disk) leaves the defaults in place.
  await Promise.all(jobs.map((job) => job.catch(() => {})));
  return data;
}

/**
 * Loads what a mode needs. `ready` turns true once the data for these needs
 * has arrived. Bumping `version` reads it again after a run has changed it;
 * `ready` is false until the fresh data is in, so the next run never starts
 * from stale numbers.
 */
export function usePracticeData(input: {
  modeId: string;
  needs: Needs;
  options: Options;
  layout: string;
  /** False until settings and options have been read from the browser. */
  enabled: boolean;
  version: number;
}): { ready: boolean; data: PracticeData } {
  const { modeId, layout, enabled, version } = input;
  // The needs object is new on every render; its JSON says when it has really changed.
  const needsJson = JSON.stringify(input.needs);
  // A personal best is only comparable between runs of the same length.
  const words = Number(input.options.words);
  const matchKey = input.needs.best && Number.isFinite(words) ? String(words) : "";
  const needsKey = `${modeId}|${layout}|${needsJson}|${matchKey}`;
  const [loaded, setLoaded] = useState<{ key: string; version: number; data: PracticeData } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const key = `${modeId}|${layout}|${needsJson}|${matchKey}`;
    load(modeId, JSON.parse(needsJson) as Needs, layout, matchKey ? { words: Number(matchKey) } : {})
      .then((data) => {
        if (live) setLoaded({ key, version, data });
      })
      .catch(() => {
        if (live) setLoaded({ key, version, data: NO_DATA });
      });
    return () => {
      live = false;
    };
  }, [enabled, modeId, layout, needsJson, matchKey, version]);

  const ready = enabled && loaded?.key === needsKey && loaded.version === version;
  return { ready, data: ready && loaded ? loaded.data : NO_DATA };
}
