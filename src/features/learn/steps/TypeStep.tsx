"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { HintMode, TypeStep as TypeStepDef } from "@/content/curriculum/types";
import { TypingSession } from "@/engine/session";
import type { OnError, Token } from "@/engine/types";
import { TypingArea, useRun, type FinishedRun, type Keystroke, type Live } from "@/features/typing";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Stat } from "@/ui";
import { isHinted, resolveHint } from "../knowledge";
import css from "../lesson.module.css";
import { accuracyOf, accuracySoFar, lastAttempt, typedScore } from "../scoring";
import {
  HandsPicture,
  KeyPicture,
  Notice,
  Scene,
  codesOf,
  createStore,
  fingersFor,
  isCapital,
  shiftReminder,
  shiftSideOfPress,
  shiftSlipWords,
  storedAs,
  targetOf,
  useLowWindow,
  useStore,
  type PressFlash,
  type ShiftSlips,
  type StepContext,
  type StepProps,
  type Store,
} from "./shared";

export { shiftReminder, type ShiftSlips } from "./shared";

type ShownHint = Exclude<HintMode, "auto">;

/** What the pictures under the text show; it changes on every keystroke, so it lives outside React state. */
interface HintState {
  /** The character to press next; null when the text is finished. */
  next: string | null;
  pressed: PressFlash | null;
  /** True while a mistake has brought the full hint back for one key. */
  rescued: boolean;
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
      <span>{showAccuracy && live && live.elapsedMs > 0 ? `${Math.floor(live.accuracy)}%` : ""}</span>
    </div>
  );
}

/**
 * The keyboard and hands under the text, drawn as far as the hint mode allows.
 * `rows` is how many rows of text stand above them, and `note` what is said
 * about the last key: it stands with the pictures.
 */
function HintPictures({
  ctx,
  store,
  mode,
  rows,
  note,
}: {
  ctx: StepContext;
  store: Store<HintState>;
  mode: ShownHint;
  rows: number;
  note: ReactNode;
}) {
  const showHands = useSettings((s) => s.showHands);
  const { next, pressed, rescued } = useStore(store);
  const shown: ShownHint = rescued ? "full" : mode;
  if (shown === "hidden") return note;

  const board = ctx.unit.stage === "numpad" ? "numpad" : "main";
  const found = next === null ? null : targetOf(ctx, next);
  // Space and Enter are not on the number pad picture, so nothing is lit for them there.
  const target = found && found.board === board ? found : null;
  const size: CSSProperties & Record<"--rows", number> = { "--rows": rows };
  return (
    <Scene
      className={`${css.typing} ${note ? css.noted : ""}`}
      style={size}
      keys={
        shown === "blank" ? (
          <KeyPicture ctx={ctx} board={board} blank label="Keyboard with no letters" />
        ) : shown === "full" ? (
          <KeyPicture ctx={ctx} board={board} next={codesOf(target)} pressed={pressed} shifted={target?.shiftCode != null} />
        ) : null
      }
      hands={(shown === "finger" || (shown === "full" && showHands)) && <HandsPicture active={fingersFor(found)} />}
    >
      {note}
    </Scene>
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
  /**
   * True when `mode` follows the learner's own progress with these keys (an
   * "auto" step): only then do the presses move the keys' hint levels. A run
   * that sets its hints itself leaves them alone.
   */
  fade?: boolean;
  /** Check that Shift is held by the hand that is not pressing the key. Never applies to number-pad keys. */
  shiftCheck?: boolean;
  label?: string;
  onFinish(run: FinishedRun, extra: ShiftSlips): void;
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
  fade = false,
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
  /** The reminder for the last character that needed Shift; empty when the right one was held. */
  const [shiftNote, setShiftNote] = useState("");
  const [padNote, setPadNote] = useState(false);
  const slips = useRef<ShiftSlips>({ wrongShift: 0, wrongCapitals: 0 });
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
        ctx.recorder.add({ kind: "press", key: stored, correct: attempt.correct, hinted, fade });
      }
    }

    hint.set({
      next: k.next,
      pressed: k.meta.code ? { code: k.meta.code, correct: k.correct, at: performance.now() } : null,
      rescued: rescue && !k.correct,
    });

    // An on-screen keyboard has no left and right Shift and no number pad, so both checks need a physical key.
    if (!(shiftCheck || onPad) || !k.correct || !k.expected || !k.meta.code) return;
    const target = targetOf(ctx, k.expected);
    if (shiftCheck) {
      // Asked of the key as this unit types it: on the number pad + and * need no Shift.
      const wanted = shiftSideOfPress(ctx, target, k.meta.code);
      if (wanted !== null) {
        // No Shift at all (Caps Lock made the capital) is as wrong as the Shift of the same hand.
        const wrong = k.meta.shift !== wanted;
        if (wrong) {
          slips.current.wrongShift += 1;
          if (isCapital(k.expected)) slips.current.wrongCapitals += 1;
        }
        setShiftNote(wrong ? shiftReminder(wanted, k.expected) : "");
      }
    }
    // The page cannot see fingers, but it can see which key made the number.
    if (onPad && target?.board === "numpad") setPadNote(!k.meta.code.startsWith("Numpad"));
  };

  const reminder = shiftNote || (padNote ? "Use the number pad for this one, not the number row." : "");
  // Three rows of text and a keyboard do not fit in a low window. Two rows show the line being typed all the same.
  const low = useLowWindow();
  const rows = low && (mode !== "hidden" || rescue) ? Math.min(lines, 2) : lines;

  return (
    <div className={css.typed}>
      <div className="mx-auto w-full max-w-4xl">
        <LiveLine store={live} showAccuracy={showAccuracy} seconds={seconds} />
        <TypingArea
          session={session}
          lines={rows}
          label={label}
          onKeystroke={onKeystroke}
          // Backspace took a character away: the pictures go back to the key the text wants now.
          onErase={(next) => hint.set({ ...hint.get(), next })}
          onLive={(now) => live.set({ ...now, accuracy: accuracySoFar(session, slips.current.wrongShift) })}
          onFinish={(run) => onFinish(run, { ...slips.current })}
        />
      </div>
      <HintPictures
        ctx={ctx}
        store={hint}
        mode={mode}
        rows={rows}
        note={(shiftCheck || onPad) && <Notice tone="main">{reminder}</Notice>}
      />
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

/**
 * The accuracy of a piece of typing as its score counts it: each slip once, and
 * a character made with the wrong Shift key printed right, but is a slip all
 * the same.
 */
export function slipAccuracy(run: FinishedRun, wrongShift: number): number {
  const score = typedScore(run.stats, wrongShift);
  return accuracyOf(score.correct, score.total) ?? run.stats.accuracy;
}

/** The numbers shown when a piece of typing ends. */
export function RunSummary({
  run,
  speed,
  wrongShift = 0,
  wrongCapitals = wrongShift,
  note,
}: {
  run: FinishedRun;
  speed: boolean;
  /** Characters typed with the wrong Shift key. */
  wrongShift?: number;
  /** How many of them were capital letters. Left out, all of them. */
  wrongCapitals?: number;
  note?: string;
}) {
  // A character made with the wrong Shift key counts as a slip, here as in the step's score.
  const accuracy = slipAccuracy(run, wrongShift);
  return (
    <div className="flex flex-col items-center gap-6 text-center" role="status">
      <div className="flex flex-wrap items-end justify-center gap-10">
        <Stat label="accuracy" value={`${Math.floor(accuracy)}%`} accent size="lg" />
        {speed && <Stat label="wpm" value={Math.round(run.stats.wpm)} size="lg" />}
      </div>
      <p className="max-w-xl text-lg text-text">{verdict(accuracy)}</p>
      {wrongShift > 0 && <p className="max-w-xl text-sub">{shiftSlipWords({ wrongShift, wrongCapitals })}</p>}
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
  const [done, setDone] = useState<{ run: FinishedRun; slips: ShiftSlips } | null>(null);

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
        wrongShift={done.slips.wrongShift}
        wrongCapitals={done.slips.wrongCapitals}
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
      // Only a step that shows each key at its own hint level moves those levels.
      fade={step.hint === "auto"}
      shiftCheck={step.shiftCheck}
      label={`${step.title}. Type the text shown.`}
      onFinish={(run, slips) => {
        setDone({ run, slips });
        const score = typedScore(run.stats, slips.wrongShift);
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
