"use client";

import { create } from "zustand";
import { db, localDay } from "@/store/db";

/**
 * Today's practice time, kept in memory so the header can show the daily goal
 * without asking the database after every run. Nothing here is saved: the
 * saved record is the day's row in IndexedDB.
 */
interface TodayStore {
  /** The local day ("YYYY-MM-DD") the time belongs to; `null` until it has been read. */
  day: string | null;
  /** Time spent typing on that day, in milliseconds. */
  activeMs: number;
  set(day: string, activeMs: number): void;
}

export const useToday = create<TodayStore>((set) => ({
  day: null,
  activeMs: 0,
  set: (day, activeMs) => set({ day, activeMs }),
}));

/**
 * Reads the practice time of the day that `now` falls on. Call in an effect.
 * Never throws: if the database cannot be read the day starts at zero.
 */
export async function loadToday(now: number): Promise<void> {
  const day = localDay(now);
  try {
    const row = await db().days.get(day);
    useToday.getState().set(day, row?.activeMs ?? 0);
  } catch {
    if (useToday.getState().day !== day) useToday.getState().set(day, 0);
  }
}
