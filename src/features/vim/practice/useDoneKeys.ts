"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { isBusyElsewhere } from "../box/Screen";

/** Keys pressed this soon after an answer were still meant for it. */
export const GUARD_MS = 500;

/**
 * Keys for a screen that waits for a choice: Enter, and numbers. They work wherever the focus is, but on a control of the
 * page Enter keeps its own meaning. Keys that come too early, and those that are held down, are swallowed.
 */
export function useDoneKeys(actions: Readonly<Record<string, () => void>> | null, guardMs = GUARD_MS): void {
  const since = useRef(0);
  const active = actions !== null;
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!actions || isBusyElsewhere() || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    const typing = target?.closest("textarea:not(.vb-input), input, select") ?? null;
    if (typing) return;
    const onControl = target?.closest("button, a") ?? null;
    const early = performance.now() - since.current < guardMs;
    const action = e.key === "Enter" && onControl && !early ? undefined : actions[e.key];
    if (!action) {
      // The browser clicks a button again for every repeat of the key.
      if ((early || e.repeat) && onControl && (e.key === "Enter" || e.key === " ")) e.preventDefault();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (!early && !e.repeat) action();
  });
  useEffect(() => {
    if (!active) return;
    since.current = performance.now();
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen, true);
    return () => window.removeEventListener("keydown", listen, true);
  }, [active]);
}
