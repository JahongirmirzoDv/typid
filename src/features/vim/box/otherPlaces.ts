"use client";

import { useSyncExternalStore } from "react";
import { getSettings, useSettings } from "@/store/settings";

const NONE: ReadonlySet<string> = new Set();

/**
 * Characters that the learner's keyboard has on another key than the layout in the settings: a German keyboard has " on
 * the 2. Known only from what was pressed, and kept while the site is open. They say nothing about another layout, which
 * may be the very one that fits, so the layout they were seen with is kept with them.
 */
let seen: { layout: string; places: ReadonlySet<string> } = { layout: "", places: NONE };
const listeners = new Set<() => void>();

export function noteOtherPlace(char: string): void {
  const ch = char.toLowerCase();
  const { layout } = getSettings();
  const places = seen.layout === layout ? seen.places : NONE;
  if (places.has(ch)) return;
  seen = { layout, places: new Set([...places, ch]) };
  for (const listener of listeners) listener();
}

/** For tests. */
export function forgetOtherPlaces(): void {
  seen = { layout: "", places: NONE };
}

export function useOtherPlaces(): ReadonlySet<string> {
  const layout = useSettings((s) => s.layout);
  const now = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => seen,
    () => seen,
  );
  return now.layout === layout ? now.places : NONE;
}
