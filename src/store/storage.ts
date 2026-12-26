import type { StateStorage } from "zustand/middleware";

/**
 * localStorage that never throws. Private browsing, blocked site data or a
 * full disk can make localStorage missing or read-only; the site must keep
 * working for the visit, so writes then fall back to memory.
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
