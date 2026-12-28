"use client";

import { ArrowLeft, ArrowRight, Keyboard } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { loadPool } from "@/content/vim/pool";
import type { VimPool, VimStep, VimUnit } from "@/content/vim/types";
import { skillsUpTo } from "@/content/vim/units";
import type { Stars } from "@/features/learn/scoring";
import { useFocusSoon, useTouchOnly } from "@/features/learn/steps/shared";
import { useHydrated } from "@/lib/useHydrated";
import { useProgress } from "@/store/progress";
import { Button, ButtonLink } from "@/ui";
import { VimPlayer } from "../box";
import { unitAfter } from "../next";
import { useDoneKeys } from "../practice/useDoneKeys";
import { tally, type VimDone } from "../scoring";
import { finishUnit, forgetPlace, keepPlace, readPlace } from "../store";
import { useVimKnowledge, useVimProgress } from "../useVim";
import { CheckView } from "./CheckView";
import { FingersView } from "./FingersView";
import { JobView } from "./JobView";
import { MissedView } from "./MissedView";
import { StarRow, StepBar, type StepViewProps } from "./parts";
import { ReadView } from "./ReadView";
import { checkAfter, stagesOf } from "./secondCheck";
import { allDone, checkRow, entriesOf, needsFrom, ownSkills, readyForCheck, restSkipped, withEntry, type CheckItem, type Need } from "./steps";
import { AskView, DoView } from "./TasksView";
import { SkillKeys } from "../SkillKeys";
import { UnitEnd } from "./UnitEnd";

type DoneByStep = Readonly<Record<string, readonly VimDone[]>>;
type CheckStepDef = Extract<VimStep, { kind: "check" }>;

interface Place {
  index: number;
  done: DoneByStep;
  /** The step that is open was done before: it begins anew, and can be left at once. */
  again: boolean;
}

const START: Place = { index: 0, done: {}, again: false };
const NONE: readonly VimDone[] = [];

/** Opens a step with what was done of it. */
function placeAt(unit: VimUnit, index: number, done: DoneByStep): Place {
  const step = unit.steps[index];
  return { index, done, again: step !== undefined && step.kind !== "check" && (done[step.id]?.length ?? 0) >= entriesOf(step) };
}

function loadPlace(unit: VimUnit): Place | null {
  const saved = readPlace(unit.id, unit.steps.map((s) => s.id));
  if (!saved) return null;
  const at = unit.steps.findIndex((s) => s.id === saved.step);
  const place = placeAt(unit, at, saved.done);
  // Its last task was done, and the page was closed before the learner went on.
  return place.again && at + 1 < unit.steps.length ? placeAt(unit, at + 1, saved.done) : place;
}

/** True for a step that is done on a real keyboard. */
function needsKeyboard(step: VimStep): boolean {
  return step.kind === "fingers" || step.kind === "do" || step.kind === "job" || (step.kind === "check" && step.tasks.length > 0);
}

interface Final {
  stars: Stars;
  passed: boolean;
  right: number;
  total: number;
  xp: number;
  missed: readonly CheckItem[];
}

/**
 * Runs one unit of the Vim course: its steps one at a time, then the result. The page is prerendered with the first step;
 * the lesson itself starts once what is stored has loaded, at the place where the learner stopped.
 */
export function VimUnitPlayer({ unit }: { unit: VimUnit }) {
  const hydrated = useHydrated();
  const stored = useProgress((s) => s.hydrated);
  const live = hydrated && stored;
  const saved = useMemo(() => (live ? loadPlace(unit) : null), [live, unit]);
  return <Player key={live ? "live" : "static"} unit={unit} saved={saved} live={live} />;
}

function Player({ unit, saved, live }: { unit: VimUnit; saved: Place | null; live: boolean }) {
  const knowledge = useVimKnowledge();
  const progress = useVimProgress();
  const touch = useTouchOnly();

  const [place, setPlace] = useState(saved ?? START);
  const [phase, setPhase] = useState<"steps" | "saving" | "end" | "missed">("steps");
  const [final, setFinal] = useState<Final | null>(null);
  const [shown, setShown] = useState<readonly CheckItem[]>([]);
  /** The learner has come back to the middle of the unit, and has not gone on yet. */
  const [resumed, setResumed] = useState(saved !== null);
  /** Goes up when a step has to begin anew. */
  const [visit, setVisit] = useState(0);
  const [hasKeyboard, setHasKeyboard] = useState(false);
  /** Time spent on what was missed, which belongs to no step. */
  const extra = useRef<VimDone[]>([]);
  const saving = useRef(false);

  const total = unit.steps.length;
  const step = unit.steps[place.index];
  const check = unit.steps[total - 1] as CheckStepDef;
  const met = useMemo(() => new Set([...knowledge.met, ...unit.teaches, ...ownSkills(unit)]), [knowledge.met, unit]);
  const best = progress.units[unit.id];
  const needs = useMemo(() => (knowledge.ready && place.index === 0 ? needsFrom(unit, knowledge.met, knowledge.notes.placed) : []), [knowledge, place.index, unit]);

  const open = (index: number, done: DoneByStep) => {
    const next = placeAt(unit, index, done);
    setPlace(next);
    setVisit((n) => n + 1);
    setResumed(false);
    keepPlace(unit.id, { step: unit.steps[index].id, done, at: Date.now() });
    window.scrollTo(0, 0);
  };

  /** Several entries may come in one turn, each on top of the one before. */
  const pending = useRef<DoneByStep>(place.done);
  useEffect(() => {
    pending.current = place.done;
  });
  const record = (n: number, entry: VimDone) => {
    const done = { ...pending.current, [step.id]: withEntry(pending.current[step.id] ?? NONE, n, entry) };
    pending.current = done;
    setPlace((p) => ({ ...p, done }));
    keepPlace(unit.id, { step: step.id, done, at: Date.now() });
  };

  const finish = async (row: readonly CheckItem[]) => {
    if (saving.current) return;
    saving.current = true;
    setPhase("saving");
    const entries = pending.current[check.id] ?? NONE;
    const { right, total } = tally(entries);
    const { stars, passed, run } = await finishUnit(unit, { done: [...extra.current, ...allDone(unit.steps, pending.current)], check: { right, total }, at: Date.now() });
    // Everything else is done: after a reload it is the check that waits.
    if (!passed) keepPlace(unit.id, { step: check.id, done: {}, at: Date.now() });
    extra.current = [];
    saving.current = false;
    setFinal({ stars, passed, right, total, xp: run?.award.xp ?? 0, missed: row.filter((_, i) => !entries[i]?.right) });
    setPhase("end");
    window.scrollTo(0, 0);
  };
  const goTo = (phase: "steps" | "missed" | "end") => {
    setPhase(phase);
    window.scrollTo(0, 0);
  };
  const newCheck = () => {
    open(total - 1, {});
    setPhase("steps");
  };
  const startOver = () => {
    forgetPlace(unit.id);
    extra.current = [];
    setPlace(START);
    setVisit((n) => n + 1);
    setResumed(false);
    goTo("steps");
  };

  // A tablet with a keyboard is fine: the first real key shows that there is one.
  useEffect(() => {
    if (!touch || hasKeyboard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code && e.key !== "Unidentified") setHasKeyboard(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [touch, hasKeyboard]);

  // Skipping the last task of a step records it and goes on in one turn: `place` is still the one from before.
  const forward = () => open(place.index + 1, pending.current);
  const skip = () => open(place.index + 1, { ...pending.current, [step.id]: restSkipped(step, pending.current[step.id] ?? NONE) });
  const canPass = place.index + 1 < total;
  /** A drill that is done has its own button that leads on. */
  const drilled = step.kind === "fingers" && (place.done[step.id]?.length ?? 0) > 0;

  let body: ReactNode = null;
  if (phase === "saving") {
    body = (
      <p role="status" className="py-16 text-center text-sub">
        Saving your progress…
      </p>
    );
  } else if (phase === "end" && final) {
    body = (
      <UnitEnd
        {...final}
        unit={unit}
        next={unitAfter(unit.id, progress.completed, knowledge.notes.placed)}
        onShow={(items) => {
          setShown(items);
          goTo("missed");
        }}
        onCheck={newCheck}
        onAgain={startOver}
      />
    );
  } else if (phase === "missed" && final) {
    body = (
      <MissedView
        items={shown}
        met={met}
        leave={final.passed ? "Back to the result" : "Try a new check"}
        onSpent={(ms) => extra.current.push({ kind: "step", finished: true, right: true, ms })}
        onEnd={final.passed ? () => goTo("end") : newCheck}
        onBack={() => goTo("end")}
      />
    );
  } else {
    body = (
      <StepFrame
        key={`${step.id} ${visit}`}
        step={step}
        live={live}
        again={place.again}
        needs={needs}
        test={unit.kind === "checkpoint" || unit.kind === "exam"}
        noKeyboard={live && touch && !hasKeyboard && needsKeyboard(step)}
        onKeyboard={() => setHasKeyboard(true)}
        onBack={place.index > 0 ? () => open(place.index - 1, place.done) : undefined}
        onForward={canPass ? forward : undefined}
        onSkip={canPass && !drilled ? skip : undefined}
        onCheck={live && !place.again && readyForCheck(unit.steps, place.index, place.done) ? () => open(total - 1, pending.current) : undefined}
        onRead={(ms) => open(place.index + 1, { ...place.done, [step.id]: [{ kind: "step", finished: true, right: true, ms }] })}
      >
        {!live ? (
          step.kind === "read" ? (
            <ReadView step={step} />
          ) : (
            <p className="py-16 text-center text-sub">Getting your lesson ready…</p>
          )
        ) : (
          <StepBody
            unit={unit}
            step={step}
            before={place.again ? NONE : (place.done[step.id] ?? NONE)}
            met={met}
            seed={`${unit.id} ${visit}`}
            onDone={record}
            onEnd={forward}
            onCheckEnd={(row) => void finish(row)}
          />
        )}
      </StepFrame>
    );
  }

  const inSteps = phase === "steps";
  return (
    <div className="flex flex-1 flex-col gap-8 py-6">
      <header className="flex flex-col gap-3">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/vim/" className="dim-while-typing inline-flex shrink-0 items-center gap-1.5 rounded-md py-1 pr-1 text-sm text-sub hover:text-text">
              <ArrowLeft aria-hidden className="size-4" />
              Vim course
            </Link>
            <h1 className="min-w-0 text-base font-medium text-text">
              <span className="font-mono text-sub">Unit {unit.number}</span>
              <span aria-hidden className="px-2 text-sub">
                ·
              </span>
              {unit.title}
            </h1>
            {best?.checkPassed && phase !== "end" && (
              <span title="Your best so far" className="shrink-0">
                <StarRow stars={best.stars} size="sm" />
              </span>
            )}
          </div>
          {inSteps && (
            <p className="font-mono text-sm tabular-nums text-sub">
              Step {place.index + 1} of {total}
            </p>
          )}
        </div>
        <StepBar total={total} index={place.index} finished={!inSteps && final?.passed === true} />
        {inSteps && resumed && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-sub">
            {step.kind === "check" && place.index > 0 && (place.done[step.id]?.length ?? 0) === 0 ? "The check is all that is left of this unit." : "You are back where you stopped."}
            <button type="button" onClick={startOver} className="rounded-md text-text underline decoration-line underline-offset-4 hover:decoration-main">
              Start from the beginning
            </button>
          </p>
        )}
      </header>
      {body}
    </div>
  );
}

// ------------------------------------------------------------- one step

interface StepFrameProps {
  step: VimStep;
  live: boolean;
  again: boolean;
  needs: readonly Need[];
  /** The unit is one big check. */
  test: boolean;
  noKeyboard: boolean;
  onKeyboard(): void;
  onBack?(): void;
  onForward?(): void;
  onSkip?(): void;
  /** Everything was right so far: this leads past the mixed tasks. */
  onCheck?(): void;
  /** A step that is only read or watched was left, after so many ms. */
  onRead(ms: number): void;
  children: ReactNode;
}

/** What is around every step: what to do, and the ways back and on. */
function StepFrame({ step, live, again, needs, test, noKeyboard, onKeyboard, onBack, onForward, onSkip, onCheck, onRead, children }: StepFrameProps) {
  const looksOn = step.kind === "read" || step.kind === "watch";
  return (
    <>
      <div aria-live="polite" className="mx-auto flex w-full max-w-3xl flex-col gap-2 text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-balance text-text sm:text-3xl">{step.title}</h2>
        <p className="text-lg text-balance text-sub">{step.instruction}</p>
        {step.kind === "check" && step.tasks.length > 0 && <p className="text-balance text-sub">A few keys more are fine. About twice as many do not count.</p>}
        {onCheck && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <p className="text-text">Before this step you had everything right the first time. You can go straight to the check.</p>
            <Button onClick={onCheck}>
              Go to the check
              <ArrowRight aria-hidden className="size-4" />
            </Button>
          </div>
        )}
      </div>
      {needs.length > 0 && <Needs needs={needs} test={test} />}
      <div className="flex-1">{noKeyboard ? <NoKeyboard check={step.kind === "check"} onSkip={onSkip} onTry={onKeyboard} /> : children}</div>
      {live && (
        <footer className="dim-while-typing flex min-h-12 flex-wrap items-center justify-between gap-3">
          <div>
            {onBack && (
              <Button variant="ghost" onClick={onBack}>
                <ArrowLeft aria-hidden className="size-4" />
                Back
              </Button>
            )}
          </div>
          {looksOn ? (
            <Forward onNext={onRead} />
          ) : again && onForward ? (
            <Button onClick={onForward}>
              Next step
              <ArrowRight aria-hidden className="size-4" />
            </Button>
          ) : (
            !noKeyboard &&
            !onCheck &&
            onSkip && (
              <Button variant="ghost" onClick={onSkip}>
                Skip this step
              </Button>
            )
          )}
        </footer>
      )}
    </>
  );
}

/** More of them would hide the lesson: somebody who has met so few does better to begin earlier. */
const MOST_NEEDS = 8;

/** For a unit that was opened out of order: what it takes for granted, and where that is taught. */
function Needs({ needs, test }: { needs: readonly Need[]; test: boolean }) {
  const more = needs.length - MOST_NEEDS;
  return (
    <div data-needs className="mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-theme bg-surface p-4">
      <p className="text-text">This unit uses some commands from before that you have not met yet:</p>
      <ul className="flex flex-wrap gap-2">
        {needs.slice(0, MOST_NEEDS).map(({ unit, skills }) => (
          <li key={unit.id}>
            <Link href={`/vim/${unit.id}/`} prefetch={false} className="flex flex-wrap items-baseline gap-2 rounded-md bg-surface-2 px-3 py-1.5 hover:text-main">
              <span className="text-sm">Unit {unit.number}</span>
              {skills.map((skill) => (
                <SkillKeys key={skill.id} keys={skill.keys} />
              ))}
            </Link>
          </li>
        ))}
        {more > 0 && <li className="self-center text-sm text-sub">and {more} more {more === 1 ? "unit" : "units"}</li>}
      </ul>
      <p className="text-sm text-sub">{test ? "Learn them first, or see how far you get." : "Learn them first, or go on here and ask for the keys when you need them."}</p>
    </div>
  );
}

/** Goes on from something to read or to watch, with Enter wherever the focus is. */
function Forward({ onNext }: { onNext(ms: number): void }) {
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);
  const button = useFocusSoon<HTMLButtonElement>();
  const next = () => onNext(Math.round(performance.now() - shownAt.current));
  useDoneKeys({ Enter: next });
  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-sm text-sub sm:inline">Press Enter to go on</span>
      <Button ref={button} variant="primary" onClick={next}>
        Next
        <ArrowRight aria-hidden className="size-4" />
      </Button>
    </div>
  );
}

/** For a phone: the hands learn Vim on keys, so this part waits for a keyboard. */
function NoKeyboard({ check, onSkip, onTry }: { check: boolean; onSkip?(): void; onTry(): void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-5 rounded-theme bg-surface p-6 text-center">
      <Keyboard aria-hidden className="size-8 text-main" />
      <p className="text-lg leading-relaxed text-text">
        {check
          ? "The check needs a real keyboard. Open this unit on a computer when you have one near you."
          : "This part is for a real keyboard, because it is your fingers that learn it. You can read, watch and answer the rest here."}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {onSkip ? (
          <Button variant="primary" onClick={onSkip}>
            Go on without it
          </Button>
        ) : (
          <ButtonLink href="/vim/" variant="primary">
            Back to the Vim course
          </ButtonLink>
        )}
        <Button variant="ghost" onClick={onTry}>
          Try it here
        </Button>
      </div>
    </div>
  );
}

interface StepBodyProps {
  unit: VimUnit;
  step: VimStep;
  before: readonly VimDone[];
  met: ReadonlySet<string>;
  seed: string;
  onDone(n: number, entry: VimDone): void;
  onEnd(): void;
  onCheckEnd(row: readonly CheckItem[]): void;
}

function StepBody({ unit, step, before, met, seed, onDone, onEnd, onCheckEnd }: StepBodyProps) {
  /** Where the step begins. It counts on by itself from there. */
  const [from] = useState(before.length);
  const rest: Omit<StepViewProps<VimStep["kind"]>, "step"> = { from, met, leave: "Next step", onDone, onEnd };
  switch (step.kind) {
    case "read":
      return <ReadView step={step} />;
    case "watch":
      return (
        <div className="mx-auto w-full max-w-3xl">
          <VimPlayer start={step.start} beats={step.beats} autoPlay />
        </div>
      );
    case "fingers":
      return <FingersView step={step} {...rest} />;
    case "do":
      return <DoView step={step} {...rest} />;
    case "ask":
      return <AskView step={step} seed={seed} {...rest} />;
    case "job":
      // It keeps its own text, and goes on where it was left when the unit knows of as many notes.
      return <JobView job={step.job} met={met} from={from} nextLabel="Next step" onNote={onDone} onNext={onEnd} />;
    case "check":
      return <CheckStep unit={unit} step={step} before={before} met={met} onDone={onDone} onEnd={onCheckEnd} />;
  }
}

/** The check of the unit, or a new one from the pools when it was taken before. */
function CheckStep({ unit, step, before, met, onDone, onEnd }: Omit<StepBodyProps, "step" | "seed" | "onEnd" | "onCheckEnd"> & { step: CheckStepDef; onEnd(row: readonly CheckItem[]): void }) {
  const [taken] = useState(() => useProgress.getState().units[unit.id]?.attempts ?? 0);
  const [row, setRow] = useState<readonly CheckItem[] | null>(() => (taken === 0 ? checkRow(step) : null));
  const [start] = useState(before);

  const build = useEffectEvent((pools: readonly VimPool[]) => {
    const allowed = new Set([...skillsUpTo(unit.id), ...ownSkills(unit), ...step.tasks.flatMap((t) => t.skills)]);
    setRow(checkRow(checkAfter(step, taken, { pools, allowed, seed: unit.id })));
  });
  useEffect(() => {
    if (taken === 0) return;
    let here = true;
    Promise.all(stagesOf(step, unit.stage).map(loadPool))
      // Without the pools the old tasks come in a new order.
      .catch(() => [])
      .then((pools) => here && build(pools));
    return () => {
      here = false;
    };
  }, [taken, step, unit]);

  // The page was closed after the last answer and before the result.
  const complete = row !== null && start.length >= row.length;
  const onComplete = useEffectEvent(() => onEnd(row!));
  useEffect(() => {
    if (complete) onComplete();
  }, [complete]);

  if (!row || complete) return <p className="py-16 text-center text-sub">Getting your check ready…</p>;
  return <CheckView row={row} before={start} seed={`${unit.id} ${taken}`} met={met} onDone={onDone} onEnd={() => onEnd(row)} />;
}
