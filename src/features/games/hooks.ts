"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { WORDS_200, loadWords, type WordTier } from "@/content/words";
import { knownKeys } from "@/features/learn/useCourse";
import { useSyncStatus } from "@/features/sync/status";
import type { ScoreRow } from "@/store/db";
import { useProgress, type Progress } from "@/store/progress";
import { allowedFrom, type Allowed } from "./allowed";
import type { GameSlug } from "./catalog";
import { GameEngine, type BaseState, type GameDef, type OnOver, type Phase } from "./engine";
import { loadBoard } from "./scores";

/**
 * The keys the course has taught, or `null` when that cannot be worked out.
 * With `null` the games fall back to every letter.
 */
function taughtKeys(units: Progress["units"]): string[] | null {
  try {
    return knownKeys(units);
  } catch {
    return null;
  }
}

/** Stands for "the taught keys could not be worked out". No key list can look like it: Enter is never taught. */
const UNKNOWN = "\n";

/**
 * The characters the games may use for this learner: only the taught keys
 * while they are still on the letter stages of the course, everything they
 * know after that. `null` until saved progress has loaded, so a beginner is
 * never shown keys they have not met.
 *
 * The result only changes when the taught keys do. Progress is saved (and read
 * again when another tab saves it) far more often than that, and a game in
 * progress must not be restarted by it.
 */
export function useAllowed(): Allowed | null {
  const ready = useProgress((s) => s.hydrated);
  const units = useProgress((s) => s.units);
  // Taught keys are single characters, so one string holds them all.
  const taught = ready ? (taughtKeys(units)?.join("") ?? UNKNOWN) : null;
  return useMemo(() => (taught === null ? null : allowedFrom(taught === UNKNOWN ? null : [...taught])), [taught]);
}

/** A sentence for the start screen when the games keep to the learner's keys, otherwise `null`. */
export function allowedNote(allowed: Allowed | null): string | null {
  if (!allowed || !allowed.learning) return null;
  const n = allowed.letters.length;
  return `This game uses the ${n} ${n === 1 ? "letter" : "letters"} you have learned so far.`;
}

/**
 * A word list for the games, or `null` while it loads. The larger lists are
 * separate files; if one cannot be fetched (offline and never loaded) the
 * built-in top 200 words stand in.
 */
export function useWords(tier: WordTier = "5k"): readonly string[] | null {
  const [loaded, setLoaded] = useState<{ tier: WordTier; words: readonly string[] } | null>(null);

  useEffect(() => {
    if (tier === "200") return;
    let live = true;
    loadWords(tier)
      .then((words) => {
        if (live) setLoaded({ tier, words });
      })
      .catch(() => {
        if (live) setLoaded({ tier, words: WORDS_200 });
      });
    return () => {
      live = false;
    };
  }, [tier]);

  if (tier === "200") return WORDS_200;
  return loaded?.tier === tier ? loaded.words : null;
}

/** An engine for one game screen, and the phase it is in. The engine lives as long as the screen. */
export function useEngine<S extends BaseState>(def: GameDef<S> | null, onOver: OnOver<S>): { engine: GameEngine<S>; phase: Phase } {
  const [engine] = useState(() => new GameEngine<S>());
  const phase = useSyncExternalStore(engine.subscribe, engine.getPhase, () => "start" as Phase);

  useEffect(() => {
    engine.setDef(def);
  }, [engine, def]);

  useEffect(() => {
    engine.setOnOver(onOver);
  });

  useEffect(() => () => engine.destroy(), [engine]);

  return { engine, phase };
}

/**
 * A game's top five, read from the browser's database after the page has
 * loaded. `null` until the first read; an empty list when the game was never
 * played or the database cannot be read. Read again when `version` changes, and
 * when syncing brought something in.
 */
export function useBoard(slug: GameSlug, board?: string, version = 0): ScoreRow[] | null {
  const [loaded, setLoaded] = useState<{ of: string; rows: ScoreRow[] } | null>(null);
  const of = `${slug}|${board ?? ""}`;
  const arrived = useSyncStatus((s) => s.arrived);

  useEffect(() => {
    let live = true;
    loadBoard(slug, board)
      .then((rows) => {
        if (live) setLoaded({ of, rows });
      })
      .catch(() => {
        if (live) setLoaded({ of, rows: [] });
      });
    return () => {
      live = false;
    };
  }, [slug, board, of, version, arrived]);

  return loaded?.of === of ? loaded.rows : null;
}

/** A phone's on-screen keyboard is taken to be open when it hides at least this much of the page. */
const KEYBOARD_MIN_PX = 120;

function subscribeViewport(onChange: () => void): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  vv.addEventListener("resize", onChange);
  return () => vv.removeEventListener("resize", onChange);
}

function visibleHeight(): number | null {
  const vv = window.visualViewport;
  if (!vv) return null;
  return window.innerHeight - vv.height >= KEYBOARD_MIN_PX ? Math.round(vv.height) : null;
}

/**
 * The height of the page still visible above a phone's on-screen keyboard, or
 * `null` when no keyboard covers the page. A game uses it to stay in view
 * while it is being typed into.
 */
export function useVisibleHeight(): number | null {
  return useSyncExternalStore(subscribeViewport, visibleHeight, () => null);
}
