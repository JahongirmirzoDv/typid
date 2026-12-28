"use client";

import { useEffect } from "react";
import { forgetOpenWork } from "@/features/settings/openWork";
import { endCleanStart, onCleanStart } from "./cleanStart";

const loadAgain = () => window.location.reload();

/**
 * The part of a clean start (`cleanStart.ts`) that every page has: ends one
 * that was cut off, and loads this page again when another tab made one,
 * because what is open here is still the first learner's. Rendered once, in
 * the root layout, before everything that reads what is stored.
 */
export function CleanStartMount({ reload = loadAgain }: { reload?: () => void }) {
  useEffect(() => {
    // Not possible now (no database): the next page tries again.
    void endCleanStart().catch(() => undefined);
    return onCleanStart(() => {
      // Last of all: some pages note how far they were when they are left.
      window.addEventListener("pagehide", forgetOpenWork, { once: true });
      reload();
    });
  }, [reload]);
  return null;
}
