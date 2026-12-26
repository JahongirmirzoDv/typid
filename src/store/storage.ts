import type { StateStorage } from "zustand/middleware";

// Shared by every safeStorage: settings and progress each make their own.
let fellBack = false;
const listeners = new Set<() => void>();

function noteFallback(): void {
  if (fellBack) return;
  fellBack = true;
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A listener's trouble must not stop the write that is falling back.
    }
  }
}

/**
 * True once a write in this visit could not reach localStorage and was kept
 * in memory instead: what the learner does now is gone when the page closes.
 */
export function storageFellBack(): boolean {
  return fellBack;
}

/**
 * Calls `listener` the first time a write falls back to memory. Returns a
 * function that stops listening. With `storageFellBack` this is the pair
 * React's `useSyncExternalStore` takes.
 */
export function onStorageFallback(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/**
 * localStorage that never throws. Private browsing, blocked site data or a
 * full disk can make localStorage missing or read-only; the site must keep
 * working for the visit, so writes then fall back to memory. The first time
 * that happens is recorded, so the learner can be told (`storageFellBack`).
 */
export function safeStorage(): StateStorage {
  const memory = new Map<string, string>();
  const real = (): Storage | null => {
    try {
      return typeof localStorage === "undefined" || !localStorage ? null : localStorage;
    } catch {
      return null;
    }
  };
  return {
    getItem: (key) => {
      if (memory.has(key)) return memory.get(key)!;
      try {
        return real()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      try {
        const store = real();
        if (!store) throw new Error("no localStorage");
        store.setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, value);
        noteFallback();
      }
    },
    removeItem: (key) => {
      memory.delete(key);
      try {
        real()?.removeItem(key);
      } catch {
        // Nothing to remove.
      }
    },
  };
}
