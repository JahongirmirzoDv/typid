"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LayoutId } from "@/content/types";
import { DEFAULT_THEME_ID, type ThemeColors } from "@/content/themes";
import type { BackspaceRule, OnError } from "@/engine/types";
import { safeStorage } from "./storage";

export type FontId = "roboto-mono" | "jetbrains" | "fira" | "plex" | "source-code" | "atkinson" | "lexend";

/** Typing fonts on offer; `css` is the font-family value to apply. */
export const FONTS: readonly { id: FontId; name: string; css: string }[] = [
  { id: "roboto-mono", name: "Roboto Mono", css: "var(--font-roboto-mono)" },
  { id: "jetbrains", name: "JetBrains Mono", css: "var(--font-jetbrains)" },
  { id: "fira", name: "Fira Code", css: "var(--font-fira)" },
  { id: "plex", name: "IBM Plex Mono", css: "var(--font-plex)" },
  { id: "source-code", name: "Source Code Pro", css: "var(--font-source-code)" },
  { id: "atkinson", name: "Atkinson Hyperlegible Mono", css: "var(--font-atkinson)" },
  { id: "lexend", name: "Lexend Deca", css: "var(--font-lexend)" },
];

export type CaretStyle = "line" | "block" | "outline" | "underline";
export type SmoothCaret = "off" | "slow" | "medium" | "fast";
export const SMOOTH_CARET_MS: Record<SmoothCaret, number> = { off: 0, slow: 150, medium: 100, fast: 70 };

export type TestMode = "time" | "words" | "quote" | "zen" | "custom";
export type QuoteLength = "all" | "short" | "medium" | "long" | "epic";
export type WordTierId = "200" | "1k" | "5k" | "10k";

/** The typing test's last-used configuration. */
export interface TestConfig {
  mode: TestMode;
  seconds: number;
  words: number;
  quoteLength: QuoteLength;
  tier: WordTierId;
  punctuation: boolean;
  numbers: boolean;
}

export interface Settings {
  // Look
  theme: string;
  /** A learner-made palette; used when `theme` is "custom". */
  customTheme: ThemeColors | null;
  font: FontId;
  /** Typing text size in rem. */
  fontSize: number;
  caret: CaretStyle;
  smoothCaret: SmoothCaret;
  motion: "auto" | "reduce";

  // Sound
  sound: "off" | "click" | "soft" | "typewriter";
  volume: number;
  errorSound: boolean;
  /** Read teaching instructions aloud. */
  voice: boolean;

  // Behaviour in tests and practice
  onError: OnError;
  backspace: BackspaceRule;
  /** normal: nothing fails. expert: a wrong submitted word fails. master: any wrong key fails. */
  difficulty: "normal" | "expert" | "master";
  /** Hide mistakes while typing. */
  blind: boolean;
  /** What happens on a mistake inside course lessons. */
  lessonOnError: OnError;

  // What is shown while typing
  liveWpm: boolean;
  liveAccuracy: boolean;
  focusMode: boolean;
  /** On-screen keyboard in tests: hidden, shown, or shown with the next key lit. */
  testKeyboard: "off" | "on" | "next";
  showHands: boolean;

  // Keyboard
  layout: LayoutId;
  /** Type in `layout` on a keyboard the system still treats as QWERTY. */
  emulateLayout: boolean;
  shape: "ansi" | "iso";
  legends: "auto" | "mac" | "pc";
  /** Which index finger types the 6 key. */
  sixFinger: "right" | "left";

  // Goals
  targetWpm: number;
  dailyGoalMinutes: number;

  /** Show every practice mode even before the alphabet checkpoint. */
  showAllPractice: boolean;

  test: TestConfig;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: DEFAULT_THEME_ID,
  customTheme: null,
  font: "roboto-mono",
  fontSize: 1.75,
  caret: "line",
  smoothCaret: "medium",
  motion: "auto",

  sound: "off",
  volume: 0.5,
  errorSound: false,
  voice: false,

  onError: "continue",
  backspace: "free",
  difficulty: "normal",
  blind: false,
  lessonOnError: "stopLetter",

  liveWpm: true,
  liveAccuracy: true,
  focusMode: true,
  testKeyboard: "off",
  showHands: true,

  layout: "qwerty",
  emulateLayout: false,
  shape: "ansi",
  legends: "auto",
  sixFinger: "right",

  targetWpm: 30,
  dailyGoalMinutes: 10,

  showAllPractice: false,

  test: {
    mode: "time",
    seconds: 30,
    words: 25,
    quoteLength: "all",
    tier: "200",
    punctuation: false,
    numbers: false,
  },
};

interface SettingsStore extends Settings {
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  setTest(patch: Partial<TestConfig>): void;
  /** Replaces everything, e.g. from an imported backup. Unknown keys are dropped. */
  replace(next: Partial<Settings>): void;
  reset(): void;
}

export const SETTINGS_KEY = "typid.settings";
export const SETTINGS_VERSION = 1;

/** Keeps only known keys and fills the rest from the defaults. */
export function sanitizeSettings(input: unknown): Settings {
  const src = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const fallback = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key];
    const value = src[key];
    if (value === undefined) continue;
    if (key === "test") {
      out.test = { ...DEFAULT_SETTINGS.test, ...(value && typeof value === "object" ? value : {}) };
    } else if (key === "customTheme") {
      out.customTheme = value && typeof value === "object" ? value : null;
    } else if (typeof value === typeof fallback) {
      out[key] = value;
    }
  }
  return out as unknown as Settings;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => set({ [key]: value } as Partial<SettingsStore>),
      setTest: (patch) => set((s) => ({ test: { ...s.test, ...patch } })),
      replace: (next) => set(sanitizeSettings(next)),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: SETTINGS_KEY,
      version: SETTINGS_VERSION,
      storage: createJSONStorage(() => safeStorage()),
      // Rehydrated by <StoreHydrator/> after mount so the first client render
      // matches the prerendered HTML.
      skipHydration: true,
      migrate: (persisted) => sanitizeSettings(persisted) as SettingsStore,
      merge: (persisted, current) => ({ ...current, ...sanitizeSettings(persisted) }),
      partialize: (s) => {
        const data: Record<string, unknown> = {};
        for (const key of Object.keys(DEFAULT_SETTINGS)) data[key] = (s as unknown as Record<string, unknown>)[key];
        return data as unknown as SettingsStore;
      },
    },
  ),
);

/** Read settings outside React (event handlers, the typing surface). */
export const getSettings = (): Settings => useSettings.getState();
