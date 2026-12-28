"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyStat } from "@/engine/adaptive";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import type { WordSource } from "@/engine/types";
import { charName } from "@/features/learn/mastery-view";
import { completeRun, inWordLists, isWrittenWord } from "@/features/progress/complete";
import { LiveLine, type LiveLineHandle } from "@/features/test/LiveLine";
import { TypingArea, useRun, type FinishedRun } from "@/features/typing";
import { getKeyStats, getPairStats } from "@/store/db";
import { useSettings } from "@/store/settings";
import { Button } from "@/ui";
import { listWords } from "./names";
import { PartHead, Waiting } from "./PartHead";
import { TEXT_SECONDS, WEAK_SECONDS } from "./plan";
import { missedSource, weakFocus, weakSource } from "./weak";

type StatMap = Record<string, KeyStat>;

/** A timed run on the typing surface, with the seconds left above it. The clock starts on the first key. */
function TimedRun({
  runKey,
  seconds,
  make,
  label,
  onFinish,
}: {
  /** Identifies the run; a new value starts a new one. */
  runKey: string;
  seconds: number;
  make(): WordSource;
  label: string;
  onFinish(run: FinishedRun): void;
}) {
  const onError = useSettings((s) => s.onError);
  const backspace = useSettings((s) => s.backspace);
  const showWpm = useSettings((s) => s.liveWpm);
  const showAccuracy = useSettings((s) => s.liveAccuracy);
  const line = useRef<LiveLineHandle>(null);
  const { session } = useRun(() => new TypingSession(make(), { end: { kind: "time", seconds }, onError, backspace }), runKey);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-2">
      <LiveLine ref={line} mode="time" seconds={seconds} total={null} showWpm={showWpm} showAccuracy={showAccuracy} />
      <TypingArea session={session} label={label} onLive={(live) => line.current?.update(live)} onFinish={onFinish} />
      <p className="dim-while-typing mt-4 text-center text-sm text-sub">The clock starts when you press the first key.</p>
    </div>
  );
}

/**
 * Part 3: two minutes of real words chosen by the smart trainer from the keys
 * the learner knows, leaning on their weakest one. On the first day after a
 * break the words are chosen for the keys missed in the reviews instead.
 */
export function WeakPart({
  keys,
  missed = [],
  pool,
  day,
  onDone,
}: {
  /** The characters the learner knows. */
  keys: readonly string[];
  missed?: readonly string[];
  pool: readonly string[];
  /** The local day, which seeds the choice of words. */
  day: string;
  onDone(run: FinishedRun): void;
}) {
  const layoutId = useSettings((s) => s.layout);
  const targetWpm = useSettings((s) => s.targetWpm);
  const [stats, setStats] = useState<{ keys: StatMap; pairs: StatMap; now: number } | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([getKeyStats(layoutId), getPairStats(layoutId)])
      .catch((): [StatMap, StatMap] => [{}, {}])
      .then(([keyStats, pairStats]) => {
        if (alive) setStats({ keys: keyStats, pairs: pairStats, now: Date.now() });
      });
    return () => {
      alive = false;
    };
  }, [layoutId]);

  const focus = useMemo(() => (stats ? weakFocus(keys, stats.keys, targetWpm) : null), [stats, keys, targetWpm]);
  if (!stats || !focus) return <Waiting>Looking at your keys…</Waiting>;

  const comeBack = missed.length > 0;
  return (
    <div className="flex flex-col gap-8">
      <PartHead
        kicker={`Weak keys · ${WEAK_SECONDS / 60} minutes`}
        title={comeBack ? "Words with the keys you missed" : "Words that lean on your weak keys"}
      >
        {comeBack ? (
          <p>Every word here has a key you missed: {listWords(missed.map(charName))}. Take your time.</p>
        ) : (
          <p>
            {focus.key && <span className="font-medium text-text">Today&apos;s focus key. </span>}
            {focus.why}
          </p>
        )}
      </PartHead>
      <TimedRun
        runKey={`weak:${day}:${stats.now}`}
        seconds={WEAK_SECONDS}
        label="Weak-key drill. Type the words shown for two minutes."
        make={() => {
          const rng = createRng(`weak:${day}:${stats.now}`);
          return comeBack
            ? missedSource({ pool, keys, missed, rng })
            : weakSource({
                pool,
                keys,
                keyStats: stats.keys,
                pairStats: stats.pairs,
                focus: focus.key,
                targetWpm,
                now: stats.now,
                rng,
              });
        }}
        onFinish={(run) => {
          void completeRun({
            kind: "practice",
            mode: "today-weak",
            run,
            keepSeconds: true,
            info: { focus: comeBack ? missed.join("") : (focus.key ?? "") },
            // With too few real words for the keys, the drill is filled up with letter groups: only the real words count.
            missedWords: inWordLists([pool]),
          }).catch(() => {});
          onDone(run);
        }}
      />
    </div>
  );
}

type TextModule = typeof import("./text");

/**
 * Part 4: about a minute of real text made only of characters the learner
 * knows: phrases for their stage of the alphabet, or whole sentences.
 */
export function TextPart({
  source,
  keys,
  day,
  onDone,
  onEmpty,
}: {
  source: "phrases" | "sentences";
  keys: readonly string[];
  day: string;
  onDone(run: FinishedRun): void;
  /** Called when there is nothing to type, so the session can move on. */
  onEmpty(): void;
}) {
  const [text, setText] = useState<{ lines: string[]; module: TextModule | null } | null>(null);

  // The sentence bank is large, so it is fetched only now.
  useEffect(() => {
    let alive = true;
    import("./text")
      .then((module) => {
        if (alive) setText({ lines: module.textLines(source, keys), module });
      })
      .catch(() => {
        if (alive) setText({ lines: [], module: null });
      });
    return () => {
      alive = false;
    };
  }, [source, keys]);

  if (!text) return <Waiting>Finding something to type…</Waiting>;
  const { lines, module } = text;

  if (!module || lines.length === 0) {
    return (
      <div className="flex flex-col items-center gap-5 py-10 text-center">
        <p className="text-lg text-text">There is no text ready for your keys yet. It will be here after a few more units.</p>
        <Button variant="primary" onClick={onEmpty}>
          Carry on
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <PartHead kicker={`Real text · ${TEXT_SECONDS / 60} minute`} title={source === "phrases" ? "Phrases from the keys you know" : "Real sentences"}>
        <p>
          {source === "phrases"
            ? "Every phrase uses only keys you have learned. Keep your eyes on the screen."
            : "Read a word ahead and keep a steady pace. Accuracy first."}
        </p>
      </PartHead>
      <TimedRun
        runKey={`text:${day}:${source}`}
        seconds={TEXT_SECONDS}
        label="Real text. Type what is shown for one minute."
        make={() => module.linesSource(lines, createRng(`text:${day}:${lines.length}`))}
        onFinish={(run) => {
          void completeRun({
            kind: "practice",
            mode: "today-text",
            run,
            keepSeconds: true,
            info: { source },
            // A sentence may hold a number, a dash or a letter on its own: those are not words to learn.
            missedWords: isWrittenWord,
          }).catch(() => {});
          onDone(run);
        }}
      />
    </div>
  );
}
