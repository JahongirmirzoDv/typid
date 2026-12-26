"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeStorage } from "./storage";

/** How the learner described themselves on the first visit. */
export type Profile = "new" | "relearner" | "experienced";

export interface UnitProgress {
  stars: 0 | 1 | 2 | 3;
  /** True once the unit's key check (or final quiz) has been passed. */
  checkPassed: boolean;
  bestAccuracy: number;
  bestWpm: number;
  attempts: number;
  /** When the unit first counted as learned; null until its check is passed. */
  completedAt: number | null;
}

export interface LessonProgress {
  done: boolean;
  accuracy: number;
  wpm: number;
  at: number;
}

export interface StreakState {
  current: number;
  best: number;
  /** Last local day ("YYYY-MM-DD") with practice. */
  lastDay: string | null;
  /** Missed days the streak can still survive. */
  freezes: number;
}

export interface Progress {
  profile: Profile | null;
  onboardedAt: number | null;
  /** Speed measured by the placement test, if it was taken. */
  placementWpm: number | null;
  /** By unit id. */
  units: Record<string, UnitProgress>;
  /** By lesson id. */
  lessons: Record<string, LessonProgress>;
  xp: number;
  streak: StreakState;
  /** Badge id -> when it was earned. */
  badges: Record<string, number>;
  firstSeenAt: number | null;
  lastBackupAt: number | null;
  /** The name printed on the certificate. */
  certificateName: string;
}

export const DEFAULT_PROGRESS: Progress = {
  profile: null,
  onboardedAt: null,
  placementWpm: null,
  units: {},
  lessons: {},
  xp: 0,
  streak: { current: 0, best: 0, lastDay: null, freezes: 0 },
  badges: {},
  firstSeenAt: null,
  lastBackupAt: null,
  certificateName: "",
};

export interface UnitResult {
  stars: 0 | 1 | 2 | 3;
  checkPassed: boolean;
  accuracy: number;
  wpm: number;
  at: number;
}

/** Folds one attempt into a unit's progress. Nothing a learner earned is ever taken away. */
export function mergeUnit(prev: UnitProgress | undefined, r: UnitResult): UnitProgress {
  const checkPassed = (prev?.checkPassed ?? false) || r.checkPassed;
  return {
    stars: Math.max(prev?.stars ?? 0, r.stars) as UnitProgress["stars"],
    checkPassed,
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, r.accuracy),
    bestWpm: Math.max(prev?.bestWpm ?? 0, r.wpm),
    attempts: (prev?.attempts ?? 0) + 1,
    completedAt: prev?.completedAt ?? (checkPassed ? r.at : null),
  };
}

/** Folds one attempt into a lesson's progress, keeping its best accuracy and speed. */
export function mergeLesson(
  prev: LessonProgress | undefined,
  r: { accuracy: number; wpm: number; at: number },
): LessonProgress {
  return {
    done: true,
    accuracy: Math.max(prev?.accuracy ?? 0, r.accuracy),
    wpm: Math.max(prev?.wpm ?? 0, r.wpm),
    at: r.at,
  };
}

const PROFILES: readonly Profile[] = ["new", "relearner", "experienced"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Keeps only known keys of the right shape and fills the rest from a fresh start. */
export function sanitizeProgress(input: unknown): Progress {
  const src = isRecord(input) ? input : {};
  const num = (v: unknown, fallback: number | null) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
  const streak = isRecord(src.streak) ? src.streak : {};
  return {
    profile: PROFILES.includes(src.profile as Profile) ? (src.profile as Profile) : null,
    onboardedAt: num(src.onboardedAt, null),
    placementWpm: num(src.placementWpm, null),
    units: isRecord(src.units) ? (src.units as Progress["units"]) : {},
    lessons: isRecord(src.lessons) ? (src.lessons as Progress["lessons"]) : {},
    xp: num(src.xp, 0) ?? 0,
    streak: {
      current: num(streak.current, 0) ?? 0,
      best: num(streak.best, 0) ?? 0,
      lastDay: typeof streak.lastDay === "string" ? streak.lastDay : null,
      freezes: num(streak.freezes, 0) ?? 0,
    },
    badges: isRecord(src.badges) ? (src.badges as Progress["badges"]) : {},
    firstSeenAt: num(src.firstSeenAt, null),
    lastBackupAt: num(src.lastBackupAt, null),
    certificateName: typeof src.certificateName === "string" ? src.certificateName : "",
  };
}

interface ProgressStore extends Progress {
  /** True once saved progress has been loaded from the browser. */
  hydrated: boolean;
  setProfile(profile: Profile, at: number, placementWpm?: number | null): void;
  recordLesson(id: string, r: { accuracy: number; wpm: number; at: number }): void;
  recordUnit(id: string, r: UnitResult): void;
  addXp(amount: number): void;
  setStreak(streak: StreakState): void;
  earnBadge(id: string, at: number): void;
  patch(values: Partial<Progress>): void;
  /** Replaces everything, e.g. from an imported backup. */
  replace(next: unknown): void;
  reset(): void;
}

export const PROGRESS_KEY = "typid.progress";
export const PROGRESS_VERSION = 1;

export const useProgress = create<ProgressStore>()(
  persist(
    (set) => ({
      ...DEFAULT_PROGRESS,
      hydrated: false,
      setProfile: (profile, at, placementWpm = null) => set({ profile, onboardedAt: at, placementWpm }),
      recordLesson: (id, r) => set((s) => ({ lessons: { ...s.lessons, [id]: mergeLesson(s.lessons[id], r) } })),
      recordUnit: (id, r) => set((s) => ({ units: { ...s.units, [id]: mergeUnit(s.units[id], r) } })),
      addXp: (amount) => set((s) => ({ xp: Math.max(0, s.xp + amount) })),
      setStreak: (streak) => set({ streak }),
      earnBadge: (id, at) => set((s) => (s.badges[id] ? s : { badges: { ...s.badges, [id]: at } })),
      patch: (values) => set(values),
      replace: (next) => set(sanitizeProgress(next)),
      reset: () => set({ ...DEFAULT_PROGRESS }),
    }),
    {
      name: PROGRESS_KEY,
      version: PROGRESS_VERSION,
      storage: createJSONStorage(() => safeStorage()),
      // Rehydrated by <StoreHydrator/> after mount; see settings.ts.
      skipHydration: true,
      migrate: (persisted) => sanitizeProgress(persisted) as ProgressStore,
      // `hydrated` is set here, inside the load itself, rather than with a
      // setState afterwards: any setState writes to storage, and a write during
      // a load echoes stale data to other tabs and reverts their newer changes.
      merge: (persisted, current) => ({ ...current, ...sanitizeProgress(persisted), hydrated: true }),
      partialize: (s) => {
        const data: Record<string, unknown> = {};
        for (const key of Object.keys(DEFAULT_PROGRESS)) data[key] = (s as unknown as Record<string, unknown>)[key];
        return data as unknown as ProgressStore;
      },
    },
  ),
);

/** Read progress outside React. */
export const getProgress = (): Progress => useProgress.getState();
