"use client";

/**
 * What is stored about a learner's Vim, for the pages that show it. While a page is
 * prerendered and until everything has loaded, both hooks say what is true for
 * somebody new, with `ready` false.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { lightsOf, vimSkill } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { planVimReviews, type VimReviewPlan } from "@/engine/vimReview";
import { isLearned } from "@/engine/vimSkill";
import { useSyncStatus } from "@/features/sync/status";
import { useHydrated } from "@/lib/useHydrated";
import { localDay } from "@/store/db";
import { useProgress, type UnitProgress } from "@/store/progress";
import { NO_NOTES, readVim, useVimWrites, type VimNotes } from "./read";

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
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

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
  /** Units in the course. */
  total: number;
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
    return {
      started: own.length > 0,
      units: Object.fromEntries(own.map((u) => [u.id, saved[u.id]])),
      completed,
      total: VIM_UNITS.length,
      examPassed: own.some((u) => u.kind === "exam" && saved[u.id].checkPassed),
    };
  }, [saved]);
  return { ...view, ready };
}
