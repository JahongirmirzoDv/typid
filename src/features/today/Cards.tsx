"use client";

import { ArrowRight } from "lucide-react";
import { unitMeta } from "@/content/curriculum";
import { keyName } from "@/content/keyboard";
import type { Layout } from "@/content/types";
import { charName } from "@/features/learn/mastery-view";
import { useFocusSoon } from "@/features/learn/steps/shared";
import { unitFromTodayHref } from "@/features/learn/UnitResult";
import { RunChart, toSeries } from "@/features/test";
import type { FinishedRun } from "@/features/typing";
import { Button, ButtonLink, Card, Kbd, Stat } from "@/ui";
import { laterLines } from "./labels";
import { listWords } from "./names";
import type { LaterUnit, PlanUnit, ReviewProgress } from "./plan";
import { reviewTally } from "./review";

/** Keycaps shown on the unit card before the rest are summed up as "+3". */
const MAX_KEYCAPS = 10;

/**
 * Part 2: the next unit of the course, as a card. The lesson runs on its own
 * page; when the learner comes back the session sees the unit was learned
 * today and moves on.
 */
export function NewKeysCard({ unit, first, onSkip }: { unit: PlanUnit; first: boolean; onSkip(): void }) {
  const start = useFocusSoon<HTMLAnchorElement>();
  const meta = unitMeta(unit.id);
  const keys = unit.newKeys.slice(0, MAX_KEYCAPS);
  const more = unit.newKeys.length - keys.length;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Card className="flex flex-col gap-5 p-6">
        <div>
          <p className="text-sm font-medium text-main">{first ? "Start the course" : keys.length > 0 ? "New keys" : "Next in the course"}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-text">
            {meta && <span className="mr-2 font-mono text-lg font-normal text-sub">Unit {meta.number}</span>}
            {unit.title}
          </h2>
          {meta && <p className="mt-2 text-sub">{meta.summary}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {keys.length > 0 && (
            <ul aria-label="Keys this unit teaches" className="flex flex-wrap items-center gap-1.5 text-lg">
              {keys.map((key) => (
                <li key={key}>
                  <Kbd>{key}</Kbd>
                </li>
              ))}
              {more > 0 && <li className="text-sm text-sub">+{more}</li>}
            </ul>
          )}
          <p className="text-sm text-sub">
            About <span className="font-mono tabular-nums">{unit.minutes}</span> minutes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {/* The address says where the unit was opened from, so its result can offer the way back here. */}
          <ButtonLink ref={start} href={unitFromTodayHref(unit.id)} variant="primary" size="lg">
            Start
            <ArrowRight aria-hidden className="size-4" />
          </ButtonLink>
          <Button variant="ghost" size="lg" onClick={onSkip}>
            Skip for today
          </Button>
        </div>
      </Card>
      <p className="text-balance text-center text-sm text-sub">
        The unit opens on its own page. When you finish it, press{" "}
        <strong className="font-medium text-text">Back to today&apos;s session</strong> and carry on here.
      </p>
    </div>
  );
}

/** On a day that does not ask for the next unit: a kind word on why, and the way to it all the same. */
export function LaterNote({ later, center = false }: { later: LaterUnit; center?: boolean }) {
  const { text, link } = laterLines(later);
  return (
    <div className={`flex max-w-2xl flex-col gap-2 ${center ? "items-center text-center" : "items-start"}`}>
      <p className="text-balance text-sub">{text}</p>
      <ButtonLink href={unitFromTodayHref(later.unit.id)} variant="secondary">
        {link}
      </ButtonLink>
    </div>
  );
}

function ContinueButton({ onContinue, last }: { onContinue(): void; last: boolean }) {
  const ref = useFocusSoon<HTMLButtonElement>();
  return (
    <Button ref={ref} variant="primary" size="lg" onClick={onContinue}>
      {last ? "See the recap" : "Continue"}
      <ArrowRight aria-hidden className="size-4" />
    </Button>
  );
}

/** What to say about a finished piece of typing. */
function verdict(accuracy: number): string {
  if (accuracy >= 98) return "Clean typing. Keep that calm pace.";
  if (accuracy >= 95) return "Nice and accurate.";
  if (accuracy >= 90) return "Good. Go a little slower and it will be cleaner.";
  return "Slow right down and aim for the right key every time. Speed comes later.";
}

/** The result of a timed part: speed, accuracy and the run second by second. */
export function TypedResult({
  title,
  run,
  notes = [],
  last,
  onContinue,
}: {
  title: string;
  run: Pick<FinishedRun, "stats">;
  /** More lines about this run, such as where its text is from. */
  notes?: readonly string[];
  /** True when only the recap is left. */
  last: boolean;
  onContinue(): void;
}) {
  const { stats } = run;
  return (
    <section aria-label={`${title}: result`} className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <div role="status" className="flex flex-col gap-2">
        <p className="text-sm font-medium text-main">{title}: done</p>
        <p className="text-lg text-text">{verdict(stats.accuracy)}</p>
        {notes.map((note) => (
          <p key={note} className="text-sub">
            {note}
          </p>
        ))}
      </div>
      <div className="grid gap-8 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-12">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4 lg:flex-col lg:items-start lg:gap-5">
          <Stat label="wpm" value={Math.round(stats.wpm)} accent size="lg" />
          <Stat label="acc" value={`${Math.floor(stats.accuracy)}%`} accent size="lg" />
        </div>
        <RunChart seconds={toSeries(stats.perSecond)} className="min-w-0" />
      </div>
      <div>
        <ContinueButton onContinue={onContinue} last={last} />
      </div>
    </section>
  );
}

/** The result of the review round: how many keys were remembered, and which will come back. */
export function ReviewResult({
  progress,
  layout,
  later,
  last,
  onContinue,
}: {
  progress: ReviewProgress | null;
  layout: Layout;
  /** Set when so much was forgotten that new keys wait for another day. */
  later: LaterUnit | null;
  last: boolean;
  onContinue(): void;
}) {
  const { reviewed, remembered, missed } = reviewTally(progress);
  const names = missed.map((key) => (key.length === 1 ? charName(key) : keyName(layout, key) || key));
  return (
    <section aria-label="Reviews: result" className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 text-center">
      <div role="status" className="flex flex-col items-center gap-4">
        <p className="text-sm font-medium text-main">Reviews: done</p>
        <p className="font-mono text-5xl tabular-nums text-main">
          {remembered}
          <span className="text-sub">/{reviewed}</span>
        </p>
        <p className="text-lg text-text">
          {missed.length === 0
            ? reviewed === 1
              ? "Remembered. It will come back after a longer gap."
              : "Every key remembered. They will come back after a longer gap."
            : `${remembered} of ${reviewed} remembered. ${listWords(names)} will come back tomorrow.`}
        </p>
      </div>
      <ContinueButton onContinue={onContinue} last={last} />
      {later && <LaterNote later={later} center />}
    </section>
  );
}
