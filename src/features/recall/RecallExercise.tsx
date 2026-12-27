"use client";

import { ArrowLeft, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { KeyKnowledge } from "@/engine/mastery";
import { useKnowledge } from "@/features/learn/knowledge";
import { useCourse } from "@/features/learn/useCourse";
import { useSyncStatus } from "@/features/sync/status";
import { useHydrated } from "@/lib/useHydrated";
import { Button, EmptyState } from "@/ui";
import { getAllKeysPref, getBest, saveBest, setAllKeysPref } from "./best";
import { getExercise, type Exercise, type ExerciseId } from "./exercises";
import { KeySetPicker } from "./KeySetPicker";
import { chooseKeys, taughtKeys } from "./keyset";
import { hasQuestions } from "./questions";
import { Result, bestLine } from "./Result";
import { Round, type RoundResult } from "./Round";
import { isBetter, type BestScore } from "./score";
import { useLook } from "./useLook";

type Stage =
  | { name: "intro" }
  | {
      name: "run";
      /** Counts rounds, so each one starts from scratch. */
      n: number;
      /** The keys in play. */
      keys: readonly string[];
      /** The keys the round asks about: all of them, or only the ones being practised again. */
      asked: readonly string[];
      knowledge: readonly KeyKnowledge[];
      seed: number;
      startedAt: number;
    }
  | {
      name: "result";
      /** The keys that were in play, for practising the missed ones against. */
      keys: readonly string[];
      result: RoundResult;
      previousBest: BestScore | undefined;
      isBest: boolean;
    };

/** One recall exercise: how to play, then a round, then the result. */
export function RecallExercise({ id }: { id: ExerciseId }) {
  const exercise = getExercise(id) as Exercise;
  const hydrated = useHydrated();
  const look = useLook();
  const layoutId = look.layout.id;
  const knowledge = useKnowledge(layoutId);
  const course = useCourse();

  /** The learner's "All keys" choice; `null` until it has been read. */
  const [allKeys, setAllKeys] = useState<boolean | null>(null);
  const [best, setBest] = useState<BestScore | undefined>(undefined);
  const arrived = useSyncStatus((s) => s.arrived);
  const [rounds, setRounds] = useState(0);
  const [stage, setStage] = useState<Stage>({ name: "intro" });

  useEffect(() => {
    let alive = true;
    getAllKeysPref()
      .then((on) => alive && setAllKeys(on))
      .catch(() => alive && setAllKeys(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    getBest(layoutId, id)
      .then((stored) => alive && setBest(stored))
      .catch(() => alive && setBest(undefined));
    return () => {
      alive = false;
    };
  }, [layoutId, id, arrived]);

  const ready = hydrated && course.ready && knowledge.ready && allKeys !== null;
  // Fill the keyboard places letters only: its clock is set for 26 of them.
  const lettersOnly = id === "fill";
  const chosen = chooseKeys(look.layout, course.knownKeys, allKeys === true, lettersOnly);
  const playable = hasQuestions(id, look.layout, chosen.keys);

  /** Starts a round over `keys`, asking only about `asked` when given (and when there is something to ask). */
  const start = (keys: readonly string[], asked?: readonly string[]) => {
    const narrowed = asked && hasQuestions(id, look.layout, keys, asked) ? asked.filter((key) => keys.includes(key)) : keys;
    setRounds(rounds + 1);
    setStage({
      name: "run",
      n: rounds + 1,
      keys: [...keys],
      asked: [...narrowed],
      knowledge: knowledge.list,
      seed: Date.now(),
      startedAt: performance.now(),
    });
  };

  const done = (keys: readonly string[], result: RoundResult) => {
    const mine = { correct: result.score.correct, total: result.score.total, avgMs: result.score.avgMs };
    setStage({ name: "result", keys, result, previousBest: best, isBest: isBetter(mine, best) });
    saveBest(layoutId, id, mine, result.at)
      .then((saved) => {
        setBest(saved.best);
        // A better round may have come from another tab or device since `best` was read.
        setStage((now) => (now.name === "result" && now.result === result ? { ...now, previousBest: saved.previous, isBest: saved.isNew } : now));
      })
      .catch(() => {});
  };

  const toggleAllKeys = (on: boolean) => {
    setAllKeys(on);
    void setAllKeysPref(on, Date.now()).catch(() => {});
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col pb-16">
      <div className="mb-8 mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/recall/" className="inline-flex items-center gap-1.5 rounded-md text-sm text-sub hover:text-text">
            <ArrowLeft aria-hidden size={16} />
            Recall
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">{exercise.name}</h1>
          {stage.name !== "run" && <p className="mt-2 max-w-2xl text-sub">{exercise.about}</p>}
        </div>
        {stage.name === "run" && (
          <Button variant="ghost" size="sm" onClick={() => setStage({ name: "intro" })}>
            Stop
          </Button>
        )}
      </div>

      {stage.name === "intro" && (
        <div className="flex flex-col gap-10">
          <ol className="flex max-w-2xl list-decimal flex-col gap-2 pl-5 text-text marker:text-sub">
            {exercise.how.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>

          <div className="min-h-24 max-w-2xl">
            {ready && (
              <KeySetPicker
                layout={look.layout}
                source={chosen.source}
                keys={chosen.keys}
                lettersOnly={lettersOnly}
                hasTaught={taughtKeys(look.layout, course.knownKeys).length > 0}
                allKeys={allKeys === true}
                onAllKeys={toggleAllKeys}
              />
            )}
          </div>

          {ready && !playable && (
            <EmptyState title="These keys do not sit next to each other yet">
              Turn on All keys, or learn a few more keys in the course first.
            </EmptyState>
          )}

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button variant="primary" size="lg" disabled={!ready || !playable} onClick={() => start(chosen.keys)} >
              <Play aria-hidden size={18} />
              Start
            </Button>
            {ready && best && (
              <span className="text-sm text-sub">
                Your best: <span className="font-mono tabular-nums text-text">{bestLine(best)}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {stage.name === "run" && (
        <Round
          key={stage.n}
          exercise={exercise}
          look={look}
          keys={stage.keys}
          asked={stage.asked}
          knowledge={stage.knowledge}
          seed={stage.seed}
          startedAt={stage.startedAt}
          onDone={(result) => done(stage.keys, result)}
          onSaved={knowledge.reload}
        />
      )}

      {stage.name === "result" && (
        <Result
          exercise={exercise}
          look={look}
          result={stage.result}
          previousBest={stage.previousBest}
          isBest={stage.isBest}
          onAgain={() => start(chosen.keys)}
          onPractise={(missed) => start(stage.keys, missed)}
        />
      )}
    </div>
  );
}
