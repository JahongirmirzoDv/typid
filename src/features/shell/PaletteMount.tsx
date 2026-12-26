"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { isDialogOpen, isWritingField, paletteShortcut } from "@/features/palette/shortcut";
import { useUi } from "@/store/ui";

const loadPalette = () => import("@/features/palette/Palette").then((m) => m.Palette);

// The palette is fetched the first time it is wanted (or when the page has
// been idle for a moment), so pages do not pay for it up front.
const Palette = dynamic(loadPalette, { ssr: false });

/**
 * Mounts the command palette and its two shortcuts: Esc, and Ctrl+Shift+P
 * (Cmd+Shift+P on a Mac). Rendered once, in the root layout. Whether the
 * palette is open lives in `useUi().paletteOpen`, so anything else can open
 * it with `useUi.getState().setPaletteOpen(true)`.
 */
export function PaletteMount() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  // Once opened it stays mounted, closed, so it can hand focus back properly.
  const [wanted, setWanted] = useState(false);
  if (open && !wanted) setWanted(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const ui = useUi.getState();
      const verdict = paletteShortcut(e, {
        paletteOpen: ui.paletteOpen,
        dialogOpen: isDialogOpen(document),
        inTextField: isWritingField(document.activeElement),
      });
      if (verdict === null) return;

      if (e.key !== "Escape") {
        // Ctrl+Shift+P is ours: keep the browser's own use of it (printing) away.
        e.preventDefault();
        ui.setPaletteOpen(verdict === "open");
        return;
      }

      // Esc may belong to something else on the page: a lesson that teaches
      // the Esc key, a box that Esc leaves. Those say so by cancelling the
      // event, possibly in a listener that runs after this one, so the
      // decision waits until every listener has had its turn.
      window.setTimeout(() => {
        if (!e.defaultPrevented && !isDialogOpen(document)) useUi.getState().setPaletteOpen(true);
      }, 0);
    };
    window.addEventListener("keydown", onKeyDown);

    const warm = window.setTimeout(() => void loadPalette().catch(() => {}), 3000);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(warm);
    };
  }, []);

  if (!wanted) return null;
  return <Palette open={open} onClose={() => setOpen(false)} />;
}
