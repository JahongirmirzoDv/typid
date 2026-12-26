"use client";

import { ArrowRight } from "lucide-react";
import { useMemo } from "react";
import { PAIR_MIN_ATTEMPTS } from "@/engine/adaptive";
import { formatDate, plural } from "./format";
import { slowestPairs } from "./keymap";
import { LINKS } from "./links";
import { CardLink, Empty, Section } from "./Section";
import type { StatsData } from "./useStatsData";

/** The ten slowest letter pairs: a short ranked list with one thin bar per pair. */
export function PairsSection({ data }: { data: StatsData }) {
  const pairs = useMemo(() => slowestPairs(data.pairStats), [data.pairStats]);
  const longest = pairs.reduce((max, p) => Math.max(max, p.ms), 0);

  return (
    <Section
      id="pairs"
      title="Letter pairs"
      lead="Your ten slowest moves from one letter to the next."
      actions={
        pairs.length > 0 && (
          <CardLink href={LINKS.slowPairs}>
            Practise
            <ArrowRight aria-hidden size={16} />
          </CardLink>
        )
      }
    >
      {pairs.length === 0 ? (
        <Empty title="No pairs timed yet">
          A pair shows up here once you have typed it {PAIR_MIN_ATTEMPTS} times. A few tests are enough to start.
        </Empty>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-sub">
            <tr>
              <th scope="col" className="py-1.5 pr-3 font-normal">
                Pair
              </th>
              <th scope="col" className="w-full py-1.5 pr-3 font-normal">
                <span className="sr-only">Time as a bar</span>
              </th>
              <th scope="col" className="py-1.5 pr-3 text-right font-normal">
                Time
              </th>
              <th scope="col" className="py-1.5 text-right font-normal">
                Speed
              </th>
            </tr>
          </thead>
          <tbody>
            {pairs.map((p) => (
              <tr key={p.pair} title={`Typed ${plural(p.n, "time")}`}>
                <th scope="row" className="py-1.5 pr-3 font-mono text-base font-normal text-text">
                  {p.pair}
                </th>
                <td className="py-1.5 pr-3">
                  {/* Square on the baseline, rounded at the data end. */}
                  <div aria-hidden className="h-2 rounded-r bg-main" style={{ width: `${Math.max(2, (p.ms / longest) * 100)}%` }} />
                </td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-right font-mono tabular-nums text-text">
                  {Math.round(p.ms)} <span className="font-sans text-sub">ms</span>
                </td>
                <td className="whitespace-nowrap py-1.5 text-right font-mono tabular-nums text-sub">{Math.round(p.wpm)} wpm</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

/** The words submitted wrong most often. */
export function MissedSection({ data }: { data: StatsData }) {
  const { missed } = data;

  return (
    <Section
      id="missed"
      title="Most-missed words"
      lead="Words you sent with a mistake in them, most often first."
      actions={
        missed.length > 0 && (
          <CardLink href={LINKS.missedWords}>
            Practise these words
            <ArrowRight aria-hidden size={16} />
          </CardLink>
        )
      }
    >
      {missed.length === 0 ? (
        <Empty title="No missed words">Words you get wrong in a test or a lesson are collected here, so you can practise them.</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {missed.map((m) => (
            <li
              key={m.word}
              title={`Last missed on ${formatDate(m.lastAt)}`}
              className="flex items-baseline gap-2 rounded-theme bg-surface-2 px-2.5 py-1 font-mono text-sm text-text"
            >
              {m.word}
              <span className="text-xs tabular-nums text-sub">
                <span aria-hidden>×{m.count}</span>
                <span className="sr-only">missed {plural(m.count, "time")}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
