"use client";

import { ArrowRight, GraduationCap, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { useProgress } from "@/store/progress";
import { useCourseOutline } from "./course";
import { hasCourseProgress, learnBanner, type LearnBanner as Banner } from "./banner";
import { CALM } from "./Tip";

const DISMISS_KEY = "typid.test.bannerDismissed";

// "Dismissed for this visit" lives in sessionStorage, with a variable as a
// fallback for browsers that block it. Read through useSyncExternalStore so
// the prerendered page (never dismissed) and the first client render agree.
let dismissedInMemory = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isDismissed(): boolean {
  if (dismissedInMemory) return true;
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function dismiss(): void {
  dismissedInMemory = true;
  try {
    window.sessionStorage.setItem(DISMISS_KEY, "1");
  } catch {
    // Storage is blocked: the variable above still hides it until the page is reloaded.
  }
  listeners.forEach((l) => l());
}

/**
 * The slim line above the test. A visitor with no course progress is invited
 * to start learning, or to practise if they said that they type already; a
 * learner mid-course gets a link to today's session.
 * It steps back while typing and can be closed for the rest of the visit.
 *
 * The prerendered page holds the new-visitor line, kept invisible until the
 * saved progress has been read, so a returning learner never sees it flash.
 */
export function LearnBanner() {
  const loaded = useProgress((s) => s.hydrated);
  const units = useProgress((s) => s.units);
  const lessons = useProgress((s) => s.lessons);
  const profile = useProgress((s) => s.profile);
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => false);

  const started = loaded && hasCourseProgress({ units, lessons });
  const course = useCourseOutline(started && !dismissed);

  const banner = useMemo<Banner | null>(() => {
    if (!started) return learnBanner({ started: false, profile, units: [], nextId: null });
    if (!course) return null;
    const done = new Set(
      Object.entries(units)
        .filter(([, u]) => u.checkPassed)
        .map(([id]) => id),
    );
    return learnBanner({ started: true, profile, units: course.units, nextId: course.nextId(done, profile) });
  }, [started, course, units, profile]);

  const visible = loaded && !dismissed && banner !== null;
  const Icon = banner?.kind === "start" ? GraduationCap : ArrowRight;

  return (
    <div className="fade-while-typing flex min-h-9 justify-center">
      {banner && !dismissed && (
        <div
          className={`flex max-w-full items-center gap-1 rounded-theme bg-surface py-1 pl-3 pr-1 text-sm transition-opacity ${CALM} ${
            visible ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          aria-hidden={!visible}
        >
          <Link href={banner.href} tabIndex={visible ? undefined : -1} className="flex min-w-0 items-center gap-2 rounded text-text hover:text-main">
            <Icon aria-hidden size={16} className="shrink-0 text-main" />
            <span className="min-w-0">{banner.text}</span>
          </Link>
          <button
            type="button"
            onClick={dismiss}
            tabIndex={visible ? undefined : -1}
            aria-label="Hide this message for now"
            className="ml-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-sub hover:bg-surface-2 hover:text-text"
          >
            <X aria-hidden size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
