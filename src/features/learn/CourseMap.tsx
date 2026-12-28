"use client";

import { ArrowRight, Check, Star } from "lucide-react";
import Link from "next/link";
import { STAGES, unitsOfStage, type UnitMeta } from "@/content/curriculum";
import type { Stage } from "@/content/curriculum/types";
import type { UnitProgress } from "@/store/progress";
import { ButtonLink, Card, Kbd, PageHeader, ProgressBar } from "@/ui";
import { PhoneCard } from "./PhoneCard";
import { useCourse, type Course } from "./useCourse";

/** Keycaps shown on a unit card before the rest are summed up as "+3". */
const MAX_KEYCAPS = 8;

function Stars({ earned }: { earned: number }) {
  return (
    <span role="img" aria-label={`${earned} of 3 stars`} className="flex gap-0.5">
      {[1, 2, 3].map((n) => (
        <Star key={n} aria-hidden strokeWidth={1.75} className={`size-4 ${n <= earned ? "fill-main text-main" : "text-line"}`} />
      ))}
    </span>
  );
}

/**
 * The way on for anyone who has begun: the daily session. It runs the reviews
 * that are due before the next unit, which a link straight to the unit would skip.
 */
function TodayLink() {
  return (
    <ButtonLink href="/today/" variant="primary" size="lg">
      Continue today&apos;s session
      <ArrowRight aria-hidden className="size-4" />
    </ButtonLink>
  );
}

/** The card at the top: where to go now, and how far along the learner is. */
function ContinueCard({ course }: { course: Course }) {
  const { nextUnit: next, started, counts } = course;
  const progress = (
    <div className="mt-5 max-w-md">
      <ProgressBar value={counts.fraction} label="Course progress" />
      <p className="mt-2 text-sm text-sub">
        <span className="font-mono tabular-nums">
          {counts.learned} of {counts.units}
        </span>{" "}
        units learned
      </p>
    </div>
  );

  if (!next) {
    return (
      <Card className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-main">Course complete</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-text">You have learned every unit</h2>
          <p className="mt-1 text-sub">
            Keep your keys fresh with today&apos;s session, or open any unit again to earn more stars.
          </p>
          {progress}
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          <TodayLink />
          <ButtonLink href="/practice/" variant="ghost" size="lg">
            Go to practice
          </ButtonLink>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-main">{started ? "Continue" : "Start here"}</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-text">
          <span className="mr-2 font-mono font-normal text-sub">Unit {next.number}</span>
          {next.title}
        </h2>
        <p className="mt-1 text-sub">{next.summary}</p>
        {started && (
          <p className="mt-3 text-sm text-sub">Follow today&apos;s session: reviews first, then new keys and practice.</p>
        )}
        {progress}
      </div>
      {started ? (
        <div className="flex shrink-0 flex-col gap-2">
          <TodayLink />
          <ButtonLink href={`/learn/${next.id}/`} variant="ghost" size="lg">
            Open unit {next.number}
          </ButtonLink>
        </div>
      ) : (
        <ButtonLink href={`/learn/${next.id}/`} variant="primary" size="lg" className="shrink-0">
          Start learning
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
      )}
    </Card>
  );
}

function UnitCard({ unit, progress, upNext }: { unit: UnitMeta; progress: UnitProgress | undefined; upNext: boolean }) {
  const learned = progress?.checkPassed === true;
  const keys = unit.newKeys.slice(0, MAX_KEYCAPS);
  const more = unit.newKeys.length - keys.length;
  return (
    <li>
      <Link
        href={`/learn/${unit.id}/`}
        // The whole course is on this page; fetching 81 lessons ahead of time would be wasteful.
        prefetch={false}
        className={`flex h-full flex-col gap-3 rounded-theme bg-surface p-4 transition-colors hover:bg-surface-2 ${
          upNext ? "ring-2 ring-main" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-xs tabular-nums text-sub">
              <span className="sr-only">Unit </span>
              {String(unit.number).padStart(2, "0")}
              {upNext && <span className="ml-2 font-sans text-main">Up next</span>}
            </p>
            <h3 className="mt-0.5 font-medium text-text">{unit.title}</h3>
          </div>
          {learned && (
            <span className="flex shrink-0 items-center text-success">
              <Check aria-hidden className="size-5" />
              <span className="sr-only">Learned</span>
            </span>
          )}
        </div>

        {keys.length > 0 && (
          <p className="flex flex-wrap items-center gap-1">
            <span className="sr-only">New keys: </span>
            {keys.map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
            {more > 0 && <span className="ml-1 font-mono text-xs text-sub">+{more}</span>}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <Stars earned={progress?.stars ?? 0} />
          <span className="font-mono text-xs tabular-nums text-sub">{unit.minutes} min</span>
        </div>
      </Link>
    </li>
  );
}

function StageSection({ stage, course }: { stage: Stage; course: Course }) {
  const units = unitsOfStage(stage.id);
  const learned = units.filter((u) => course.progress[u.id]?.checkPassed === true).length;
  const headingId = `stage-${stage.id}`;
  return (
    <section aria-labelledby={headingId} className="mt-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight text-text">
            <span className="mr-2 font-mono font-normal text-sub">Stage {stage.number}</span>
            {stage.title}
          </h2>
          <p className="mt-1 max-w-2xl text-sub">{stage.summary}</p>
        </div>
        <p className="flex shrink-0 items-center gap-3 text-sm text-sub">
          <span className={`rounded-full bg-surface px-2.5 py-0.5 text-xs ${stage.core ? "text-main" : "text-sub"}`}>
            {stage.core ? "Core path" : "Take in any order"}
          </span>
          <span className="font-mono tabular-nums">
            {learned}/{units.length}
            <span className="sr-only"> units learned</span>
          </span>
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {units.map((unit) => (
          <UnitCard key={unit.id} unit={unit} progress={course.progress[unit.id]} upNext={course.nextUnit?.id === unit.id} />
        ))}
      </ul>
    </section>
  );
}

/**
 * The whole course on one page: every stage and unit, with the learner's
 * stars. Nothing is locked. The card at the top always knows what is next: the
 * first unit for a newcomer, today's session (and the next unit) after that.
 */
export function CourseMap() {
  const course = useCourse();
  const core = STAGES.filter((s) => s.core);
  const later = STAGES.filter((s) => !s.core);
  return (
    <div className="pb-16">
      <PageHeader
        title="Learn to touch type"
        lead="Short units take you from the home row to every key on the keyboard. Follow them in order, or open any unit you like: nothing is locked."
      />
      <PhoneCard path="/learn/" className="mb-4" />
      <ContinueCard course={course} />

      {core.map((stage) => (
        <StageSection key={stage.id} stage={stage} course={course} />
      ))}

      {later.length > 0 && (
        <p className="mt-14 border-t border-line pt-6 text-sub">
          After the core path you can type every letter, capital and common mark. Take the stages below in any order.
        </p>
      )}
      {later.map((stage) => (
        <StageSection key={stage.id} stage={stage} course={course} />
      ))}
    </div>
  );
}
