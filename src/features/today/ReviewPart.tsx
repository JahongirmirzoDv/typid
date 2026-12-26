"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Unit } from "@/content/curriculum/types";
import { getLayout } from "@/content/layouts";
import type { KeyKnowledge } from "@/engine/mastery";
import { createRng } from "@/engine/rng";
import { KnowledgeRecorder } from "@/features/learn/knowledge";
import { charName } from "@/features/learn/mastery-view";
import { KeyQuiz, type FirstTry, type Question } from "@/features/learn/steps/KeyQuiz";
import { TypingRun } from "@/features/learn/steps/TypeStep";
import { Notice, isApple, targetOf, type StepContext } from "@/features/learn/steps/shared";
import { completeRun, inWordLists } from "@/features/progress/complete";
import type { FinishedRun } from "@/features/typing";
import { useSettings } from "@/store/settings";
import { ProgressBar } from "@/ui";
import type { ReviewProgress } from "./plan";
import { answerReview, canDrill, drillPassed, drillTokens, isSecondGo, remembered, reviewAsks, reviewQueue } from "./review";

/**
 * The lesson pictures ask which unit they belong to, to tell the number pad
 * from the main keyboard. The daily session is not a unit, so it brings this
 * stand-in: nothing in it but a name.
 */
const SESSION_UNIT: Unit = {
  id: "today",
  stage: "mastery",
  number: 0,
  title: "Today's session",
  summary: "",
  kind: "review",
  newKeys: [],
  knownKeys: [],
  speedGoal: null,
  minutes: 0,
  steps: [],
};

/**
 * The review round: every key that is due, one at a time. For each key the
 * learner finds it on a blank keyboard, picks its finger, then types a short
 * drill with no hints. A capital sits on its letter's key, so it is only
 * typed, with the Shift key checked (`reviewAsks`). A key with any miss comes
 * back once at the end.
 */
export function ReviewPart({
  progress,
  allowed,
  pool,
  day,
  knowledge,
  onProgress,
  onSaved,
  onDone,
}: {
  /** The round and how far it has got. */
  progress: ReviewProgress;
  /** Characters the drills may use. */
  allowed: readonly string[];
  /** Real words for the drills. */
  pool: readonly string[];
  /** The local day, which seeds the drills so a reload shows the same words. */
  day: string;
  knowledge: Readonly<Record<string, KeyKnowledge>>;
  onProgress(next: ReviewProgress): void;
  /** Called after answers have been written, so lists can be read again. */
  onSaved(): void;
  onDone(final: ReviewProgress): void;
}) {
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legendSetting = useSettings((s) => s.legends);
  const sixFinger = useSettings((s) => s.sixFinger);
  const emulate = useSettings((s) => s.emulateLayout);
  const lessonOnError = useSettings((s) => s.lessonOnError);

  const recorder = useMemo(() => new KnowledgeRecorder(layoutId), [layoutId]);
  const [phase, setPhase] = useState<"quiz" | "drill">("quiz");
  const [quiz, setQuiz] = useState<{ place: boolean; finger: boolean } | null>(null);
  const [note, setNote] = useState<{ key: string; text: string; good: boolean } | null>(null);
  /** Counts keys shown, so the same key asked twice starts afresh. */
  const [turn, setTurn] = useState(0);
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  });

  // Leaving part-way still keeps what was answered.
  useEffect(
    () => () => {
      if (recorder.pending > 0) void recorder.flush(Date.now()).catch(() => {});
    },
    [recorder],
  );

  const ctx: StepContext = useMemo(
    () => ({
      unit: SESSION_UNIT,
      layout: getLayout(layoutId),
      shape,
      legends: legendSetting === "auto" ? (isApple() ? "mac" : "pc") : legendSetting,
      sixFinger,
      emulate,
      recorder,
      review: () => {},
      knowledge,
      knowledgeReady: true,
      speed: false,
    }),
    [layoutId, shape, legendSetting, sixFinger, emulate, recorder, knowledge],
  );

  const queue = reviewQueue(progress);
  const key = queue[0] as string | undefined;
  const second = key !== undefined && isSecondGo(progress, key);
  const tokens = useMemo(
    () => (key !== undefined && canDrill(key) ? drillTokens(key, [...allowed, key], pool, createRng(`${day}:${key}:${turn}`)) : []),
    [key, allowed, pool, day, turn],
  );

  if (key === undefined) return null;
  // A character goes by the name the mastery map gives it, so a capital is told apart from its letter.
  const name = key.length === 1 ? charName(key) : (targetOf(ctx, key)?.name ?? key);
  const asks = reviewAsks(ctx.layout, key);
  // With nothing to type, the place and the finger are all there is to ask.
  const drillOnly = !asks.quiz && tokens.length > 0;

  const answered = Object.keys(progress.first).length + progress.again.length;
  const total = answered + queue.length;

  /** Settles one key: records the review, saves, and moves the round on. */
  const settle = (answers: { place: boolean; finger: boolean }, typed: boolean | null, run: FinishedRun | null) => {
    const ok = remembered({ ...answers, typed });
    recorder.add({ kind: "review", key, correct: ok });
    void recorder
      .flush(Date.now())
      .then(() => saved.current())
      .catch(() => {});
    if (run) {
      void completeRun({
        kind: "practice",
        mode: "today-review",
        run,
        info: { key },
        fluency: false,
        // A drill with too few real words for its key is filled up with made-up ones: only the real words count.
        missedWords: inWordLists([pool]),
      }).catch(() => {});
    }

    const next = answerReview(progress, key, ok);
    setNote({
      key,
      good: ok,
      text: ok ? `${name}: remembered.` : second ? `${name}: one to practise. It will be back tomorrow.` : `${name}: not yet. It comes back at the end.`,
    });
    setQuiz(null);
    setPhase("quiz");
    setTurn((n) => n + 1);
    onProgress(next);
    if (reviewQueue(next).length === 0) onDone(next);
  };

  const onQuizDone = (first: FirstTry[]) => {
    const answers = {
      place: first.find((f) => f.kind === "place")?.correct ?? false,
      finger: first.find((f) => f.kind === "finger")?.correct ?? false,
    };
    if (tokens.length > 0) {
      setQuiz(answers);
      setPhase("drill");
    } else {
      // A key that prints nothing has no drill: its place and finger decide.
      settle(answers, null, null);
    }
  };

  const onDrillDone = (run: FinishedRun, extra: { wrongShift: number }) => {
    // A key that is only typed was not asked for its place or finger: the drill alone decides.
    const answers = quiz ?? { place: drillOnly, finger: drillOnly };
    settle(answers, drillPassed(run.record.log, key, extra.wrongShift), run);
  };

  // The last key's outcome stays up while the next one is found; a missed key is announced when it returns.
  let line = "";
  if (phase === "quiz") {
    if (second && note?.key === key) line = `${name}: not yet. Have one more look at it.`;
    else line = [note?.text, second ? `One more look at ${name}.` : ""].filter(Boolean).join(" ");
  }

  const questions: Question[] = [
    { kind: "place", key },
    { kind: "finger", key },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="dim-while-typing flex items-center gap-4">
        <span className="shrink-0 font-mono text-sm tabular-nums text-sub">
          Key {Math.min(answered + 1, total)} of {total}
        </span>
        <ProgressBar value={total > 0 ? answered / total : 0} label="Review progress" className="flex-1" />
      </div>
      <Notice tone={note ? (note.good ? "good" : "main") : "sub"}>{line}</Notice>

      {phase === "quiz" && !drillOnly ? (
        <KeyQuiz key={`${key}#${turn}`} ctx={ctx} questions={questions} repeatMisses={false} onFinish={onQuizDone} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-center text-xl text-text">
            {drillOnly ? `Type a capital ${key}. Hold Shift with your other hand.` : "Now type it. No hints this time."}
          </p>
          <TypingRun
            key={`${key}#${turn}`}
            ctx={ctx}
            id={`today-review:${key}:${turn}`}
            tokens={tokens}
            onError={lessonOnError}
            lines={2}
            mode="hidden"
            shiftCheck={asks.shiftCheck}
            label={`Type the words shown. Each one has ${drillOnly ? `a capital ${key}` : name} in it. There are no hints.`}
            onFinish={onDrillDone}
          />
        </div>
      )}
    </div>
  );
}
