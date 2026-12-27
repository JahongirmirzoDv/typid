"use client";

import { create } from "zustand";

/** Short-lived interface state. Nothing here is saved. */
interface UiStore {
  /** True while someone is actively typing; the rest of the page steps back. */
  typing: boolean;
  /**
   * True while someone's hands are busy with a run or a timed answer, whatever
   * the focus mode setting says. It changes nothing on the page: work that can
   * wait, such as syncing, waits for it.
   */
  handsOn: boolean;
  paletteOpen: boolean;
  setTyping(on: boolean): void;
  setHandsOn(on: boolean): void;
  setPaletteOpen(open: boolean): void;
}

export const useUi = create<UiStore>((set, get) => ({
  typing: false,
  handsOn: false,
  paletteOpen: false,
  setHandsOn: (on) => {
    if (get().handsOn !== on) set({ handsOn: on });
  },
  setTyping: (on) => {
    if (get().typing === on) return;
    set({ typing: on });
    if (typeof document !== "undefined") document.documentElement.dataset.typing = on ? "true" : "false";
  },
  setPaletteOpen: (open) => set({ paletteOpen: open }),
}));
