"use client";

import { RotateCcw, Volume2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isCorrectShift, shiftSideFor } from "@/content/keyboard";
import type { Layout } from "@/content/types";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { Token } from "@/engine/types";
import { isCapital, shiftReminder } from "@/features/learn/steps/shared";
import { speak, stopSpeaking } from "@/features/recall/speech";
import { LiveLine, type LiveLineHandle } from "@/features/test/LiveLine";
import { TypingArea, type FinishedRun, type Keystroke, type Live, type TypingAreaHandle } from "@/features/typing";
import { useSettings } from "@/store/settings";
import { Button, Kbd, toast } from "@/ui";
import { bestPart, mergeRuns } from "./merge";
import { PaceBars, type PaceBarsHandle } from "./PaceBars";
import type { Built, Play } from "./types";
import { useEnterKey } from "./useEnter";

export type Run = Pick<FinishedRun, "record" | "stats" | "failed">;

/** What the runner noticed while the run was typed, for the result's extra lines. */
export interface RunExtras {
  /** Speed of each part, for runs typed in parts. */
  partWpms?: number[];
  /** Characters typed with the wrong Shift key. */
  wrongShift: number;
  /** How many of them were capital letters; the rest were symbols such as ? and :. */
  wrongCapitals?: number;
  offPad: number;
}

/** Everything one run needs, worked out once by the player. */
export interface Plan {
  built: Built;
  /** A fixed text, cut into the pieces it is typed in (one piece for most modes). */
  parts: Token[][] | null;
  /** The session of a stream run, made together with its stream so a restart gets a fresh one. */
  stream: TypingSession | null;
  play: Play;
}

/** Hides text that has not been typed yet (dictation, memory). Typed letters stay visible, wrong ones marked. */
const UNSEEN_CSS = ".pr-unseen .ty-letter:not(.ty-correct):not(.ty-incorrect):not(.ty-extra){color:transparent}";

/** What a part is called in each mode typed in parts. */
const PART_NAME: Readonly<Record<string, string>> = { bursts: "Burst", dictation: "Sentence", memory: "Line" };

/** The screen before the first part of a mode that speaks or runs a timer: it starts on a press. */
function Gate({ label, about, onGo }: { label: string; about: string; onGo(): void }) {
  useEnterKey(onGo);
  return (
    <div className="flex flex-col items-center gap-5 py-6 text-center">
      <p className="max-w-xl text-sub">{about}</p>
      <Button variant="primary" size="lg" onClick={onGo}>
        {label} <Kbd>Enter</Kbd>
      </Button>
    </div>
  );
}

/** Between two parts: how the last one went, and a press to start the next. */
function Between({
  modeId,
  name,
  index,
  runs,
  onNext,
}: {
  modeId: string;
  name: string;
  /** The part just finished, counting from 0. */
  index: number;
  runs: readonly FinishedRun[];
  onNext(): void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEnterKey(onNext);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const last = runs[runs.length - 1];
  const best = bestPart(runs.map((r) => r.stats.wpm));
  const showText = modeId !== "bursts";
  const wpm = Math.round(last.stats.wpm);
  const accuracy = Math.floor(last.stats.accuracy);

  return (
    <div className="flex flex-col items-center gap-5 py-4 text-center">
      {/* Focused for screen readers; the same numbers are shown just below. */}
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">
        {name} {index + 1} done: {wpm} words per minute, {accuracy} percent accuracy. Press Enter for the next one.
      </h2>
      <p className="text-lg text-text" aria-hidden>
        {name} {index + 1}: <span className="font-mono tabular-nums text-main">{wpm}</span> wpm,{" "}
        <span className="font-mono tabular-nums text-main">{accuracy}%</span>
        {!showText && best && (
          <span className="text-sub">
            {" "}
            · best so far <span className="font-mono tabular-nums text-text">{Math.round(best.wpm)}</span>
          </span>
        )}
      </p>
      {showText && (
        <p className="max-w-3xl font-mono text-xl leading-relaxed">
          {last.record.words.map((w, i) => {
            const right = w.typed === w.target;
            return (
              <span key={i}>
                <span className={right ? "text-text" : "text-error underline decoration-2 underline-offset-4"}>{w.target}</span>
                {!right && <span className="ml-1 text-sm text-sub">({w.typed === "" ? "left out" : `you typed ${w.typed}`})</span>}{" "}
              </span>
            );
          })}
        </p>
      )}
      <Button variant="primary" onClick={onNext}>
        Next {name.toLowerCase()} <Kbd>Enter</Kbd>
      </Button>
    </div>
  );
}

/**
 * One run of a practice mode: the text, the live line and pace bars above it,
 * and the mode's own behaviour (hidden text, speech, a look-then-hide timer,
 * Shift and number-pad reminders). A run typed in parts is joined into one
 * before it is handed back through `onDone`.
 */
export function Runner({
  plan,
  modeId,
  title,
  layout,
  autoFocus,
  focusTick,
  showWpm,
  showAccuracy,
  lookSeconds,
  onDone,
  onNew,
}: {
  plan: Plan;
  modeId: string;
  title: string;
  layout: Layout;
  autoFocus: boolean;
  /** Changes when the text should take the keyboard focus back, for example after a dialog has closed. */
  focusTick: number;
  showWpm: boolean;
  showAccuracy: boolean;
  /** How long the memory mode shows a line. */
  lookSeconds: number;
  onDone(run: Run, extras: RunExtras): void;
  /** A new text (the restart button after the text: Tab, then Enter). */
  onNew(): void;
}) {
  const { built, parts, stream, play } = plan;
  const multi = parts !== null && parts.length > 1;
  const name = PART_NAME[modeId] ?? "Part";

  const [part, setPart] = useState(0);
  const [phase, setPhase] = useState<"gate" | "typing" | "between">(multi && play.gate ? "gate" : "typing");
  /** The parts finished so far, for the screen between two parts. */
  const [finished, setFinished] = useState<FinishedRun[]>([]);
  /** Which index finger the learner uses for 6: the Shift key for ^ is on the other hand. */
  const sixFinger = useSettings((s) => s.sixFinger);
  /** The reminder for the last character that needed Shift; empty when the right one was held. */
  const [shiftNote, setShiftNote] = useState("");
  const [padNote, setPadNote] = useState(false);
  /** Memory: true once the look at the line is over. */
  const [looked, setLooked] = useState(false);
  const [left, setLeft] = useState(lookSeconds);
  /** Dictation: the browser could not speak, so the sentence is shown instead. */
  const [mute, setMute] = useState(false);

  const done = useRef<FinishedRun[]>([]);
  const counts = useRef({ wrongShift: 0, wrongCapitals: 0, offPad: 0 });
  const veiled = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<TypingAreaHandle>(null);
  const liveRef = useRef<LiveLineHandle>(null);
  const paceRef = useRef<PaceBarsHandle>(null);

  const session = useMemo(
    () => stream ?? new TypingSession(parts?.[part] ?? [], built.session),
    [stream, parts, part, built.session],
  );

  // Memory: count down the look at the line, then hide it.
  useEffect(() => {
    if (!play.reveal || phase !== "typing" || looked) return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, lookSeconds - Math.floor((performance.now() - started) / 1000));
      setLeft(remaining);
      if (remaining === 0) setLooked(true);
    }, 200);
    return () => window.clearInterval(timer);
  }, [play.reveal, phase, part, looked, lookSeconds]);

  useEffect(() => {
    if (!play.speak) return;
    return () => stopSpeaking();
  }, [play.speak]);

  useEffect(() => {
    if (focusTick === 0) return;
    // Wait a moment: a closing dialog hands the focus back to where it was first.
    const timer = window.setTimeout(() => areaRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [focusTick]);

  const say = (index: number) => {
    const text = (parts?.[index] ?? []).map((t) => t.text).join(" ");
    speak(text, () => {
      setMute(true);
      toast("Your browser could not read that aloud, so the sentence is shown instead.", "error");
    });
  };

  const begin = (index: number) => {
    setPart(index);
    setLooked(false);
    setLeft(lookSeconds);
    setPhase("typing");
    if (play.speak) say(index);
  };

  /** Read ahead: the word being typed is hidden from its first letter until it is sent. */
  const veil = () => {
    const words = wrapRef.current?.querySelectorAll<HTMLElement>(".ty-word");
    if (!words) return;
    const at = session.wordIndex;
    const hide = session.status === "running" && (session.words[at]?.typed.length ?? 0) > 0;
    if (veiled.current !== null && (veiled.current !== at || !hide)) {
      words[veiled.current]?.style.removeProperty("visibility");
      veiled.current = null;
    }
    if (hide && veiled.current === null) {
      words[at]?.style.setProperty("visibility", "hidden");
      veiled.current = at;
    }
  };

  const onKeystroke = (k: Keystroke) => {
    if (play.hide === "word") veil();
    // An on-screen keyboard has no left and right Shift and no number pad, so these need a physical key.
    if (!k.correct || !k.expected || !k.meta.code) return;
    if (play.shiftCheck) {
      const wanted = shiftSideFor(layout, k.expected, sixFinger, k.meta.code);
      if (wanted !== null) {
        const wrong = !isCorrectShift(layout, k.expected, k.meta.shift, sixFinger, k.meta.code);
        if (wrong) {
          counts.current.wrongShift += 1;
          if (isCapital(k.expected)) counts.current.wrongCapitals += 1;
        }
        setShiftNote(wrong ? shiftReminder(wanted, k.expected) : "");
      }
    }
    if (play.padCheck && /^[0-9.+\-*/]$/.test(k.expected)) {
      const off = !k.meta.code.startsWith("Numpad");
      if (off) counts.current.offPad += 1;
      setPadNote(off);
    }
  };

  const onLive = (live: Live) => {
    liveRef.current?.update(live);
    paceRef.current?.update(session.words, session.wordIndex, live.elapsedMs);
    // A word emptied with Backspace comes back into view.
    if (play.hide === "word") veil();
  };

  const onFinish = (run: FinishedRun) => {
    const all = [...done.current, run];
    done.current = all;
    if (multi && !run.failed && parts !== null && part < parts.length - 1) {
      setFinished(all);
      setPhase("between");
      return;
    }
    const record = all.length === 1 ? run.record : mergeRuns(all.map((r) => r.record));
    const stats = all.length === 1 ? run.stats : computeStats(record);
    onDone(
      { record, stats, failed: run.failed },
      { partWpms: multi ? all.map((r) => r.stats.wpm) : undefined, ...counts.current },
    );
  };

  const end = built.session.end;
  const timed = end?.kind === "time";
  const total = stream ? (end?.kind === "words" ? end.count : (built.words ?? null)) : session.words.length;
  const unseen = play.hide === "all" && !mute && (play.reveal ? looked : true);
  const reminder = shiftNote || (padNote ? "Use the number pad for this one, not the number row." : "");

  let hint = "";
  if (play.reveal) hint = looked ? "Now type the line from memory." : `Look at the line. It hides in ${left} s, or as soon as you start typing.`;
  else if (play.speak) hint = mute ? "Type the sentence shown." : "Type the sentence you heard. Press Space between words.";
  else if (play.hide === "word") hint = "Each word hides as you start it. Read the next word while you type.";

  return (
    <div className="flex flex-col gap-3">
      {multi && (
        <p className="text-sm text-sub">
          {name} <span className="font-mono tabular-nums text-text">{part + 1}</span> of{" "}
          <span className="font-mono tabular-nums">{parts?.length ?? 1}</span>
        </p>
      )}

      {phase === "gate" && (
        <Gate
          label={play.gate ?? "Start"}
          about={
            play.speak
              ? "You will hear one sentence at a time. Type it without seeing it. After each sentence you see how you did."
              : `Each line is shown for ${lookSeconds} seconds, then hidden. Type it from memory.`
          }
          onGo={() => begin(0)}
        />
      )}

      {phase === "between" && (
        <Between modeId={modeId} name={name} index={part} runs={finished} onNext={() => begin(part + 1)} />
      )}

      {phase === "typing" && (
        <>
          <style>{UNSEEN_CSS}</style>
          <LiveLine
            key={`live:${part}`}
            ref={liveRef}
            mode={timed ? "time" : "count"}
            seconds={timed ? end.seconds : 0}
            total={total}
            showWpm={showWpm}
            showAccuracy={showAccuracy}
          />
          {(built.pace || modeId === "race") && <PaceBars key={`pace:${part}`} ref={paceRef} pace={built.pace} />}
          {hint && <p className="dim-while-typing text-sm text-sub">{hint}</p>}
          <div ref={wrapRef} className={unseen ? "pr-unseen" : undefined}>
            <TypingArea
              key={`text:${part}`}
              ref={areaRef}
              session={session}
              lines={play.lines ?? 3}
              blind={play.blind ? true : undefined}
              autoFocus={autoFocus || part > 0}
              onFinish={onFinish}
              onStart={play.reveal ? () => setLooked(true) : undefined}
              onLive={onLive}
              onKeystroke={play.hide === "word" || play.shiftCheck || play.padCheck ? onKeystroke : undefined}
              label={`${title}. ${play.speak && !mute ? "Type the sentence you hear." : "Type the text shown."} Press Tab, then Enter, for a new text.`}
            />
          </div>
          {/* Straight after the text in the tab order: Tab, then Enter, starts a new text. */}
          <div className="dim-while-typing flex items-center justify-center gap-2">
            <Button variant="ghost" onClick={onNew} aria-label="New text" title="New text (Tab, then Enter)">
              <RotateCcw aria-hidden size={18} />
            </Button>
            {play.speak && !mute && (
              <Button
                variant="ghost"
                onClick={() => {
                  say(part);
                  areaRef.current?.focus();
                }}
              >
                <Volume2 aria-hidden size={16} />
                Hear it again
              </Button>
            )}
          </div>
          {(play.shiftCheck || play.padCheck) && (
            <p role="status" className="min-h-6 text-center text-sm text-main">
              {reminder}
            </p>
          )}
        </>
      )}
    </div>
  );
}
