"use client";

import { useCallback, useMemo, useState } from "react";
import type { TypingSession } from "@/engine/session";

/**
 * Owns the session for a typing screen. `make` builds a fresh session; it runs
 * again whenever `key` changes or `restart()` is called.
 */
export function useRun(make: (attempt: number) => TypingSession, key: string): {
  session: TypingSession;
  /** Counts restarts; handy as a React key for things that should reset with the run. */
  attempt: number;
  restart(): void;
} {
  const [attempt, setAttempt] = useState(0);
  // `make` is intentionally not a dependency: callers pass a new closure every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const session = useMemo(() => make(attempt), [key, attempt]);
  const restart = useCallback(() => setAttempt((n) => n + 1), []);
  return { session, attempt, restart };
}
