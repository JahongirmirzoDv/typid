"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useHydrated } from "@/lib/useHydrated";
import { localDay } from "@/store/db";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { statusView, type StatusView } from "./statusText";
import { loadToday, useToday } from "./today";

/**
 * Keeps today's practice time fresh: read when the component appears, when
 * the tab comes back into view, and when midnight passes with the page open.
 * Runs finished on this page update it directly (see `award.ts`).
 */
export function useTodaySync(): void {
  useEffect(() => {
    const refresh = () => void loadToday(Date.now());
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      if (useToday.getState().day !== localDay(Date.now())) refresh();
    }, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, []);
}

/**
 * Looks for badges earned outside a typing run: after saved progress loads,
 * when a unit is completed, and when the learner moves to another page (a
 * recall round or a game may just have ended). The badge rules are fetched
 * only then, so they stay out of the first download.
 */
export function useBadgeSync(): void {
  const ready = useProgress((s) => s.hydrated);
  const units = useProgress((s) => s.units);
  const pathname = usePathname();
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      import("./award").then((m) => m.syncBadges()).catch(() => undefined);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [ready, units, pathname]);
}

/**
 * The learner's streak, daily goal and level, in numbers and words.
 * `null` until saved progress and today's practice time have loaded, so
 * nothing stored is shown in the prerendered page.
 */
export function useStatus(): StatusView | null {
  const hydrated = useHydrated();
  const ready = useProgress((s) => s.hydrated);
  const streak = useProgress((s) => s.streak);
  const xp = useProgress((s) => s.xp);
  const goalMinutes = useSettings((s) => s.dailyGoalMinutes);
  const day = useToday((s) => s.day);
  const activeMs = useToday((s) => s.activeMs);
  if (!hydrated || !ready || day === null) return null;
  return statusView({ streak, today: day, activeMs, goalMinutes, xp });
}
