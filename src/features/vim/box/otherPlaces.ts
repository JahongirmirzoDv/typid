"use client";

import { useSyncExternalStore } from "react";

/**
 * Characters that the learner's keyboard has on another key than the layout in the settings: a German keyboard has " on
 * the 2. Known only from what was pressed, and kept while the site is open.
 */
let places: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

export function noteOtherPlace(char: string): void {
  const ch = char.toLowerCase();
  if (places.has(ch)) return;
  places = new Set([...places, ch]);
  for (const listener of listeners) listener();
}

/** For tests. */
export function forgetOtherPlaces(): void {
  places = new Set();
}

export function useOtherPlaces(): ReadonlySet<string> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => places,
    () => places,
  );
}
