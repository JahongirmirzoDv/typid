"use client";

import { useEffect } from "react";
import { applyLook } from "@/features/settings/theme";
import { useLeftRounds } from "@/features/vim/useLeftRounds";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { onStorageFallback, storageFellBack } from "@/store/storage";
import { useUi } from "@/store/ui";
import { toast } from "@/ui/toast";

/** Said once when the browser will not keep what the learner does. */
const NOT_KEPT =
  "Your progress cannot be saved in this browser right now. Private windows often block this. Open Typid in a normal window to keep it.";

// Once per visit, however often the effect below is set up again.
let toldNotKept = false;

function tellNotKept(): void {
  if (toldNotKept) return;
  toldNotKept = true;
  toast(NOT_KEPT, "error");
}

/**
 * Loads saved settings after the first paint and keeps the document's look in
 * step with them. Also tells the learner, once, when the browser refuses to
 * store their settings and progress, and saves practice whose page was closed
 * in the middle. Rendered once, in the root layout.
 */
export function StoreHydrator() {
  useLeftRounds();
  useEffect(() => {
    // Listening comes first, so a write that fails while loading is heard too.
    const stopFallback = onStorageFallback(tellNotKept);
    if (storageFellBack()) tellNotKept();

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
      stopFallback();
      stop();
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("mousemove", onMove);
    };
  }, []);
  return null;
}
