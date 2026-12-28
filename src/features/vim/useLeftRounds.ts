"use client";

import { useEffect } from "react";
import { useProgress } from "@/store/progress";
import { readRoundPlaces } from "./place";

/** Saves the rounds of Vim practice whose page was closed before their end. The code for it is loaded only when there is one. */
export function useLeftRounds(): void {
  // The points of a round are added to those that are stored, so they have to be there first.
  const stored = useProgress((s) => s.hydrated);
  useEffect(() => {
    if (!stored || readRoundPlaces().length === 0) return;
    // Without its code (no connection) the round waits for the next page.
    import("./store").then((store) => store.saveLeftRounds()).catch(() => {});
  }, [stored]);
}
