"use client";

import { ArrowRight, Lightbulb, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { ButtonLink } from "@/ui";
import { coach } from "./coach";
import { plural } from "./format";
import { Section } from "./Section";
import type { StatsData } from "./useStatsData";

/** The plateau coach: one piece of advice from the last four weeks of tests. */
export function CoachSection({ data }: { data: StatsData }) {
  const { now, today, results, keyStats, days } = data;
  const advice = useMemo(() => coach({ now, today, results, keyStats, days }), [now, today, results, keyStats, days]);
  const Icon = advice.state === "improving" ? TrendingUp : Lightbulb;

  return (
    <Section id="coach" title="Plateau coach" lead="Your last two weeks of tests against the two weeks before.">
      <div className="flex items-start gap-4">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-2 text-main">
          <Icon size={18} strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <h3 className="font-medium text-text">{advice.title}</h3>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-sub">{advice.body}</p>

          {advice.tests > 0 && (
            <dl className="m-0 mt-4 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-xs text-sub">Last two weeks</dt>
                <dd className="m-0 font-mono tabular-nums text-text">
                  {advice.recentWpm === null ? "–" : `${Math.round(advice.recentWpm)} wpm`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-sub">Two weeks before</dt>
                <dd className="m-0 font-mono tabular-nums text-text">
                  {advice.earlierWpm === null ? "–" : `${Math.round(advice.earlierWpm)} wpm`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-sub">In four weeks</dt>
                <dd className="m-0 font-mono tabular-nums text-text">{plural(advice.tests, "test")}</dd>
              </div>
            </dl>
          )}

          {advice.action && (
            <p className="mt-4">
              <ButtonLink href={advice.action.href} variant="primary" size="sm">
                {advice.action.label}
                <ArrowRight aria-hidden size={16} />
              </ButtonLink>
            </p>
          )}
        </div>
      </div>
    </Section>
  );
}
