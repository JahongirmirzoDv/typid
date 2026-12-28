"use client";

import { ArrowRight, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { VimTask } from "@/content/vim/types";
import { VIM_STAGES } from "@/content/vim/units";
import { Button, ButtonLink, buttonClass } from "@/ui";
import { VimBox } from "../box";
import { useInSight } from "../learn/inSight";
import { markMet, notePlaced } from "../store";
import type { VimTry } from "../types";
import { answerOf, isOver, placementOf, type Placement, type PlacementAnswer } from "./placement";
import { PLACEMENT } from "./placementTasks";

/** "I know some Vim": a word before, up to twelve tasks, and where the course opens. */
export function PlacementView() {
  const [begun, setBegun] = useState(false);
  const [answers, setAnswers] = useState<readonly PlacementAnswer[]>([]);
  const [result, setResult] = useState<Placement | null>(null);
  /** The answer to the task on screen: the first one that was finished. Doing it again is for fun. */
  const answer = useRef<PlacementAnswer | null>(null);

  const finish = (all: readonly PlacementAnswer[]) => {
    const place = placementOf(all);
    setResult(place);
    void markMet(place.met, Date.now());
    void notePlaced(place.stages, Date.now());
  };
  const onTry = (t: VimTry) => {
    if (!t.reached || t.proved) answer.current ??= answerOf(t);
  };
  const onNext = () => {
    const all = [...answers, answer.current ?? { shown: false, used: [] }];
    answer.current = null;
    setAnswers(all);
    if (isOver(all)) finish(all);
  };

  if (result) return <PlacementResult place={result} />;
  if (!begun) return <PlacementIntro onBegin={() => setBegun(true)} />;
  const at = answers.length;
  return (
    <div className="flex flex-col gap-8 py-6">
      <header className="flex flex-col gap-3">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h1 className="text-base font-medium text-text">Find your place</h1>
          <div className="flex items-center gap-4">
            <span className="font-mono text-sm tabular-nums text-sub">
              {at + 1} of {PLACEMENT.length}
            </span>
            <Button variant="ghost" size="sm" onClick={() => finish(answer.current ? [...answers, answer.current] : answers)}>
              Stop here
            </Button>
          </div>
        </div>
        <div aria-hidden className="flex gap-1">
          {PLACEMENT.map((p, i) => (
            <span key={p.task.say} className={`h-1.5 flex-1 rounded-full ${i < at ? "bg-main" : i === at ? "bg-main/50" : "bg-surface-2"}`} />
          ))}
        </div>
      </header>
      <PlacementBox key={at} task={PLACEMENT[at].task} onTry={onTry} onNext={onNext} />
    </div>
  );
}

function PlacementBox({ task, onTry, onNext }: { task: VimTask; onTry(t: VimTry): void; onNext(): void }) {
  const area = useRef<HTMLDivElement>(null);
  useInSight(area);
  return (
    <div ref={area}>
      <VimBox task={task} hint="unaided" autoFocus onTry={onTry} onNext={onNext} />
    </div>
  );
}

function PlacementIntro({ onBegin }: { onBegin(): void }) {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">Find your place</h1>
      <p className="text-lg leading-relaxed text-text">
        Here are up to twelve small edits, from easy to hard. Do each one the way you always do it. The course then opens where it starts to be new for you.
      </p>
      <ul className="flex flex-col gap-2 text-sub">
        <li>Do not know one? Press Skip this one.</li>
        <li>It stops by itself after two that are new to you.</li>
        <li>There is no clock, and it gives no stars. You can open any unit later, also the ones before.</li>
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button ref={start} variant="primary" size="lg" onClick={onBegin}>
          Begin
          <ArrowRight aria-hidden className="size-4" />
        </Button>
        <a href="#" className={buttonClass("ghost", "lg")}>
          Back
        </a>
      </div>
    </div>
  );
}

function PlacementResult({ place }: { place: Placement }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  const { unit, met, stages } = place;
  const known = VIM_STAGES.filter((s) => stages.includes(s.id));
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-6 py-10">
      <div>
        <p className="text-sm font-medium text-main">{known.length > 0 ? "Your place" : "A fresh start"}</p>
        <h1 ref={heading} tabIndex={-1} className="mt-1 text-2xl font-semibold tracking-tight text-text outline-none sm:text-3xl">
          Start at unit {unit.number}: {unit.title}
        </h1>
        <p className="mt-2 text-lg leading-relaxed text-sub">{unit.summary}</p>
      </div>
      {known.length > 0 && (
        <div className="w-full rounded-theme bg-surface p-5">
          <h2 className="font-medium text-text">Stages that hold little new for you</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {known.map((s) => (
              <li key={s.id} className="flex gap-3 text-text">
                <Check aria-hidden className="mt-1 size-4 shrink-0 text-success" />
                {s.title}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-sub">
            {met.length} {met.length === 1 ? "command is" : "commands are"} marked as met, so they come up in your reviews. Stars come from the checks of the units.
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={`/vim/${unit.id}/`} variant="primary" size="lg">
          Open unit {unit.number}
          <ArrowRight aria-hidden className="size-4" />
        </ButtonLink>
        <a href="#" className={buttonClass("secondary", "lg")}>
          See the whole course
        </a>
      </div>
    </div>
  );
}
