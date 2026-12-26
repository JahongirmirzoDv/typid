"use client";

import { RotateCcw, Trophy } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button, ButtonLink, Stat } from "@/ui";
import type { Exercise } from "./exercises";
import { keyLabel, whereIs, whoPresses } from "./keyset";
import { Keycap } from "./parts";
import type { RoundResult } from "./Round";
import { formatSeconds, type BestScore } from "./score";
import type { Look } from "./useLook";

/** How many missed keys get their own line of help; the rest are only named. */
const MISSED_EXPLAINED = 8;

function headline(percent: number): string {
  if (percent === 100) return "Every one right. Well remembered.";
  if (percent >= 80) return "Well done. Nearly all of them.";
  if (percent >= 50) return "Good work. A few keys need another look.";
  return "Round done. These keys will come with practice.";
}

/** The best round as one short line: "19 of 20 · 1.2 s". */
export function bestLine(best: BestScore): string {
  const time = best.avgMs === null ? "" : ` · ${formatSeconds(best.avgMs)}`;
  return `${best.correct} of ${best.total}${time}`;
}

/**
 * The end of a round: the score, the average answer time, and the keys that
 * were missed, with one click to practise just those.
 */
export function Result({
  exercise,
  look,
  result,
  previousBest,
  isBest,
  onAgain,
  onPractise,
}: {
  exercise: Exercise;
  look: Look;
  result: RoundResult;
  /** The best round before this one, if any. */
  previousBest: BestScore | undefined;
  /** True when this round is the new best. */
  isBest: boolean;
  onAgain(): void;
  /** Starts a round with only the keys given. */
  onPractise(keys: readonly string[]): void;
}) {
  const { score } = result;
  const { layout } = look;
  const heading = useRef<HTMLHeadingElement>(null);

  // Move to the result, so a screen reader reads it and Tab lands on the buttons below.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  const fill = exercise.id === "fill";
  // Keys the clock cut off were never answered, so they are listed apart from the ones answered wrong.
  const wrong = score.missed.filter((key) => !result.unreached.includes(key));
  const explained = wrong.slice(0, MISSED_EXPLAINED);
  const others = wrong.slice(MISSED_EXPLAINED);
  const showSlowest = exercise.input === "type" && exercise.id !== "sweep" && score.slowest.length > 1;

  return (
    <section aria-labelledby="recall-result" className="flex flex-col gap-10 py-4">
      <h2 id="recall-result" ref={heading} tabIndex={-1} className="text-xl font-semibold text-text outline-none! sm:text-2xl">
        {headline(score.percent)}
      </h2>

      <div className="flex flex-wrap items-end gap-x-12 gap-y-6">
        <Stat label={fill ? "placed" : "score"} value={`${score.correct} of ${score.total}`} accent size="lg" />
        <Stat label="right" value={`${score.percent}%`} />
        <Stat label="average answer" value={formatSeconds(score.avgMs)} hint="The average time of your right answers" />
        {fill && <Stat label="time used" value={formatSeconds(result.durationMs)} />}
      </div>

      {isBest ? (
        <p className="flex items-center gap-2 text-main">
          <Trophy aria-hidden size={18} />
          {previousBest ? `New best. Your best before was ${bestLine(previousBest)}.` : "Your first score. This is the one to beat."}
        </p>
      ) : (
        previousBest && <p className="text-sub">Your best is {bestLine(previousBest)}.</p>
      )}

      {wrong.length > 0 && (
        <div className="flex flex-col gap-4">
          <h3 className="font-medium text-text">{fill ? "Put in the wrong place" : "Keys to look at again"}</h3>
          <ul className="flex flex-col gap-3">
            {explained.map((key) => (
              <li key={key} className="flex items-center gap-3">
                <Keycap>{keyLabel(layout, key)}</Keycap>
                <span className="text-sm text-sub">
                  {whereIs(layout, key, look.six)} {whoPresses(layout, key, look.six)}
                </span>
              </li>
            ))}
          </ul>
          {others.length > 0 && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-sub">
              And also
              {others.map((key) => (
                <Keycap key={key}>{keyLabel(layout, key)}</Keycap>
              ))}
            </p>
          )}
        </div>
      )}

      {result.unreached.length > 0 && (
        <div className="flex flex-col gap-4">
          <h3 className="font-medium text-text">Not reached in time</h3>
          <ul className="flex flex-wrap gap-2">
            {result.unreached.map((key) => (
              <li key={key}>
                <Keycap>{keyLabel(layout, key)}</Keycap>
              </li>
            ))}
          </ul>
        </div>
      )}

      {showSlowest && (
        <div className="flex flex-col gap-3">
          <h3 className="font-medium text-text">Slowest keys</h3>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {score.slowest.map(({ key, ms }) => (
              <li key={key} className="flex items-center gap-2">
                <Keycap>{keyLabel(layout, key)}</Keycap>
                <span className="font-mono text-sm tabular-nums text-sub">{formatSeconds(ms)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {score.missed.length > 0 && (
          <Button variant="primary" onClick={() => onPractise(score.missed)}>
            Practise these again
          </Button>
        )}
        <Button variant={score.missed.length > 0 ? "secondary" : "primary"} onClick={onAgain}>
          <RotateCcw aria-hidden size={16} />
          New round
        </Button>
        <ButtonLink href="/recall/" variant="ghost">
          All exercises
        </ButtonLink>
      </div>
    </section>
  );
}
