"use client";

import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Step, TypePurpose, Unit } from "@/content/curriculum/types";
import { unitFor } from "@/content/curriculum/uk";
import { getLayout } from "@/content/layouts";
import type { KeyKnowledge } from "@/engine/mastery";
import { completeRun, isWrittenWord } from "@/features/progress/complete";
import { useHydrated } from "@/lib/useHydrated";
import { mergeLesson, mergeUnit, useProgress } from "@/store/progress";
import { emulates, useSettings } from "@/store/settings";
import { Button } from "@/ui";
import css from "./lesson.module.css";
import { PhoneCard } from "./PhoneCard";
import { KnowledgeRecorder, introduceKeys, loadKnowledge, useKnowledge } from "./knowledge";
import {
  accuracyOf,
  freshPlace,
  placeKey,
  restorePlace,
  showsSpeed,
  starsFor,
  storePlace,
  summarizeUnit,
  unitPassed,
  unitRun,
  type Place,
  type SavedRun,
  type Stars,
  type StepResult,
} from "./scoring";
import { CheckStep } from "./steps/CheckStep";
import { EditorStep } from "./steps/EditorStep";
import { FingerStep } from "./steps/FingerStep";
import { MeetStep } from "./steps/MeetStep";
import { PlaceStep } from "./steps/PlaceStep";
import { PressStep } from "./steps/PressStep";
import { ReadStep } from "./steps/ReadStep";
import { TypeStep } from "./steps/TypeStep";
import {
  CALM,
  instructionOf,
  isApple,
  isControl,
  isElsewhere,
  unmeasured,
  useLatest,
  type StepContext,
  type StepOutcome,
} from "./steps/shared";
import { UkQuestion } from "./UkQuestion";
import { UnitResult, openedFrom, type UnitOrigin } from "./UnitResult";
import { unitAfter } from "./useCourse";

/**
 * A key still on its way down when a step ends must not carry the learner
 * past the result, so Enter and Space wait this long before they move on.
 */
const GUARD_MS = 500;

// ------------------------------------------------------------- saved place

function loadPlace(unit: Unit): Place {
  try {
    return restorePlace(
      window.sessionStorage.getItem(placeKey(unit.id)),
      unit.steps.map((s) => s.id),
    );
  } catch {
    return freshPlace();
  }
}

function savePlace(unitId: string, place: Place): void {
  try {
    window.sessionStorage.setItem(placeKey(unitId), storePlace(place));
  } catch {
    try {
      // No room: keep the step and the scores, and let the long typing records go.
      window.sessionStorage.setItem(placeKey(unitId), storePlace({ ...place, runs: {} }));
    } catch {
      // Storage is switched off; the lesson still works, it just will not survive a reload.
    }
  }
}

function clearPlace(unitId: string): void {
  try {
    window.sessionStorage.removeItem(placeKey(unitId));
  } catch {
    // Nothing was saved.
  }
}

// ------------------------------------------------------------------- steps

/** True for a step the learner can leave at once: reading, or a step with nothing in it. */
function nothingToDo(step: Step): boolean {
  switch (step.kind) {
    case "read":
      return true;
    case "meet":
      return false;
    case "press":
      return step.codes.length === 0;
    case "type":
      return step.tokens.length === 0;
    case "place":
    case "finger":
      return step.keys.length === 0;
    case "check":
      return step.keys.length === 0 && step.tokens.length === 0;
    case "editor":
      return step.tasks.length === 0;
  }
}

/** True for a step that is done on a physical keyboard. */
function needsKeyboard(step: Step): boolean {
  return step.kind === "type" || step.kind === "check" || step.kind === "meet" || step.kind === "press" || step.kind === "editor";
}

function StepView({ step, ctx, onDone }: { step: Step; ctx: StepContext; onDone(outcome: StepOutcome): void }) {
  if (step.kind === "read") return <ReadStep step={step} ctx={ctx} />;
  if (nothingToDo(step)) return null;
  switch (step.kind) {
    case "press":
      return <PressStep step={step} ctx={ctx} onDone={onDone} />;
    case "meet":
      return <MeetStep step={step} ctx={ctx} onDone={onDone} />;
    case "type":
      return <TypeStep step={step} ctx={ctx} onDone={onDone} />;
    case "place":
      return <PlaceStep step={step} ctx={ctx} onDone={onDone} />;
    case "finger":
      return <FingerStep step={step} ctx={ctx} onDone={onDone} />;
    case "check":
      return <CheckStep step={step} ctx={ctx} onDone={onDone} />;
    case "editor":
      return <EditorStep step={step} ctx={ctx} onDone={onDone} />;
  }
}

// ------------------------------------------------------------ missed words

/**
 * The steps whose text is written words. Key drills are left out: they are
 * letter patterns and pieces of words ("fjf", "th", "ing").
 */
const WORD_STEPS: ReadonlySet<TypePurpose> = new Set<TypePurpose>(["warmup", "words", "phrases", "sentences", "text", "quiz", "test"]);

const hasVowel = (keys: readonly string[]) => keys.some((key) => key.length === 1 && "aeiou".includes(key));

/**
 * Which words of a step count for "My missed words" when they are typed
 * wrong: `false` for none of them, or a test that is asked about each word.
 *
 * Only real words count. A key check asks for single keys, a key drill for
 * letter patterns, and until the first vowel is taught even the "words" are
 * made-up groups such as "jfj". In a text that is written words, a number, a
 * dash or a letter on its own is still left out (`isWrittenWord`).
 */
export function missedWordsIn(unit: Pick<Unit, "stage" | "newKeys" | "knownKeys">, step: Step): false | ((word: string) => boolean) {
  if (step.kind !== "type" || !WORD_STEPS.has(step.purpose)) return false;
  // Code is not words, and the number pad types only numbers.
  if (unit.stage === "code" || unit.stage === "numpad") return false;
  // A warm-up goes over the keys of earlier units: it has no real words until those keys include a vowel.
  const keys = step.purpose === "warmup" ? unit.knownKeys.filter((key) => !unit.newKeys.includes(key)) : unit.knownKeys;
  return hasVowel(keys) ? isWrittenWord : false;
}

/** True for a step made of typing, which a question must not break into. */
function isTyped(step: Step): boolean {
  return step.kind === "type" || step.kind === "check" || step.kind === "editor";
}

/** True for a step that reads differently on a UK keyboard. */
function differsOnUk(unit: Unit, step: Step): boolean {
  return unit.uk?.some((s) => s.id === step.id) ?? false;
}

/** The slim bar at the top: one piece per step. */
function StepBar({ total, index, finished }: { total: number; index: number; finished: boolean }) {
  return (
    <div
      role="progressbar"
      aria-label="Steps in this unit"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={finished ? total : index}
      aria-valuetext={finished ? "All steps done" : `Step ${index + 1} of ${total}`}
      className="flex gap-1"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 flex-1 rounded-full transition-colors ${
            finished || i < index ? "bg-main" : i === index ? "bg-main/50" : "bg-surface-2"
          } ${CALM}`}
        />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ player

interface Final {
  stars: Stars;
  passed: boolean;
  accuracy: number | null;
  wpm: number;
  xp: number;
  knowledge: Record<string, KeyKnowledge>;
  /** The page the unit was opened from, when it wants the learner back. */
  from: UnitOrigin | null;
}

function byKey(list: readonly KeyKnowledge[]): Record<string, KeyKnowledge> {
  const map: Record<string, KeyKnowledge> = {};
  for (const k of list) map[k.key] = k;
  return map;
}

function toSaved(run: NonNullable<StepOutcome["run"]>): SavedRun {
  return { record: run.record, stats: run.stats, failed: run.failed };
}

/**
 * Runs one unit of the course: its steps in order, one at a time, then the
 * result. The page is prerendered with the first step's heading; the lesson
 * itself starts once saved settings and progress have loaded, at the step the
 * learner was on if they reloaded the page. By then the layout is known too,
 * and with it whether the learner needs the steps for a UK keyboard.
 */
export function LessonPlayer({ unit }: { unit: Unit }) {
  const hydrated = useHydrated();
  const stored = useProgress((s) => s.hydrated);
  const live = hydrated && stored;
  const layoutId = useSettings((s) => s.layout);
  const start = useMemo(() => (live ? loadPlace(unit) : freshPlace()), [live, unit]);
  const fitted = useMemo(() => unitFor(unit, layoutId), [unit, layoutId]);
  return <Player key={live ? "live" : "static"} unit={fitted} start={start} live={live} />;
}

function Player({ unit, start, live }: { unit: Unit; start: Place; live: boolean }) {
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legendSetting = useSettings((s) => s.legends);
  const sixFinger = useSettings((s) => s.sixFinger);
  const emulate = useSettings(emulates);
  const units = useProgress((s) => s.units);
  const profile = useProgress((s) => s.profile);

  const { list, ready: knowledgeReady, reload } = useKnowledge(layoutId);
  const knowledge = useMemo(() => byKey(list), [list]);
  const recorder = useMemo(() => new KnowledgeRecorder(layoutId), [layoutId]);

  const [place, setPlace] = useState(start);
  /** What the step on screen handed back when it finished; null while it is still going. */
  const [outcome, setOutcome] = useState<StepOutcome | null>(null);
  /** Counts "Try again", so the step starts afresh. */
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<"steps" | "saving" | "result">("steps");
  const [final, setFinal] = useState<Final | null>(null);

  const readyAt = useRef(0);
  /** When the step on screen was first shown, for the time spent on it. */
  const shownAt = useRef(0);
  const saving = useRef(false);
  const lastReview = useRef(new Map<string, boolean>());
  const primary = useRef<HTMLButtonElement>(null);

  const total = unit.steps.length;
  const index = Math.min(place.index, Math.max(0, total - 1));
  const step = unit.steps[index] as Step | undefined;

  // A run that has begun keeps its text. When the learner changes to a layout with another text, it starts again.
  const [madeFor, setMadeFor] = useState(layoutId);
  if (madeFor !== layoutId) {
    setMadeFor(layoutId);
    if (step?.kind === "type" && outcome === null && differsOnUk(unit, step)) setAttempt((n) => n + 1);
  }

  const legends = legendSetting === "auto" ? (live && isApple() ? "mac" : "pc") : legendSetting;
  const speed = showsSpeed(unit.stage);
  /** What the wording of a step depends on: the 6 key is taught for the finger the learner uses. */
  const look = useMemo(() => ({ unit, layout: getLayout(layoutId), sixFinger }), [unit, layoutId, sixFinger]);
  const ctx: StepContext = useMemo(
    () => ({
      unit,
      layout: getLayout(layoutId),
      shape,
      legends,
      sixFinger,
      emulate,
      recorder,
      knowledge,
      knowledgeReady,
      speed,
      review: (key, correct) => {
        // Doing a check twice in one sitting is one review, not two: only a changed answer counts.
        if (lastReview.current.get(key) === correct) return;
        lastReview.current.set(key, correct);
        // A right answer moves a key on only when its review is due; practising early is not a spaced review.
        const review = knowledge[key]?.review;
        if (correct && review && review.last !== null && review.due > Date.now()) return;
        recorder.add({ kind: "review", key, correct });
      },
    }),
    [unit, layoutId, shape, legends, sixFinger, emulate, recorder, knowledge, knowledgeReady, speed],
  );

  /** Writes what the learner has just shown they know, so typing never waits on the database. */
  const flush = useCallback(async () => {
    if (recorder.pending === 0) return;
    try {
      await recorder.flush(Date.now());
      reload();
    } catch {
      // The browser would not store it. The lesson carries on.
    }
  }, [recorder, reload]);

  // The first step is on screen from the moment the lesson starts.
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  // Leaving the page part-way still keeps what was learned.
  useEffect(
    () => () => {
      if (recorder.pending > 0) void recorder.flush(Date.now()).catch(() => {});
    },
    [recorder],
  );

  const handleDone = useCallback(
    (o: StepOutcome) => {
      readyAt.current = performance.now();
      setOutcome(o);
      void flush();
    },
    [flush],
  );

  const current: StepOutcome | null = step ? (outcome ?? (nothingToDo(step) ? { result: unmeasured(step) } : null)) : null;
  const canAdvance = live && phase === "steps" && current !== null;
  const failed = current?.result.passed === false;

  const finishUnit = async (results: Place["results"], runs: Place["runs"]) => {
    if (saving.current) return;
    saving.current = true;
    setPhase("saving");
    const now = Date.now();

    const done: StepResult[] = unit.steps.flatMap((s) => (results[s.id] ? [results[s.id]] : []));
    const summary = summarizeUnit(done);
    const passed = unitPassed(unit.steps, results);
    const stars = starsFor({ checkPassed: passed, quizAccuracy: summary.accuracy, wpm: summary.wpm, speedGoal: unit.speedGoal });

    // Read before this run is saved. Doing a learned unit again is practice: it must not put off the
    // reviews its keys are waiting for, so the day's wait for a first review starts only the first time.
    const learnedBefore = useProgress.getState().units[unit.id]?.checkPassed === true;

    let saved: KeyKnowledge[] = [];
    try {
      await recorder.flush(now);
      await introduceKeys(layoutId, unit.newKeys, now, { again: learnedBefore });
      // As every screen shows them: a capital shares the Place and Finger lights of its key.
      saved = await loadKnowledge(layoutId);
    } catch {
      // Without storage there are no lights to show, but the unit still ends properly.
    }

    // The unit and all of its steps are saved in one write. With the site open in a second tab, a
    // burst of separate writes can be undone by that tab echoing an older copy back.
    const progress = useProgress.getState();
    const lessons = { ...progress.lessons };
    for (const r of done) {
      // A key check that was not passed is not done yet.
      if (!r.passed) continue;
      lessons[r.id] = mergeLesson(lessons[r.id], { accuracy: accuracyOf(r.correct, r.total) ?? 100, wpm: r.wpm ?? 0, at: now });
    }
    const unitResult = {
      stars,
      checkPassed: passed,
      accuracy: summary.accuracy ?? (passed ? 100 : 0),
      wpm: summary.wpm,
      at: now,
    };
    progress.patch({ units: { ...progress.units, [unit.id]: mergeUnit(progress.units[unit.id], unitResult) }, lessons });

    let xp = 0;
    let order = 0;
    // Per-key statistics are kept by character, and the number pad shares its characters with the number row.
    const learn = unit.stage !== "numpad";
    for (const s of unit.steps) {
      const run = runs[s.id];
      if ((s.kind !== "type" && s.kind !== "check") || !run) continue;
      // The history and the certificate say what the lesson said: each slip counted once.
      const score = results[s.id];
      const accuracy = (score && accuracyOf(score.correct, score.total)) ?? run.stats.accuracy;
      try {
        const completed = await completeRun({
          kind: "lesson",
          mode: s.id,
          run: { ...run, stats: { ...run.stats, accuracy } },
          info: { unit: unit.id },
          learn,
          missedWords: missedWordsIn(unit, s),
          at: now + order++,
        });
        xp += completed.award.xp;
      } catch {
        // One result could not be stored; the rest still are.
      }
    }
    // A unit with no typing to save (the keyboard tour, the editing keys) is still practice: it counts
    // towards the day as one run. Not a checkpoint: its saved runs are read as tests for the certificate.
    if (order === 0 && unit.kind !== "checkpoint") {
      const run = unitRun(done);
      if (run.stats.durationMs > 0) {
        try {
          const completed = await completeRun({ kind: "lesson", mode: unit.id, run, info: { unit: unit.id }, learn: false, at: now });
          xp += completed.award.xp;
        } catch {
          // The unit still counts as learned; only its time is not added to the day.
        }
      }
    }

    clearPlace(unit.id);
    reload();
    // The address is read here, long after the page has loaded, and not while the page is drawn: the
    // prerendered page knows no address, and on a move from another page it changes after the first draw.
    const from = openedFrom(window.location.search);
    setFinal({ stars, passed, accuracy: summary.accuracy, wpm: summary.wpm, xp, knowledge: byKey(saved), from });
    setPhase("result");
    window.scrollTo(0, 0);
  };

  /** Moves to another step, or ends the unit after the last one. */
  const goTo = (to: number, results: Place["results"], runs: Place["runs"]) => {
    if (to >= total) {
      void finishUnit(results, runs);
      return;
    }
    const next: Place = { index: Math.max(0, to), results, runs };
    setPlace(next);
    savePlace(unit.id, next);
    setOutcome(null);
    setAttempt(0);
    readyAt.current = performance.now();
    shownAt.current = readyAt.current;
    window.scrollTo(0, 0);
  };

  const advance = () => {
    if (!step || !current || phase !== "steps") return;
    // A step with something to do ends when it is done; reading ends when the learner moves on.
    const endedAt = outcome ? readyAt.current : performance.now();
    const ms = Math.max(0, Math.round(endedAt - shownAt.current));
    const results = { ...place.results, [step.id]: { ...current.result, ms } };
    const runs = current.run ? { ...place.runs, [step.id]: toSaved(current.run) } : place.runs;
    goTo(index + 1, results, runs);
  };

  const skip = () => {
    if (phase === "steps") goTo(index + 1, place.results, place.runs);
  };

  const back = () => {
    if (phase === "steps" && index > 0) goTo(index - 1, place.results, place.runs);
  };

  const tryAgain = () => {
    setOutcome(null);
    setAttempt((n) => n + 1);
    readyAt.current = performance.now();
  };

  const startOver = () => {
    saving.current = false;
    lastReview.current.clear();
    clearPlace(unit.id);
    setPlace(freshPlace());
    setOutcome(null);
    setAttempt((n) => n + 1);
    setFinal(null);
    setPhase("steps");
    readyAt.current = performance.now();
    shownAt.current = readyAt.current;
    window.scrollTo(0, 0);
  };

  // Enter or Space moves on from a finished step (or has another go at a failed check), wherever the
  // focus is not on a control of its own.
  const actions = useLatest({ primary: failed ? tryAgain : advance });
  useEffect(() => {
    if (!canAdvance) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (e.ctrlKey || e.metaKey || e.altKey || isControl(e.target) || isElsewhere(e)) return;
      e.preventDefault();
      if (e.repeat || performance.now() - readyAt.current < GUARD_MS) return;
      actions.current.primary();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canAdvance, actions]);

  // Once a step is finished, the button that moves on takes the focus, unless the learner has put it elsewhere.
  useEffect(() => {
    if (!canAdvance) return;
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) primary.current?.focus({ preventScroll: true });
    }, GUARD_MS);
    return () => window.clearTimeout(timer);
  }, [canAdvance, index, attempt]);

  const showResult = phase === "result" && final !== null;

  return (
    <div className={`flex flex-1 flex-col ${css.lesson} ${showResult ? "pb-6" : ""}`}>
      <header className={`flex flex-col ${css.top}`}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/learn/"
              className="dim-while-typing inline-flex shrink-0 items-center gap-1.5 rounded-md py-1 pr-1 text-sm text-sub hover:text-text"
            >
              <ArrowLeft aria-hidden className="size-4" />
              Course
            </Link>
            <h1 className="min-w-0 text-base font-medium text-text">
              <span className="font-mono text-sub">Unit {unit.number}</span>
              <span aria-hidden className="px-2 text-sub">
                ·
              </span>
              {unit.title}
            </h1>
          </div>
          {step && !showResult && (
            <p className="font-mono text-sm tabular-nums text-sub">
              Step {index + 1} of {total}
            </p>
          )}
        </div>
        <StepBar total={total} index={index} finished={phase !== "steps"} />
      </header>

      {showResult ? (
        <UnitResult
          unit={unit}
          stars={final.stars}
          passed={final.passed}
          accuracy={final.accuracy}
          wpm={speed ? final.wpm : null}
          xp={final.xp}
          knowledge={final.knowledge}
          next={unitAfter(unit.id, units, profile)}
          from={final.from}
          onAgain={startOver}
        />
      ) : phase === "saving" || !step ? (
        <p role="status" className="py-16 text-center text-sub">
          {step ? "Saving your progress…" : "This unit has no steps yet."}
        </p>
      ) : (
        <>
          <div aria-live="polite" className={`mx-auto flex w-full max-w-3xl flex-col text-center ${css.heading}`}>
            <h2 className={`text-2xl font-semibold tracking-tight text-text sm:text-3xl ${css.title}`}>{step.title}</h2>
            <p className={`text-lg text-sub ${css.instruction}`}>{live ? instructionOf(step, look) : step.instruction}</p>
          </div>

          {live && needsKeyboard(step) && (
            <PhoneCard path={`/learn/${unit.id}/`} lesson className="dim-while-typing mx-auto max-w-3xl" />
          )}

          <div className="flex-1">
            {live ? (
              <StepView key={`${step.id}#${attempt}`} step={step} ctx={ctx} onDone={handleDone} />
            ) : step.kind === "read" && !differsOnUk(unit, step) ? (
              <ReadStep step={step} ctx={ctx} />
            ) : (
              <p className="py-16 text-center text-sub">Getting your lesson ready…</p>
            )}
          </div>

          {live && (
            // The background stays solid while the buttons on it step back for the typing: text may run under it.
            <footer className={css.footer}>
              <div className="dim-while-typing flex min-h-10 flex-wrap items-center justify-between gap-3">
                <div>
                  {index > 0 && (
                    <Button variant="ghost" onClick={back}>
                      <ArrowLeft aria-hidden className="size-4" />
                      Back
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  {current === null ? (
                    <Button variant="ghost" onClick={skip}>
                      Skip this step
                    </Button>
                  ) : (
                    <>
                      <span className="hidden text-sm text-sub sm:inline">
                        Press Enter or Space to {failed ? "try again" : "go on"}
                      </span>
                      {step.kind !== "read" && outcome !== null && (
                        <Button ref={failed ? primary : undefined} variant={failed ? "primary" : "secondary"} onClick={tryAgain}>
                          <RotateCcw aria-hidden className="size-4" />
                          Try again
                        </Button>
                      )}
                      <Button ref={failed ? undefined : primary} variant={failed ? "secondary" : "primary"} onClick={advance}>
                        {index + 1 >= total ? "Finish" : "Next"}
                        <ArrowRight aria-hidden className="size-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </footer>
          )}
        </>
      )}
      {live && <UkQuestion calm={phase !== "steps" || !step || !isTyped(step) || outcome !== null} />}
    </div>
  );
}
