"use client";

import { useMemo } from "react";
import { useCourse } from "@/features/learn/useCourse";
import { useProgress } from "@/store/progress";
import { knownKeysFor } from "./start";

/**
 * The keys practice may use for this learner: what the course has taught,
 * plus every letter for someone who said they already touch type. Reads as a
 * fresh start (Space alone) until saved progress has loaded.
 */
export function useKnownKeys(): string[] {
  const taught = useCourse().knownKeys;
  const profile = useProgress((s) => s.profile);
  return useMemo(() => knownKeysFor(profile, taught), [profile, taught]);
}
