"use client";

import { Crown, Repeat, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { missedWords, slowWords } from "@/engine/keystats";
import type { SessionRecord, Stats } from "@/engine/types";
import type { Challenge } from "@/features/challenge/challenge";
import { ChallengeButton } from "@/features/challenge/ChallengeButton";
import type { Completed } from "@/features/progress/complete";
import { useUi } from "@/store/ui";
import { Button, Kbd, Stat } from "@/ui";
import type { Quote } from "./build";
import { toSeries, withoutMistakes } from "./chart";
import { failReason, formatDuration } from "./config";
import { wordsToPractise } from "./practice";
import { RunChart } from "./RunChart";
import { resultFigures } from "./share";
import { ShareButton } from "./ShareButton";
import { Tip } from "./Tip";
import { WordHistory } from "./WordHistory";

export interface ResultMeta {
  /** The test in a few words: "time 30 · top 200". */
  typeLabel: string;
  /** The quote that was typed, in quote mode. */
  quote: Quote | null;
  /** True for zen mode, which has no target text and so no accuracy. */
  zen: boolean;
  /** The challenge this run makes for a friend, where it makes one (`challengeFrom`). */
  challenge?: Challenge | null;
}

/** Keys pressed this soon after the result appears are the tail of the typing, not a choice. */
const ENTER_GRACE_MS = 600;

/**
 * What the accuracy is made of. It goes key by key, each at its own place, while
 * the chart counts slips: where the two differ, one sentence says why.
 */
function accuracyWords({ accuracy, keystrokes: { correct, incorrect }, slips }: Stats): string {
  const words = `${accuracy.toFixed(2)}%: ${correct} right and ${incorrect} wrong key ${incorrect === 1 ? "press" : "presses"}. A mistake you fixed still counts.`;
  if (slips === undefined || slips >= incorrect) return words;
  return `${words} You made ${slips} ${slips === 1 ? "mistake" : "mistakes"}: one slip can make the keys after it count as wrong too.`;
}

function Small({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-sub">{label}</dt>
      <dd className="m-0 font-mono text-xl tabular-nums text-text">{children}</dd>
    </div>
  );
}

/**
 * The result of one run, shown in place of the text: the headline numbers, a
 * chart, every word typed, the words worth practising, and what to do next.
 */
export function Result({
  run,
  meta,
  completed,
  onNext,
  onRepeat,
  onPractise,
}: {
  run: { record: SessionRecord; stats: Stats; failed: boolean };
  meta: ResultMeta;
  /** What saving the run found out (personal best); `null` until it is saved. */
  completed: Completed | null;
  onNext(): void;
  onRepeat(): void;
  /** Start a run built from these slow and missed words. */
  onPractise(missed: string[], slow: string[]): void;
}) {
  const { stats, record } = run;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const id = useId();

  const next = useRef(onNext);
  useEffect(() => {
    next.current = onNext;
  });

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    const shownAt = performance.now();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (performance.now() - shownAt < ENTER_GRACE_MS) return;
      if (useUi.getState().paletteOpen || document.querySelector("dialog[open]")) return;
      // On a button or link, Enter already means "press this".
      const target = e.target as HTMLElement | null;
      if (target?.closest("button, a, input, textarea, select, summary")) return;
      e.preventDefault();
      next.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const failure = run.failed ? failReason(record) : null;
  const missed = missedWords(stats);
  const slow = slowWords(stats).filter((w) => !missed.includes(w));
  const toPractise = wordsToPractise(missed, slow);
  const wpmOf = new Map(stats.words.filter((w) => w.wpm !== null).map((w) => [w.target, w.wpm as number]));

  const best = completed?.previousBest;
  const { chars } = stats;
  // The whole numbers of the headline; a shared result carries the same ones.
  const figures = resultFigures(stats, meta.zen);
  // Zen counts no mistakes because it has nothing to compare with, not because there were none.
  const series = meta.zen ? withoutMistakes(toSeries(stats.perSecond)) : toSeries(stats.perSecond);

  return (
    <section aria-labelledby={`${id}-result`} className="flex flex-col gap-10">
      <h2 id={`${id}-result`} ref={headingRef} tabIndex={-1} className="sr-only">
        Your result: {figures.wpm} words per minute
        {figures.accuracy === null ? "" : `, ${figures.accuracy} percent accuracy`}
        {run.failed ? ". The test ended early." : ""}
      </h2>

      {failure && (
        <div role="status" className="flex items-start gap-3 rounded-theme border border-error px-4 py-3 text-sm">
          <TriangleAlert aria-hidden size={18} className="mt-0.5 shrink-0 text-error" />
          <p>
            <span className="font-medium text-text">This test ended early.</span>{" "}
            <span className="text-sub">
              {failure.rule} {failure.detail}
            </span>
          </p>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-12">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4 lg:flex-col lg:items-start lg:gap-5">
          <Tip block text={`${stats.wpm.toFixed(2)} words per minute. A word is five characters${meta.zen ? "" : ", and only correct words count"}.`}>
            <Stat label="wpm" value={figures.wpm} accent size="lg" />
          </Tip>
          {figures.accuracy === null ? (
            <Tip block text="Zen has no text to copy, so there is nothing to check your typing against.">
              <Stat label="acc" value="–" accent size="lg" />
            </Tip>
          ) : (
            <Tip block text={accuracyWords(stats)}>
              <Stat label="acc" value={`${figures.accuracy}%`} accent size="lg" />
            </Tip>
          )}
          <div className="min-h-10 text-sm">
            {completed?.isBest && (
              <p className="flex items-center gap-1.5 font-medium text-text">
                <Crown aria-hidden size={16} className="text-main" />
                Personal best
              </p>
            )}
            {best && (
              <p className="text-sub">
                {completed?.isBest ? "Before this" : "Your best"}:{" "}
                <span className="font-mono tabular-nums text-text">{Math.round(best.wpm)}</span> wpm
              </p>
            )}
          </div>
        </div>

        <RunChart seconds={series} className="min-w-0" />
      </div>

      <dl className="m-0 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
        <Small label="test type">
          <span className="font-sans text-base">{meta.typeLabel}</span>
        </Small>
        <Small label="raw">
          <Tip
            text={
              meta.zen
                ? "Raw speed counts every character you typed, the ones you deleted too."
                : "Raw speed counts every character left on the line, right or wrong. Letters you deleted are not counted."
            }
          >
            {Math.round(stats.raw)}
          </Tip>
        </Small>
        <Small label="characters">
          {meta.zen ? (
            <Tip text="The characters on the page when you finished.">{chars.correct}</Tip>
          ) : (
            <Tip text="Correct, incorrect, extra and missed characters, in that order.">
              {chars.correct}/{chars.incorrect}/{chars.extra}/{chars.missed}
            </Tip>
          )}
        </Small>
        <Small label="consistency">
          {stats.consistency === null ? (
            <Tip text="Consistency needs at least 10 seconds of typing. This run was shorter.">
              –
            </Tip>
          ) : (
            <Tip text="How steady your speed was from second to second. 100% is perfectly even.">
              {Math.round(stats.consistency)}%
            </Tip>
          )}
        </Small>
        <Small label="time">
          <Tip text={`${(stats.durationMs / 1000).toFixed(2)} seconds of typing.`}>
            {formatDuration(stats.durationMs)}
          </Tip>
        </Small>
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={onNext}>
          Next test <Kbd>Enter</Kbd>
        </Button>
        <Button onClick={onRepeat}>
          <Repeat aria-hidden size={16} />
          Repeat
        </Button>
        {/* A run its mistake rule ended is not a result to show around. */}
        {!run.failed && <ShareButton figures={figures} typeLabel={meta.typeLabel} />}
        {meta.challenge && <ChallengeButton challenge={meta.challenge} />}
        {meta.quote && (
          <p className="ml-1 text-sm text-sub">
            From <cite className="text-text">{meta.quote.source}</cite> by {meta.quote.author}
          </p>
        )}
      </div>

      {stats.words.length > 0 && (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section aria-labelledby={`${id}-history`}>
            <h3 id={`${id}-history`} className="mb-3 text-sm font-medium text-text">
              Word history
            </h3>
            <WordHistory words={stats.words} />
          </section>

          {toPractise.length > 0 && (
            <section aria-labelledby={`${id}-practise`}>
              <h3 id={`${id}-practise`} className="mb-3 text-sm font-medium text-text">
                Slow and missed words
              </h3>
              <ul className="mb-4 flex flex-wrap gap-2 font-mono text-sm">
                {toPractise.map((word) => {
                  const wasMissed = missed.includes(word);
                  const wpm = wpmOf.get(word);
                  return (
                    <li key={word} className="rounded-theme bg-surface px-2.5 py-1">
                      <span className={wasMissed ? "text-error underline decoration-2 underline-offset-4" : "text-text"}>{word}</span>
                      <span className="ml-2 text-xs text-sub">
                        {wasMissed ? "missed" : wpm !== undefined ? `${Math.round(wpm)} wpm` : "slow"}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Button onClick={() => onPractise(missed, slow)}>Practise these words</Button>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
