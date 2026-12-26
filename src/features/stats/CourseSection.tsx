"use client";

import { ArrowRight, Star } from "lucide-react";
import { useMemo } from "react";
import { STAGES, UNIT_LIST } from "@/content/curriculum";
import { ButtonLink, ProgressBar } from "@/ui";
import { courseTotals, stageRows } from "./course";
import { LINKS } from "./links";
import { Section } from "./Section";
import type { StatsData } from "./useStatsData";

/** How far through the course the learner is, stage by stage. */
export function CourseSection({ data }: { data: StatsData }) {
  const rows = useMemo(() => stageRows(STAGES, UNIT_LIST, data.units), [data.units]);
  const totals = courseTotals(rows);
  const started = totals.done > 0 || totals.stars > 0;

  return (
    <Section
      id="course"
      title="Course progress"
      lead="Units you have learned in each stage, and the stars you earned on the way."
      actions={
        <ButtonLink href={LINKS.learn} variant="primary" size="sm">
          {started ? "Continue the course" : "Start learning"}
          <ArrowRight aria-hidden size={16} />
        </ButtonLink>
      }
    >
      <p className="mb-5 text-sm text-sub">
        {started ? (
          <>
            <span className="font-mono tabular-nums text-text">
              {totals.done} of {totals.total}
            </span>{" "}
            units learned,{" "}
            <span className="font-mono tabular-nums text-text">
              {totals.stars} of {totals.maxStars}
            </span>{" "}
            stars.
          </>
        ) : (
          <>You have not started the course yet. It teaches where every key is and which finger presses it, a few keys at a time.</>
        )}
      </p>
      <ol className="m-0 grid list-none gap-x-10 gap-y-4 p-0 md:grid-cols-2">
        {rows.map((r) => (
          <li key={r.id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-text">
                <span className="mr-2 font-mono tabular-nums text-sub">{r.number}</span>
                {r.title}
              </span>
              <span className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-sub">
                <span>
                  {r.done}/{r.total}
                  <span className="sr-only"> units</span>
                </span>
                <span className="flex items-center gap-1">
                  <Star aria-hidden size={12} className={r.stars > 0 ? "fill-main text-main" : undefined} />
                  {r.stars}/{r.maxStars}
                  <span className="sr-only"> stars</span>
                </span>
              </span>
            </div>
            <ProgressBar value={r.total === 0 ? 0 : r.done / r.total} label={`Stage ${r.number}, ${r.title}: ${r.done} of ${r.total} units learned`} />
          </li>
        ))}
      </ol>
    </Section>
  );
}
