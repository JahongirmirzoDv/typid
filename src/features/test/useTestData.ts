"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { WORDS_200, loadWords } from "@/content/words";
import { useSettings, type WordTierId } from "@/store/settings";
import { toast } from "@/ui";
import type { Quote } from "./build";

function onSettingsLoaded(listener: () => void): () => void {
  return useSettings.persist.onFinishHydration(listener);
}

/**
 * True once the saved settings have been read from the browser. Until then
 * the test would be built from the defaults and thrown away a moment later.
 */
export function useSettingsReady(): boolean {
  return useSyncExternalStore(
    onSettingsLoaded,
    () => useSettings.persist.hasHydrated(),
    () => false,
  );
}

/**
 * The words of a tier, or `null` while a larger tier is being fetched.
 * The 200 tier ships with the page; if a bigger one cannot be fetched (the
 * site is offline and it was never loaded) the test falls back to it.
 */
export function useWordPool(tier: WordTierId | null): readonly string[] | null {
  const [loaded, setLoaded] = useState<{ tier: WordTierId; words: readonly string[] } | null>(null);

  useEffect(() => {
    if (tier === null || tier === "200") return;
    let live = true;
    loadWords(tier)
      .then((words) => {
        if (live) setLoaded({ tier, words });
      })
      .catch(() => {
        if (!live) return;
        setLoaded({ tier, words: WORDS_200 });
        toast("That word list could not be loaded. Using the top 200 words for now.", "error");
      });
    return () => {
      live = false;
    };
  }, [tier]);

  if (tier === null) return null;
  if (tier === "200") return WORDS_200;
  return loaded?.tier === tier ? loaded.words : null;
}

/**
 * The quotes, fetched as their own chunk the first time quote mode is chosen.
 * `null` until they arrive; an empty list if they cannot be fetched.
 */
export function useQuotes(wanted: boolean): readonly Quote[] | null {
  const [quotes, setQuotes] = useState<readonly Quote[] | null>(null);

  useEffect(() => {
    if (!wanted || quotes) return;
    let live = true;
    import("@/content/quotes.json")
      .then((file) => {
        if (live) setQuotes(file.default as Quote[]);
      })
      .catch(() => {
        if (!live) return;
        setQuotes([]);
        toast("The quotes could not be loaded. Try another mode for now.", "error");
      });
    return () => {
      live = false;
    };
  }, [wanted, quotes]);

  return quotes;
}
