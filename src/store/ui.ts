"use client";

import { create } from "zustand";

/** Short-lived interface state. Nothing here is saved. */
interface UiStore {
  /** True while someone is actively typing; the rest of the page steps back. */
  typing: boolean;
  paletteOpen: boolean;
  setTyping(on: boolean): void;
  setPaletteOpen(open: boolean): void;
}

export const useUi = create<UiStore>((set, get) => ({
  typing: false,
  paletteOpen: false,
  setTyping: (on) => {
    if (get().typing === on) return;
    set({ typing: on });
    if (typeof document !== "undefined") document.documentElement.dataset.typing = on ? "true" : "false";
  },
  setPaletteOpen: (open) => set({ paletteOpen: open }),
}));
