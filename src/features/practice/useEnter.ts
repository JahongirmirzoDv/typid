"use client";

import { useEffect, useRef } from "react";
import { useUi } from "@/store/ui";

/** Keys pressed this soon after a screen appears are the tail of the typing, not a choice. */
const GRACE_MS = 500;

/**
 * Calls `onEnter` when Enter is pressed anywhere on the page while `active`,
 * for "press Enter for the next one" screens. Enter on a button, link or field
 * keeps its own meaning, and so does Enter while a dialog or the command
 * palette is open.
 */
export function useEnterKey(onEnter: () => void, active = true): void {
  const latest = useRef(onEnter);
  useEffect(() => {
    latest.current = onEnter;
  });

  useEffect(() => {
    if (!active) return;
    const shownAt = performance.now();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (performance.now() - shownAt < GRACE_MS) return;
      if (useUi.getState().paletteOpen || document.querySelector("dialog[open]")) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select, summary")) return;
      e.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active]);
}

/** The window event the command palette's "Restart" sends. */
export const RESTART_EVENT = "typid:restart";

/** Calls `onRestart` whenever the page is asked to restart (the command palette's "Restart"). */
export function useRestartEvent(onRestart: () => void): void {
  const latest = useRef(onRestart);
  useEffect(() => {
    latest.current = onRestart;
  });
  useEffect(() => {
    const handler = () => latest.current();
    window.addEventListener(RESTART_EVENT, handler);
    return () => window.removeEventListener(RESTART_EVENT, handler);
  }, []);
}
