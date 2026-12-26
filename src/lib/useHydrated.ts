"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False while prerendering and during hydration, true afterwards.
 * Components that read localStorage or IndexedDB render their stored state
 * only once this is true, so the static HTML always matches the first paint.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
