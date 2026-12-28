"use client";

/**
 * What is stored about a learner's Vim, for the pages that show it. While a page is
 * prerendered and until everything has loaded, both hooks say what is true for
 * somebody new, with `ready` false.
 */
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import { lightsOf, vimSkill } from "@/content/vim/skills";
import type { VimUnitMeta } from "@/content/vim/types";
import { VIM_UNITS, unitsFor } from "@/content/vim/units";
import { planVimReviews, type VimReviewPlan } from "@/engine/vimReview";
import { isLearned } from "@/engine/vimSkill";
import { useSyncStatus } from "@/features/sync/status";
import { useHydrated } from "@/lib/useHydrated";
import { endOfDay, localDay } from "@/store/db";
import { useProgress, type UnitProgress } from "@/store/progress";
import { NO_NOTES, readVim, useVimWrites, type VimNotes } from "./read";
import { useLeftRounds } from "./useLeftRounds";

export interface VimKnowledgeView {
  /** False until the notes have been read. */
  ready: boolean;
  notes: VimNotes;
  /** The commands that were met. */
  met: ReadonlySet<string>;
  /** The commands with every light they can earn. */
  learned: ReadonlySet<string>;
  /** What to come back to today, as it was when the notes were read. */
  reviews: VimReviewPlan;
  /** Reads the notes again. Rarely needed: what is written here or arrives from another device is read by itself. */
  reload(): void;
}

type Loaded = Omit<VimKnowledgeView, "ready" | "reload">;

const NOTHING: Loaded = { notes: NO_NOTES, met: new Set(), learned: new Set(), reviews: { skills: [], welcomeBack: false } };

/** What the notes say at `now`. */
function viewOf(notes: VimNotes, now: number): Loaded {
  const all = Object.values(notes.skills).filter((k) => vimSkill(k.id) !== undefined);
  return {
    notes,
    met: new Set(all.map((k) => k.id)),
    learned: new Set(all.filter((k) => isLearned(k, lightsOf(vimSkill(k.id)!))).map((k) => k.id)),
    reviews: planVimReviews(all, { now, dayOf: localDay, levelOf: (id) => vimSkill(id)?.level }),
  };
}

/** Calls `look` when the learner comes back to the page, and when a new day begins: a window may stay in view all night. */
function useLook(look: () => void): void {
  const onLook = useEffectEvent(look);
  useEffect(() => {
    let timer = 0;
    const waitForMidnight = () => {
      timer = window.setTimeout(() => {
        onLook();
        waitForMidnight();
      }, endOfDay(Date.now()) - Date.now() + 1000);
    };
    const onBack = () => {
      if (!document.hidden) onLook();
    };
    waitForMidnight();
    document.addEventListener("visibilitychange", onBack);
    window.addEventListener("focus", onBack);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onBack);
      window.removeEventListener("focus", onBack);
    };
  }, []);
}

/** The learner's day, "YYYY-MM-DD", also on a page that was left open overnight. */
export function useToday(): string {
  const [day, setDay] = useState(() => localDay(Date.now()));
  useLook(() => setDay(localDay(Date.now())));
  return day;
}

/** The learner's notes about Vim. The last ones stay on screen while they are read again. */
export function useVimKnowledge(): VimKnowledgeView {
  const hydrated = useHydrated();
  const arrived = useSyncStatus((s) => s.arrived);
  const writes = useVimWrites((s) => s.count);
  const [reads, setReads] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const reload = useCallback(() => setReads((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    readVim()
      .then((notes) => live && setLoaded(viewOf(notes, Date.now())))
      // Nothing can be read (a private window, say): the pages work as for somebody new.
      .catch(() => live && setLoaded((old) => old ?? NOTHING));
    return () => {
      live = false;
    };
  }, [arrived, writes, reads]);

  // A page that was left open overnight has the reviews of yesterday.
  useLook(reload);

  // Another tab may have been closed since this page of the site was opened.
  useLeftRounds();

  const ready = hydrated && loaded !== null;
  return { ...(ready ? loaded : NOTHING), ready, reload };
}

export interface VimProgressView {
  /** False until saved progress has loaded. */
  ready: boolean;
  /** A unit was finished or tried. */
  started: boolean;
  /** Saved progress of the Vim units, by id. */
  units: Readonly<Record<string, UnitProgress>>;
  /** Units whose check was passed, in course order. */
  completed: ReadonlySet<string>;
  /** Units that count for this learner: those of the course, without the ones in `aside`. */
  total: number;
  /** Units that were put into the course behind this learner. To read if they like, never missing. */
  aside: readonly VimUnitMeta[];
  /** The exam is passed: the Vim certificate can be printed. */
  examPassed: boolean;
}

const NO_UNITS: Readonly<Record<string, UnitProgress>> = {};

/** The learner's place in the Vim course. */
export function useVimProgress(): VimProgressView {
  const hydrated = useHydrated();
  const loaded = useProgress((s) => s.hydrated);
  const stored = useProgress((s) => s.units);
  const ready = hydrated && loaded;
  const saved = ready ? stored : NO_UNITS;

  const view = useMemo(() => {
    const own = VIM_UNITS.filter((u) => saved[u.id] !== undefined);
    const completed = new Set(own.filter((u) => saved[u.id].checkPassed).map((u) => u.id));
    const counted = unitsFor(completed);
    return {
      started: own.length > 0,
      units: Object.fromEntries(own.map((u) => [u.id, saved[u.id]])),
      completed,
      total: counted.length,
      aside: VIM_UNITS.filter((u) => !counted.includes(u)),
      examPassed: own.some((u) => u.kind === "exam" && saved[u.id].checkPassed),
    };
  }, [saved]);
  return { ...view, ready };
}
