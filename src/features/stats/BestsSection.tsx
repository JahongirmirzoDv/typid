"use client";

import { Crown } from "lucide-react";
import { useMemo } from "react";
import { personalBests } from "./bests";
import { formatDate, percent } from "./format";
import { Empty, Section } from "./Section";
import type { StatsData } from "./useStatsData";

/**
 * The fastest finished test of each standard mode, with a row for each set of
 * settings the mode was taken with, and the settings written under its name.
 */
export function BestsSection({ data }: { data: StatsData }) {
  const rows = useMemo(() => personalBests(data.results), [data.results]);
  const top = rows.reduce((max, r) => Math.max(max, r.best?.wpm ?? 0), 0);
  const any = rows.some((r) => r.best !== null);

  return (
    <Section
      id="bests"
      title="Personal bests"
      lead="Your fastest finished test in each mode. Each set of settings has a best of its own, so a test is only compared with tests taken the same way."
    >
      {!any ? (
        <Empty title="No bests yet" links="test">
          Finish a timed, word or quote test and your best speed for that mode and its settings is kept here.
        </Empty>
      ) : (
        // On a phone the test, its settings and the speed fit; the other columns are a swipe or an arrow key away.
        <div role="region" aria-label="Personal bests table" tabIndex={0} className="relative overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-sub">
              <tr>
                <th scope="col" className="py-2 pr-4 font-normal">
                  Test and settings
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-normal">
                  Best speed
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-normal">
                  Accuracy
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-normal">
                  Tests
                </th>
                <th scope="col" className="py-2 font-normal">
                  Date
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <th scope="row" className="py-2 pr-4 align-top font-normal">
                    <span className="block whitespace-nowrap font-mono text-text">{r.label}</span>{" "}
                    {r.settings !== "" && <span className="block text-sub">{r.settings}</span>}
                  </th>
                  {r.best ? (
                    <>
                      <td className="whitespace-nowrap py-2 pr-4 text-right align-top font-mono tabular-nums text-text">
                        {r.best.wpm === top && (
                          <>
                            <Crown aria-hidden size={14} className="mr-1.5 inline-block align-[-2px] text-main" />
                            <span className="sr-only">Fastest of all: </span>
                          </>
                        )}
                        {Math.round(r.best.wpm)} <span className="font-sans text-sub">wpm</span>
                      </td>
                      <td className="py-2 pr-4 text-right align-top font-mono tabular-nums text-text">{percent(r.best.accuracy)}</td>
                      <td className="py-2 pr-4 text-right align-top font-mono tabular-nums text-sub">{r.runs}</td>
                      <td className="whitespace-nowrap py-2 align-top font-mono tabular-nums text-sub">{formatDate(r.best.at)}</td>
                    </>
                  ) : (
                    <td colSpan={4} className="py-2 text-sub">
                      Not taken yet
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
