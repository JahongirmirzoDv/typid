"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { MAX_FREEZES, XP_LIMIT, dayDiff } from "@/engine/motivation";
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

/** The most a saved number can be. Anything above comes from a damaged or made-up copy. */
const MOST = {
  wpm: 1000,
  accuracy: 100,
  attempts: 1e6,
  /** A hundred years of days. */
  streak: 36_500,
  /** The last moment a browser can write as a date. */
  time: 8.64e15,
  /** Characters in the name on the certificate; its field takes 60. */
  name: 80,
} as const;

/** A number from 0 to `most`: a larger one is brought down to it. `fallback` for a negative one, or something that is not a number. */
function upTo<T>(most: number, v: unknown, fallback: T): number | T {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, most) : fallback;
}

/** A moment in epoch ms. One that is no date at all is not brought down but left out. */
function timeOf<T>(v: unknown, fallback: T): number | T {
  return typeof v === "number" && v >= 0 && v <= MOST.time ? v : fallback;
}

/** The entries of a saved map that `read` makes something of. */
function mapOf<T>(v: unknown, read: (value: unknown) => T | null): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isRecord(v)) return out;
  for (const [id, value] of Object.entries(v)) {
    // "__proto__", "constructor" and the like mean something to every object, and are no id of ours.
    if (id in Object.prototype) continue;
    const entry = read(value);
    if (entry !== null) out[id] = entry;
  }
  return out;
}

function unitOf(v: unknown): UnitProgress | null {
  if (!isRecord(v)) return null;
  return {
    stars: Math.floor(upTo(3, v.stars, 0)) as UnitProgress["stars"],
    checkPassed: v.checkPassed === true,
    bestAccuracy: upTo(MOST.accuracy, v.bestAccuracy, 0),
    bestWpm: upTo(MOST.wpm, v.bestWpm, 0),
    attempts: upTo(MOST.attempts, v.attempts, 0),
    completedAt: timeOf(v.completedAt, null),
  };
}

function lessonOf(v: unknown): LessonProgress | null {
  if (!isRecord(v)) return null;
  return {
    done: v.done === true,
    accuracy: upTo(MOST.accuracy, v.accuracy, 0),
    wpm: upTo(MOST.wpm, v.wpm, 0),
    at: timeOf(v.at, 0),
  };
}

/** The name, no longer than it may be, and not cut through the middle of a character. */
function nameOf(v: unknown): string {
  if (typeof v !== "string") return "";
  return v.length <= MOST.name ? v : v.slice(0, MOST.name).replace(/[\uD800-\uDBFF]$/, "");
}

/**
 * Makes saved progress safe to use, whatever it holds: it may come from an
 * older version, a backup file someone edited, or another device. Only known
 * keys of the right shape stay, and numbers only within what they can be. What
 * is missing is filled in as at a fresh start, so nothing else is lost by it.
 */
export function sanitizeProgress(input: unknown): Progress {
  const src = isRecord(input) ? input : {};
  const streak = isRecord(src.streak) ? src.streak : {};
  const { lastDay } = streak;
  return {
    profile: PROFILES.includes(src.profile as Profile) ? (src.profile as Profile) : null,
    onboardedAt: timeOf(src.onboardedAt, null),
    placementWpm: upTo(MOST.wpm, src.placementWpm, null),
    units: mapOf(src.units, unitOf),
    lessons: mapOf(src.lessons, lessonOf),
    xp: upTo(XP_LIMIT, src.xp, 0),
    streak: {
      current: upTo(MOST.streak, streak.current, 0),
      best: upTo(MOST.streak, streak.best, 0),
      // Something that is not a day is no number of days away from itself.
      lastDay: typeof lastDay === "string" && dayDiff(lastDay, lastDay) === 0 ? lastDay : null,
      freezes: upTo(MAX_FREEZES, streak.freezes, 0),
    },
    badges: mapOf(src.badges, (at) => timeOf(at, null)),
    firstSeenAt: timeOf(src.firstSeenAt, null),
    lastBackupAt: timeOf(src.lastBackupAt, null),
    certificateName: nameOf(src.certificateName),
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
