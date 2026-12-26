"use client";

import { ArrowLeft, Pause, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import type { ScoreRow } from "@/store/db";
import { Button, ButtonLink, Card, Kbd, Stat } from "@/ui";
import { formatScore, type GameInfo } from "./catalog";

const DAY = new Intl.DateTimeFormat("en", { day: "numeric", month: "short" });

/** The frame every game page shares: a way back, the title, and the game below. */
export function GameFrame({ info, children }: { info: GameInfo; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col pb-12">
      <div className="mb-6 mt-6">
        <Link href="/games/" className="dim-while-typing inline-flex items-center gap-1 rounded text-sm text-sub hover:text-text">
          <ArrowLeft aria-hidden size={16} />
          All games
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">{info.title}</h1>
      </div>
      {children}
    </div>
  );
}

/** The best score so far, or a line saying there is none yet. `null` while it loads. */
export function BestLine({ info, best }: { info: GameInfo; best: ScoreRow | null | undefined }) {
  if (best === null) return <span className="text-sm text-sub">&nbsp;</span>;
  if (best === undefined) return <span className="text-sm text-sub">No score yet. Set the first one.</span>;
  return (
    <span className="text-sm text-sub">
      Your best: <span className="font-mono tabular-nums text-text">{formatScore(info.slug, best.score)}</span>
    </span>
  );
}

/** The screen before a game: what to do, in a few short lines, and a way to start. */
export function StartPanel({
  info,
  best,
  note,
  options,
  ready,
  onStart,
  startLabel = "Start",
}: {
  info: GameInfo;
  /** `null` while loading, `undefined` when the game was never played. */
  best: ScoreRow | null | undefined;
  /** A line about this learner's version of the game. */
  note?: string | null;
  /** Choices to make before starting. */
  options?: ReactNode;
  /** False while the game's data is still loading. */
  ready: boolean;
  onStart(): void;
  startLabel?: string;
}) {
  return (
    <Card className="mx-auto w-full max-w-2xl p-6 sm:p-8">
      <h2 className="text-lg font-semibold text-text">How to play</h2>
      <ul className="mt-3 space-y-2 text-text">
        {info.rules.map((rule) => (
          <li key={rule} className="flex gap-3">
            <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-main" />
            <span>{rule}</span>
          </li>
        ))}
      </ul>
      {note && <p className="mt-4 text-sm text-sub">{note}</p>}
      {options && <div className="mt-6">{options}</div>}
      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button variant="primary" size="lg" onClick={onStart} disabled={!ready}>
          <Play aria-hidden size={18} />
          {ready ? startLabel : "Getting ready…"}
        </Button>
        <span className="hidden text-sm text-sub sm:inline">
          or press <Kbd>Enter</Kbd>
        </span>
        <span className="sm:ml-auto">
          <BestLine info={info} best={best} />
        </span>
      </div>
    </Card>
  );
}

/** A game's top five. */
export function Scoreboard({ info, rows, highlightId }: { info: GameInfo; rows: readonly ScoreRow[]; highlightId?: string }) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm text-sub">Top five</h3>
      <ol className="mt-2 divide-y divide-line/60">
        {rows.map((row, i) => {
          const mine = row.id === highlightId;
          return (
            <li key={row.id} className={`flex items-baseline gap-4 py-1.5 ${mine ? "text-main" : "text-text"}`}>
              <span className="w-5 font-mono tabular-nums text-sub">{i + 1}</span>
              <span className="font-mono tabular-nums">{formatScore(info.slug, row.score)}</span>
              {mine && <span className="text-sm">this round</span>}
              <span className="ml-auto text-sm text-sub">{DAY.format(row.at)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The screen after a game: the score, the best, the top five, and "Play again". */
export function ResultPanel({
  info,
  headline,
  score,
  best,
  isBest,
  facts = [],
  top,
  highlightId,
  xp,
  onAgain,
  againLabel = "Play again",
  options,
  children,
}: {
  info: GameInfo;
  headline: string;
  score: number;
  /** The best score, this round included; `undefined` while it is being worked out, `null` when there is none. */
  best: number | null | undefined;
  isBest: boolean;
  facts?: readonly { label: string; value: string }[];
  /** The top five; `null` while loading. */
  top: readonly ScoreRow[] | null;
  highlightId?: string;
  /** Experience points this round earned, once known. */
  xp?: number | null;
  onAgain(): void;
  againLabel?: string;
  /** The game's choices, for the round after this one. */
  options?: ReactNode;
  children?: ReactNode;
}) {
  // Focus moves to a spoken summary, so a screen reader announces the result and Tab starts from here.
  const summaryRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    summaryRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <Card className="mx-auto w-full max-w-2xl p-6 sm:p-8">
      <p ref={summaryRef} tabIndex={-1} className="sr-only">
        {headline}. {info.scoreLabel}: {formatScore(info.slug, score)}. Press Enter to play again.
      </p>
      <h2 className="text-lg font-semibold text-text">{headline}</h2>
      <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-5">
        <Stat label={info.scoreLabel} value={formatScore(info.slug, score)} accent size="lg" />
        <Stat label={isBest ? "New best" : "Best"} value={best === undefined ? "…" : best === null ? "–" : formatScore(info.slug, best)} />
        {facts.map((f) => (
          <Stat key={f.label} label={f.label} value={f.value} />
        ))}
      </div>
      {children && <div className="mt-5">{children}</div>}
      {xp ? <p className="mt-4 text-sm text-sub">+{xp} XP</p> : null}
      {top && top.length > 0 && (
        <div className="mt-6">
          <Scoreboard info={info} rows={top} highlightId={highlightId} />
        </div>
      )}
      {options && (
        <div className="mt-6">
          {/* Named, so the choice is not taken for a way to switch the top five above it. */}
          <h3 className="text-sm text-sub">Next round</h3>
          <div className="mt-2">{options}</div>
        </div>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button variant="primary" size="lg" onClick={onAgain}>
          <RotateCcw aria-hidden size={18} />
          {againLabel}
        </Button>
        <span className="hidden text-sm text-sub sm:inline">
          or press <Kbd>Enter</Kbd>
        </span>
        <ButtonLink href="/games/" variant="ghost" className="sm:ml-auto">
          All games
        </ButtonLink>
      </div>
    </Card>
  );
}

/** Covers a paused game. */
export function PauseOverlay({ onResume, onQuit }: { onResume(): void; onQuit(): void }) {
  return (
    <div role="status" className="absolute inset-0 z-10 grid place-items-center rounded-theme bg-bg/90 p-4 text-center">
      <div>
        <p className="flex items-center justify-center gap-2 text-xl font-semibold text-text">
          <Pause aria-hidden size={20} />
          Paused
        </p>
        <p className="mt-2 text-sub">
          Press <Kbd>Enter</Kbd> to carry on.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Button variant="primary" onClick={onResume}>
            Carry on
          </Button>
          <Button variant="ghost" onClick={onQuit}>
            Stop
          </Button>
        </div>
      </div>
    </div>
  );
}
