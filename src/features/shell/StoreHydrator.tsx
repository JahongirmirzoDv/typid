"use client";

import { useEffect } from "react";
import { applyLook } from "@/features/settings/theme";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";

/**
 * Loads saved settings after the first paint and keeps the document's look in
 * step with them. Rendered once, in the root layout.
 */
export function StoreHydrator() {
  useEffect(() => {
    void useSettings.persist.rehydrate();
    void useProgress.persist.rehydrate();
    applyLook(useSettings.getState());
    const stop = useSettings.subscribe((s) => applyLook(s));

    // Another tab changed the settings: pick them up here too.
    const onStorage = (e: StorageEvent) => {
      if (e.key === useSettings.persist.getOptions().name) void useSettings.persist.rehydrate();
      if (e.key === useProgress.persist.getOptions().name) void useProgress.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);

    // Moving the mouse means the learner wants the interface back.
    let last: { x: number; y: number } | null = null;
    const onMove = (e: MouseEvent) => {
      if (!useUi.getState().typing) return;
      if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) > 6) useUi.getState().setTyping(false);
      last = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("mousemove", onMove);

    return () => {
      stop();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);
  return null;
}
