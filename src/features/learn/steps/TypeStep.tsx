"use client";

import { useRef, useState } from "react";
import type { HintMode, TypeStep as TypeStepDef } from "@/content/curriculum/types";
import { isCorrectShift, shiftSideFor, type ShiftSide } from "@/content/keyboard";
import { TypingSession } from "@/engine/session";
import type { OnError, Token } from "@/engine/types";
import { TypingArea, useRun, type FinishedRun, type Keystroke, type Live } from "@/features/typing";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Stat } from "@/ui";
import { isHinted, resolveHint } from "../knowledge";
import { accuracyOf, lastAttempt, typedScore } from "../scoring";
import {
  HandsPicture,
  KeyPicture,
  Notice,
  codesOf,
  createStore,
  fingersFor,
  storedAs,
  targetOf,
  useStore,
  type PressFlash,
  type StepContext,
  type StepProps,
  type Store,
} from "./shared";

type ShownHint = Exclude<HintMode, "auto">;

/** What the pictures under the text show; it changes on every keystroke, so it lives outside React state. */
interface HintState {
  /** The character to press next; null when the text is finished. */
  next: string | null;
  pressed: PressFlash | null;
  /** True while a mistake has brought the full hint back for one key. */
  rescued: boolean;
}

/** "Use the left Shift for this one…": the reminder for a capital typed with the wrong Shift key. */
export function shiftReminder(side: ShiftSide): string {
  return `Use the ${side} Shift for this one: Shift is held by the hand that is not typing the letter.`;
}

function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Time left and accuracy so far, kept small and out of the way. */
function LiveLine({
  store,
  showAccuracy,
  seconds,
}: {
  store: Store<Live | null>;
  showAccuracy: boolean;
  seconds?: number;
}) {
  const live = useStore(store);
  const left = live?.remainingMs ?? (seconds ? seconds * 1000 : null);
  return (
    <div className="flex h-6 items-center justify-between font-mono text-sm tabular-nums text-sub" aria-hidden>
      <span>{left !== null ? clock(left) : ""}</span>
      <span>{showAccuracy && live && live.elapsedMs > 0 ? `${Math.round(live.accuracy)}%` : ""}</span>
    </div>
  );
}

/** The keyboard and hands under the text, drawn as far as the hint mode allows. */
function HintPictures({ ctx, store, mode }: { ctx: StepContext; store: Store<HintState>; mode: ShownHint }) {
  const showHands = useSettings((s) => s.showHands);
  const { next, pressed, rescued } = useStore(store);
  const shown: ShownHint = rescued ? "full" : mode;
  if (shown === "hidden") return null;

  const board = ctx.unit.stage === "numpad" ? "numpad" : "main";
  if (shown === "blank") return <KeyPicture ctx={ctx} board={board} blank label="Keyboard with no letters" />;

  const found = next === null ? null : targetOf(ctx, next);
  // Space and Enter are not on the number pad picture, so nothing is lit for them there.
  const target = found && found.board === board ? found : null;
  return (
    <div className="flex flex-col items-center gap-6">
      {shown === "full" && (
        <KeyPicture ctx={ctx} board={board} next={codesOf(target)} pressed={pressed} shifted={target?.shiftCode != null} />
      )}
      {(shown === "finger" || showHands) && <HandsPicture active={fingersFor(found)} />}
    </div>
  );
}

export interface TypingRunProps {
  ctx: StepContext;
  /** Identifies the text; a new id starts a new run. */
  id: string;
  tokens: Token[];
  onError: OnError;
  lines: number;
  /** Stop after this many seconds instead of at the end of the text. */
  seconds?: number;
  mode: ShownHint;
  /** Bring the full hint back after a mistake, until the next right key ("hints off" practice). */
  rescue?: boolean;
  shiftCheck?: boolean;
  label?: string;
  onFinish(run: FinishedRun, extra: { wrongShift: number }): void;
}

/**
 * One piece of lesson typing: the text, the pictures the hint mode allows, a
 * quiet accuracy readout, and a record of every first try at a key.
 */
export function TypingRun({
  ctx,
  id,
  tokens,
  onError,
  lines,
  seconds,
  mode,
  rescue = false,
  shiftCheck = false,
  label,
  onFinish,
}: TypingRunProps) {
  const showAccuracy = useSettings((s) => s.liveAccuracy);
  const { session } = useRun(
    () => new TypingSession(tokens, { onError, end: seconds ? { kind: "time", seconds } : { kind: "text" } }),
    id,
  );
  const [hint] = useState(() => createStore<HintState>({ next: session.expected(), pressed: null, rescued: false }));
  const [live] = useState(() => createStore<Live | null>(null));
  const [shiftNote, setShiftNote] = useState<ShiftSide | null>(null);
  const [padNote, setPadNote] = useState(false);
  const wrongShift = useRef(0);
  const onPad = ctx.unit.stage === "numpad";

  const onKeystroke = (k: Keystroke) => {
    const before = hint.get();

    // Only the first try at a position says whether the key is known.
    const attempt = lastAttempt(session.log);
    if (attempt && attempt.first && attempt.key !== null && attempt.key.trim() !== "") {
      const hinted = isHinted(before.rescued ? "full" : mode);
      // A number-pad key is saved under its own name, apart from the number row's key with the same character.
      const stored = onPad ? storedAs(ctx, attempt.key) : attempt.key;
      // The right number made on the number row says nothing about the pad key.
      const elsewhere = stored !== attempt.key && k.meta.code !== undefined && !k.meta.code.startsWith("Numpad");
      if (!(elsewhere && attempt.correct)) {
        ctx.recorder.add({ kind: "press", key: stored, correct: attempt.correct, hinted });
      }
    }

    hint.set({
      next: k.next,
      pressed: k.meta.code ? { code: k.meta.code, correct: k.correct, at: performance.now() } : null,
      rescued: rescue && !k.correct,
    });

    if (!k.correct || !k.expected) return;
    // An on-screen keyboard has no left and right Shift, so the check needs a physical key.
    if (shiftCheck && k.meta.code) {
      const wanted = shiftSideFor(ctx.layout, k.expected);
      if (wanted !== null) {
        const wrong = !isCorrectShift(ctx.layout, k.expected, k.meta.shift);
        if (wrong) wrongShift.current += 1;
        setShiftNote(wrong ? wanted : null);
      }
    }
    if (onPad && k.meta.code) {
      // The page cannot see fingers, but it can see which key made the number.
      const padKey = targetOf(ctx, k.expected)?.board === "numpad";
      if (padKey) setPadNote(!k.meta.code.startsWith("Numpad"));
    }
  };

  const reminder = shiftNote ? shiftReminder(shiftNote) : padNote ? "Use the number pad for this one, not the number row." : "";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div>
        <LiveLine store={live} showAccuracy={showAccuracy} seconds={seconds} />
        <TypingArea
          session={session}
          lines={lines}
          label={label}
          onKeystroke={onKeystroke}
          onLive={live.set}
          onFinish={(run) => onFinish(run, { wrongShift: wrongShift.current })}
        />
      </div>
      {(shiftCheck || onPad) && <Notice tone="main">{reminder}</Notice>}
      <HintPictures ctx={ctx} store={hint} mode={mode} />
    </div>
  );
}

/** What to say about a finished piece of typing. */
function verdict(accuracy: number): string {
  if (accuracy >= 98) return "Clean typing. Keep that calm pace.";
  if (accuracy >= 95) return "Nice and accurate.";
  if (accuracy >= 90) return "Good. Go a little slower and it will be cleaner.";
  return "Slow right down and aim for the right key every time. Speed comes later.";
}

/** The numbers shown when a piece of typing ends. */
export function RunSummary({
  run,
  speed,
  wrongShift = 0,
  note,
}: {
  run: FinishedRun;
  speed: boolean;
  wrongShift?: number;
  note?: string;
}) {
  // A capital made with the wrong Shift key counts as a slip, here as in the step's score.
  const score = typedScore(run.stats.keystrokes, wrongShift);
  const accuracy = wrongShift > 0 ? (accuracyOf(score.correct, score.total) ?? run.stats.accuracy) : run.stats.accuracy;
  return (
    <div className="flex flex-col items-center gap-6 text-center" role="status">
      <div className="flex flex-wrap items-end justify-center gap-10">
        <Stat label="accuracy" value={`${Math.round(accuracy)}%`} accent size="lg" />
        {speed && <Stat label="wpm" value={Math.round(run.stats.wpm)} size="lg" />}
      </div>
      <p className="max-w-xl text-lg text-text">{verdict(accuracy)}</p>
      {wrongShift > 0 && (
        <p className="max-w-xl text-sub">
          {wrongShift === 1 ? "One capital was" : `${wrongShift} capitals were`} typed with the wrong Shift key.{" "}
          {wrongShift === 1 ? "It counts as a slip" : "Each one counts as a slip"}: Shift is held by the hand that is not
          typing the letter.
        </p>
      )}
      {note && <p className="text-sm text-sub">{note}</p>}
    </div>
  );
}

/** The unique characters of a text, for working out which keys are in play. */
function charsOf(tokens: readonly Token[]): string[] {
  return [...new Set(tokens.flatMap((t) => [...t.text]))];
}

/**
 * Something to type. How much the keyboard and hands give away follows the
 * step's hint mode, or the learner's own progress with these keys when the
 * mode is "auto"; it is settled once, when the step starts.
 */
export function TypeStep({ step, ctx, onDone }: StepProps<TypeStepDef>) {
  const lessonOnError = useSettings((s) => s.lessonOnError);
  const [done, setDone] = useState<{ run: FinishedRun; wrongShift: number } | null>(null);

  const resolve = (): ShownHint | null => {
    if (step.hint !== "auto") return step.hint;
    if (!ctx.knowledgeReady) return null;
    // Looked up under the names the keys are saved by, so the number pad fades its own hints.
    const keys = (step.focus.length > 0 ? step.focus : charsOf(step.tokens)).map((key) => storedAs(ctx, key));
    return resolveHint(step.hint, ctx.knowledge, keys);
  };
  const [mode, setMode] = useState<ShownHint | null>(resolve);
  // "auto" has to wait for the learner's saved progress with these keys.
  if (mode === null && ctx.knowledgeReady) setMode(resolve());

  // The learner's own mistake rule applies to practice; scored steps keep the unit's rule so stars stay fair.
  const custom = lessonOnError !== DEFAULT_SETTINGS.lessonOnError;
  const [onError] = useState<OnError>(() => (custom && !step.scored ? lessonOnError : step.onError));

  if (done) {
    return (
      <RunSummary
        run={done.run}
        speed={ctx.speed}
        wrongShift={done.wrongShift}
        note={step.scored ? "This one counts towards your stars." : undefined}
      />
    );
  }
  if (mode === null) return <div className="h-40" aria-hidden />;

  return (
    <TypingRun
      ctx={ctx}
      id={step.id}
      tokens={step.tokens}
      onError={onError}
      lines={step.lines}
      seconds={step.seconds}
      mode={mode}
      rescue={step.purpose === "hintsOff"}
      shiftCheck={step.shiftCheck}
      label={`${step.title}. Type the text shown.`}
      onFinish={(run, { wrongShift }) => {
        setDone({ run, wrongShift });
        const score = typedScore(run.stats.keystrokes, wrongShift);
        onDone({
          result: {
            id: step.id,
            kind: "type",
            scored: step.scored,
            correct: score.correct,
            total: score.total,
            wpm: run.stats.wpm,
            passed: true,
          },
          // Every piece of typing is saved when the unit ends: practice counts towards the day too.
          run,
        });
      }}
    />
  );
}
