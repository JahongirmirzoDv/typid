"use client";

import { useMemo } from "react";
import { FingerChart } from "./charts/FingerChart";
import { fingerStats } from "./keymap";
import { Empty, Section } from "./Section";
import type { StatsData } from "./useStatsData";

/** Speed and accuracy for each finger. */
export function FingersSection({ data }: { data: StatsData }) {
  const { layout, keyStats, sixFinger, targetWpm } = data;
  const fingers = useMemo(() => fingerStats(layout, keyStats, sixFinger), [layout, keyStats, sixFinger]);
  const any = fingers.some((f) => f.n > 0);

  return (
    <Section
      id="fingers"
      title="Fingers"
      lead="The keys of each finger, averaged. A slow or shaky finger is worth a drill of its own."
    >
      {any ? (
        <FingerChart fingers={fingers} targetWpm={targetWpm} />
      ) : (
        <Empty title="No fingers timed yet">Type a test or a lesson and each finger gets its own speed and accuracy here.</Empty>
      )}
    </Section>
  );
}
