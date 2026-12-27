"use client";

import { PageHeader } from "@/ui";
import { ActivitySection } from "./ActivitySection";
import { BestsSection } from "./BestsSection";
import { CoachSection } from "./CoachSection";
import { CourseSection } from "./CourseSection";
import { FingersSection } from "./FingersSection";
import { HeatmapSection } from "./HeatmapSection";
import { HistorySection } from "./HistorySection";
import { MasterySection } from "./MasterySection";
import { OverviewSection } from "./OverviewSection";
import { TrendSection } from "./TrendSection";
import { useStatsData } from "./useStatsData";
import { MissedSection, PairsSection } from "./WeakSpotSections";

/** The sections, top to bottom, with the short names the jump list uses. */
const SECTIONS: readonly (readonly [id: string, label: string])[] = [
  ["overview", "Overview"],
  ["mastery", "Mastery map"],
  ["trend", "Over time"],
  ["bests", "Personal bests"],
  ["heatmap", "Heatmap"],
  ["fingers", "Fingers"],
  ["pairs", "Letter pairs"],
  ["missed", "Missed words"],
  ["activity", "Activity"],
  ["course", "Course"],
  ["coach", "Coach"],
  ["history", "History"],
];

/**
 * The statistics page. Everything stored is read after hydration, and again when syncing brought something in, by
 * `useStatsData`; until then (and in the prerendered page) every section shows
 * what a new visitor sees.
 */
export function StatsPage() {
  const data = useStatsData();

  return (
    <div className="pb-16">
      <PageHeader
        title="Stats"
        lead="How fast and how accurate you are, which keys and fingers need work, and how often you practise. Everything here is worked out in this browser."
      />

      <nav aria-label="Sections of this page" className="mb-6">
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="block rounded-full bg-surface px-3 py-1 text-sm text-sub hover:text-text">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {data.failed && (
        <p role="alert" className="mb-6 rounded-theme border border-error px-4 py-3 text-sm text-text">
          Your saved results could not be read. This browser may be blocking storage, as private windows often do. Your numbers
          will show again in a normal window.
        </p>
      )}

      <div aria-busy={!data.ready && !data.failed} className="flex flex-col gap-6">
        <OverviewSection data={data} />
        <MasterySection />
        <TrendSection data={data} />
        <BestsSection data={data} />
        <HeatmapSection data={data} />
        <FingersSection data={data} />
        <div className="grid gap-6 lg:grid-cols-2">
          <PairsSection data={data} />
          <MissedSection data={data} />
        </div>
        <ActivitySection data={data} />
        <CourseSection data={data} />
        <CoachSection data={data} />
        <HistorySection data={data} />
      </div>
    </div>
  );
}
