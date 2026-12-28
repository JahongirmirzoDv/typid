"use client";

import { useEffect, useState } from "react";
import type { Command } from "./commands";

export interface Places {
  /** Empty until the lists are here. */
  list: readonly Command[];
  state: "loading" | "ready" | "missing";
}

const LOADING: Places = { list: [], state: "loading" };

/** The lists, once they have been loaded. They never change, so every later opening has them at once. */
let ready: Places | null = null;

export async function loadPlaces(): Promise<Places> {
  if (!ready) {
    const { buildPlaces } = await import("./places");
    ready ??= { list: buildPlaces(), state: "ready" };
  }
  return ready;
}

/**
 * The single pages the search can find. They are loaded when the palette opens
 * and not before: the box is there at once, and the lists join it a moment
 * later. When they cannot be fetched, the next opening tries again.
 */
export function usePlaces(): Places {
  const [places, setPlaces] = useState(ready ?? LOADING);
  useEffect(() => {
    let live = true;
    loadPlaces()
      .then((loaded) => live && setPlaces(loaded))
      .catch(() => live && setPlaces({ list: [], state: "missing" }));
    return () => {
      live = false;
    };
  }, []);
  return places;
}
