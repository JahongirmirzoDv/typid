"use client";

import { Check, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { CheckStep as CheckStepDef } from "@/content/curriculum/types";
import { STAR_ACCURACY } from "@/content/curriculum/types";
import type { FinishedRun } from "@/features/typing";
import { Button } from "@/ui";
import { checkPassed, reviewAnswers, typingPassed } from "../scoring";
import { KeyQuiz, type FirstTry, type Question } from "./KeyQuiz";
import { TypingRun } from "./TypeStep";
import { storedAs, targetOf, useFocusSoon, type StepProps } from "./shared";

type Phase = "keys" | "keysMissed" | "typing" | "typingMissed" | "done";

function keystrokes(run: FinishedRun | null): { correct: number; total: number } | null {
  if (!run) return null;
  const { correct, incorrect } = run.stats.keystrokes;
  return { correct, total: correct + incorrect };
}

/** A part of the check that did not go well, with the choice to do it again at once. */
function Missed({
  title,
  detail,
  again,
  onAgain,
  onCarryOn,
}: {
  title: string;
  detail: string;
  again: string;
  onAgain(): void;
  onCarryOn(): void;
}) {
  const primary = useFocusSoon<HTMLButtonElement>();
  return (
    <div role="status" className="mx-auto flex max-w-xl flex-col items-center gap-5 text-center">
      <p className="text-xl text-text">{title}</p>
      <p className="text-sub">{detail}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button ref={primary} variant="primary" onClick={onAgain}>
          {again}
        </Button>
        <Button variant="ghost" onClick={onCarryOn}>
          Carry on
        </Button>
      </div>
    </div>
  );
}

function Line({ ok, children }: { ok: boolean; children: ReactNode }) {
  const Icon = ok ? Check : X;
  return (
    <li className="flex items-center gap-3">
      <Icon aria-hidden className={`size-5 shrink-0 ${ok ? "text-success" : "text-error"}`} />
      <span>
        <span className="sr-only">{ok ? "Passed: " : "Not yet: "}</span>
        {children}
      </span>
    </li>
  );
}

/**
 * The key check that makes a unit count as learned. With no hints at all: find
 * each key on a blank keyboard and name its finger, then type with the keys.
 * Every key must be right on the first try and the typing at least 90%
 * accurate; a part that goes wrong can be done again straight away.
 */
export function CheckStep({ step, ctx, onDone }: StepProps<CheckStepDef>) {
  const [keys] = useState(() => step.keys.filter((key) => targetOf(ctx, key) !== null));
  const hasKeys = keys.length > 0;
  const hasTyping = step.tokens.length > 0;

  const [phase, setPhase] = useState<Phase>(hasKeys ? "keys" : hasTyping ? "typing" : "done");
  /** Counts attempts, so a part that is done again starts fresh. */
  const [round, setRound] = useState(0);
  /** Keys missed in the latest go at the key questions, and in any go before it. */
  const [missed, setMissed] = useState<string[]>([]);
  const [missedBefore, setMissedBefore] = useState<string[]>([]);
  const [run, setRun] = useState<FinishedRun | null>(null);

  const questions: Question[] = keys.flatMap((key) => [
    { kind: "place", key },
    { kind: "finger", key },
  ]);
  const nameOf = (key: string) => targetOf(ctx, key)?.name ?? key;

  const finish = (missedNow: string[], typed: FinishedRun | null) => {
    const typing = hasTyping ? (keystrokes(typed) ?? { correct: 0, total: 0 }) : null;
    const typingOk = typing === null || typingPassed(typing.correct, typing.total);
    for (const answer of reviewAnswers(keys, new Set(missedBefore), new Set(missedNow), typingOk)) {
      ctx.review(storedAs(ctx, answer.key), answer.correct);
    }
    setPhase("done");
    onDone({
      result: {
        id: step.id,
        kind: "check",
        scored: false,
        correct: typing?.correct ?? 0,
        total: typing?.total ?? 0,
        wpm: typed ? typed.stats.wpm : null,
        passed: checkPassed({ missed: missedNow, typing }),
      },
      run: typed ?? undefined,
    });
  };

  const toTyping = (missedNow: string[]) => {
    if (hasTyping) setPhase("typing");
    else finish(missedNow, null);
  };

  const onKeysDone = (first: FirstTry[]) => {
    const missedNow = [...new Set(first.filter((f) => !f.correct).map((f) => f.key))];
    setMissed(missedNow);
    if (missedNow.length === 0) toTyping(missedNow);
    else setPhase("keysMissed");
  };

  const again = (part: "keys" | "typing") => {
    if (part === "keys") setMissedBefore((before) => [...new Set([...before, ...missed])]);
    setRound((n) => n + 1);
    setPhase(part);
  };

  if (phase === "keys") {
    return <KeyQuiz key={round} ctx={ctx} questions={questions} repeatMisses={false} onFinish={onKeysDone} />;
  }

  if (phase === "keysMissed") {
    const names = missed.map(nameOf).join(", ");
    return (
      <Missed
        title={missed.length === 1 ? `${names} needs another look.` : `These need another look: ${names}.`}
        detail="In the check, every key has to be right on the first try. Have another go now, while it is fresh."
        again="Try the keys again"
        onAgain={() => again("keys")}
        onCarryOn={() => toTyping(missed)}
      />
    );
  }

  if (phase === "typing") {
    return (
      <TypingRun
        key={round}
        ctx={ctx}
        id={`${step.id}#${round}`}
        tokens={step.tokens}
        onError="continue"
        lines={3}
        mode="hidden"
        label="Key check. Type the text shown, with no hints."
        onFinish={(typed) => {
          setRun(typed);
          const k = keystrokes(typed);
          if (k && typingPassed(k.correct, k.total)) finish(missed, typed);
          else setPhase("typingMissed");
        }}
      />
    );
  }

  const accuracy = run ? Math.round(run.stats.accuracy) : null;

  if (phase === "typingMissed") {
    return (
      <Missed
        title={`Typing accuracy: ${accuracy ?? 0}%. The check needs ${STAR_ACCURACY.one}%.`}
        detail="Go slower this time. Look at the next letter, think where it is, then press."
        again="Type it again"
        onAgain={() => again("typing")}
        onCarryOn={() => finish(missed, run)}
      />
    );
  }

  const typing = hasTyping ? (keystrokes(run) ?? { correct: 0, total: 0 }) : null;
  const passed = checkPassed({ missed, typing });
  const typingOk = typing === null || typingPassed(typing.correct, typing.total);

  if (!hasKeys && !hasTyping) {
    return <p className="text-center text-lg text-text">There is nothing to check in this unit. Carry on.</p>;
  }

  return (
    <div role="status" className="mx-auto flex max-w-xl flex-col items-center gap-6 text-center">
      <p className={`flex items-center gap-3 text-2xl ${passed ? "text-success" : "text-text"}`}>
        {passed && <Check aria-hidden className="size-7" />}
        {passed ? "Key check passed" : "Not passed yet"}
      </p>
      <ul className="flex flex-col gap-2 text-left text-text">
        {hasKeys && (
          <Line ok={missed.length === 0}>
            {missed.length === 0
              ? "Every key found, with the right finger."
              : `To look at again: ${missed.map(nameOf).join(", ")}.`}
          </Line>
        )}
        {typing !== null && (
          <Line ok={typingOk}>
            Typing with no hints: {accuracy ?? 0}% accurate{typingOk ? "." : ` (needs ${STAR_ACCURACY.one}%).`}
          </Line>
        )}
      </ul>
      {!passed && <p className="text-sub">Try the check again when you are ready. There is no hurry.</p>}
    </div>
  );
}
