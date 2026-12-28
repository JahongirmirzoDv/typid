"use client";

import { useEffect, useRef, useState } from "react";
import { useUi } from "@/store/ui";
import { fingerLabel } from "@/content/keyboard";
import type { Finger } from "@/content/types";
import { PLACE_MAX_MS } from "@/engine/mastery";
import { afterAnswer } from "../scoring";
import css from "../lesson.module.css";
import { Hands } from "../visuals";
import {
  Dots,
  Keycap,
  KeyPicture,
  Notice,
  inFunctionRow,
  isControl,
  isElsewhere,
  storedAs,
  targetOf,
  type Mark,
  type StepContext,
  type Target,
} from "./shared";

/** One recall question: where a key is, or which finger presses it. */
export interface Question {
  kind: "place" | "finger";
  key: string;
}

/** The first answer given to a question: the one that shows what the learner remembers. */
export interface FirstTry extends Question {
  correct: boolean;
  ms: number;
}

/** How long the answer stays on screen before the next question. */
const RIGHT_MS = 550;
const WRONG_MS = 1600;
/** A right answer that was too slow to count says so in a full sentence, which takes longer to read. */
const SLOW_MS = 3000;

/** The time limit of the Place light, in seconds, for sentences. */
const PLACE_SECONDS = PLACE_MAX_MS / 1000;

/** What starts the clock of the first question: the learner begins to answer. */
const FIRST_MOVES = ["pointermove", "pointerdown", "keydown"] as const;

/**
 * True when a key was found, but not fast enough for the day to count towards
 * its Place light (see `recordPlace`). A finger answer has no time limit.
 */
export function tooSlow(answer: { kind: Question["kind"]; correct: boolean; ms: number }): boolean {
  return answer.kind === "place" && answer.correct && answer.ms >= PLACE_MAX_MS;
}

interface Feedback {
  correct: boolean;
  /** Right, but too slow to count towards the Place light. */
  slow: boolean;
  /** The key code or finger that was picked. */
  picked: string;
  at: number;
}

function idOf(q: Question): string {
  return `${q.kind}:${q.key}`;
}

function whereIs(target: Target): string {
  const { reach } = target;
  return reach && reach !== "home key" ? `${target.name} is here: ${reach}.` : `${target.name} is here.`;
}

/**
 * Asks recall questions one at a time on a blank keyboard or a picture of two
 * hands. Every answer is recorded as knowledge of the key. With `repeatMisses`
 * a missed question comes back a little later; without it each question is
 * asked once.
 *
 * Finding a key is timed, because the Place light asks for under 3 seconds.
 * A question is timed from the moment it appears, except the first: that one
 * arrives with the step's instruction still to read, often with the hands on
 * the keyboard, so its clock starts when the learner first moves the pointer,
 * touches the screen or presses a key.
 */
export function KeyQuiz({
  ctx,
  questions,
  repeatMisses,
  onFinish,
}: {
  ctx: StepContext;
  questions: readonly Question[];
  repeatMisses: boolean;
  onFinish(first: FirstTry[]): void;
}) {
  // Questions about keys this keyboard layout does not have are left out.
  const [asked] = useState(() => questions.filter((q) => targetOf(ctx, q.key) !== null));
  const [queue, setQueue] = useState<Question[]>(asked);
  const [first, setFirst] = useState<FirstTry[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  /** Counts questions shown, so the clock restarts even when the same key is asked twice running. */
  const [turn, setTurn] = useState(0);

  const question = queue[0] as Question | undefined;
  const questionId = question ? idOf(question) : "";
  /** When the clock of the question on screen started; null while the first one waits for the learner's first move. */
  const startedAt = useRef<number | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (turn > 0) {
      startedAt.current = performance.now();
      return;
    }
    startedAt.current = null;
    const start = (e: Event) => {
      // A key still held down from the step before is not a move towards the answer.
      if (e instanceof KeyboardEvent && e.repeat) return;
      startedAt.current ??= performance.now();
    };
    for (const type of FIRST_MOVES) window.addEventListener(type, start, true);
    return () => {
      for (const type of FIRST_MOVES) window.removeEventListener(type, start, true);
    };
  }, [turn]);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  // Answers are timed: work that can wait, such as syncing, waits until the quiz is over.
  useEffect(() => {
    useUi.getState().setHandsOn(true);
    return () => useUi.getState().setHandsOn(false);
  }, []);

  // Without a mouse: an arrow key steps onto the picture, so nobody has to Tab past the whole page to answer.
  const picture = useRef<HTMLDivElement>(null);
  const kind = question?.kind;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow") || e.ctrlKey || e.metaKey || e.altKey || isElsewhere(e)) return;
      const box = picture.current;
      if (!box) return;
      const buttons = [...box.querySelectorAll<HTMLButtonElement>("button")];
      if (buttons.length === 0) return;
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !box.contains(active)) {
        if (isControl(e.target)) return;
        e.preventDefault();
        (buttons.find((b) => b.tabIndex === 0) ?? buttons[0]).focus();
        return;
      }
      // The keyboard picture moves between its own keys; on the hands, left and right step from finger to finger.
      if (kind === "finger" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        buttons[buttons.indexOf(active as HTMLButtonElement) + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [kind]);

  if (asked.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-lg text-text">Your keyboard layout does not have these keys, so there is nothing to find here.</p>
        <button
          type="button"
          className="rounded-theme bg-surface px-4 py-2 text-sm text-text hover:bg-surface-2"
          onClick={() => onFinish([])}
        >
          Carry on
        </button>
      </div>
    );
  }
  if (!question) return null;
  const target = targetOf(ctx, question.key);
  if (!target) return null;

  const answer = (picked: string, correct: boolean) => {
    if (feedback) return;
    const now = performance.now();
    // An answer that arrives with no move before it (a tap) took no time at all.
    const ms = Math.round(now - (startedAt.current ?? now));
    // A number-pad key is saved under its own name, so it never moves the lights of the number row.
    const key = storedAs(ctx, question.key);
    if (question.kind === "place") ctx.recorder.add({ kind: "place", key, correct, ms });
    else ctx.recorder.add({ kind: "finger", key, correct });

    const isFirst = !first.some((f) => idOf(f) === questionId);
    const nextFirst = isFirst ? [...first, { ...question, correct, ms }] : first;
    const nextQueue = repeatMisses ? afterAnswer(queue, correct) : queue.slice(1);
    const slow = tooSlow({ kind: question.kind, correct, ms });
    setFirst(nextFirst);
    setFeedback({ correct, slow, picked, at: now });
    timer.current = window.setTimeout(
      () => {
        timer.current = null;
        setFeedback(null);
        setQueue(nextQueue);
        setTurn((n) => n + 1);
        if (nextQueue.length === 0) onFinish(nextFirst);
      },
      slow ? SLOW_MS : correct ? RIGHT_MS : WRONG_MS,
    );
  };

  const marks: Mark[] = asked.map((q) => {
    const tried = first.find((f) => idOf(f) === idOf(q));
    return tried ? (tried.correct ? "right" : "wrong") : "todo";
  });
  const answered = first.length;
  const wrong = feedback !== null && !feedback.correct;

  let said = "";
  if (feedback?.slow) {
    // The key was found, so it is no miss; it was not quick, so the day does not count for Place.
    said = `Yes, that is ${target.name}. It took over ${PLACE_SECONDS} seconds, so it does not count towards the Place light.`;
  } else if (feedback?.correct) said = question.kind === "place" ? `Yes, that is ${target.name}.` : "Yes, that finger.";
  else if (feedback && question.kind === "place") said = `Not quite. ${whereIs(target)}`;
  else if (feedback && target.finger) said = `Not quite. ${target.name} is pressed by the ${fingerLabel(target.finger)}.`;

  return (
    <div className={css.quiz}>
      <p className={`flex flex-wrap items-center justify-center gap-3 text-center text-xl text-text ${css.question}`}>
        {question.kind === "place" ? (
          <>
            Click where <Keycap size="lg">{target.cap}</Keycap> is{target.board === "numpad" ? " on the number pad" : ""}
          </>
        ) : (
          <>
            Which finger presses
            <span className="inline-flex items-center gap-1.5">
              <Keycap size="lg">{target.cap}</Keycap>
              {target.board === "numpad" ? null : "?"}
            </span>
            {target.board === "numpad" && "on the number pad?"}
          </>
        )}
      </p>

      {asked.length > 1 && <Dots marks={marks} label={`${answered} of ${asked.length} answered`} />}
      <Notice tone={feedback ? (feedback.correct ? "good" : "bad") : "sub"}>{said}</Notice>

      <div ref={picture} className="flex w-full justify-center">
        {question.kind === "place" ? (
          <KeyPicture
            ctx={ctx}
            board={target.board}
            blank
            functionRow={asked.some((q) => inFunctionRow(targetOf(ctx, q.key)?.code ?? ""))}
            next={wrong ? [target.code] : []}
            pressed={feedback ? { code: feedback.picked, correct: feedback.correct, at: feedback.at } : null}
            onKeyClick={(code) => answer(code, code === target.code)}
            label="Keyboard with no letters. Pick the key."
          />
        ) : (
          <div className={css.hands}>
            <Hands
              className="mx-auto"
              labels
              active={wrong && target.finger ? [target.finger] : []}
              feedback={feedback ? { finger: feedback.picked as Finger, correct: feedback.correct } : null}
              onFingerClick={(finger) => answer(finger, target.fingers.includes(finger))}
            />
          </div>
        )}
      </div>

      <p className={`max-w-2xl text-center text-sm text-sub ${css.help}`}>
        {question.kind === "place"
          ? "Click the key. Without a mouse: press an arrow key to step onto the keyboard, move with the arrow keys, then press Enter."
          : "Click the finger. Without a mouse: press an arrow key to step onto the hands, move left or right, then press Enter."}
      </p>
    </div>
  );
}

/**
 * The score shown when a recall quiz ends: how many were right first time,
 * and how many of the keys found were too slow to count towards Place.
 */
export function QuizSummary({ first, what }: { first: readonly FirstTry[]; what: "keys" | "fingers" }) {
  const total = first.length;
  const right = first.filter((f) => f.correct).length;
  const slow = first.filter(tooSlow).length;
  if (total === 0) return <p className="text-center text-lg text-text">Nothing to find here. Carry on.</p>;
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-center">
      <p className="font-mono text-5xl tabular-nums text-main">
        {right}
        <span className="text-sub">/{total}</span>
      </p>
      <p className="max-w-xl text-lg text-text">
        {right === total
          ? what === "keys"
            ? "Every key found first time."
            : "Every finger right first time."
          : `${right} of ${total} right first time. You got the rest on a second look, and they will come back for review.`}
      </p>
      {slow > 0 && (
        <p className="max-w-xl text-sub">
          {slow === 1 ? "One key took" : `${slow} keys took`} over {PLACE_SECONDS} seconds, so{" "}
          {slow === 1 ? "it does" : "they do"} not count towards the Place light. Find each key in under {PLACE_SECONDS} seconds.
        </p>
      )}
    </div>
  );
}
