"use client";

import { useEffect, useRef, useState } from "react";
import { createRng } from "@/engine/rng";
import type { KeyTone } from "@/features/learn/visual.types";
import { ProgressBar } from "@/ui";
import { fillAnswer, fillClock, fillCurrent, fillDone, fillSeconds, fillSummary, startFill, type Fill } from "../fill";
import { codeOf, keyLabel, rowsFor } from "../keyset";
import { BigKey, Prompt, TurnPhone } from "../parts";
import type { ViewProps } from "../useQuestions";
import { KeyboardVisual } from "../visuals";
import { Reveal } from "./PlaceLetter";

/** How often the clock on screen is brought up to date. */
const CLOCK_EVERY_MS = 200;

/**
 * Fill the keyboard: the letters are offered one at a time in random order
 * and the learner clicks where each one lives, against the clock. The board
 * fills in as it goes; a letter put in the wrong place is shown where it belongs.
 */
export function FillKeyboard(p: ViewProps) {
  const { layout } = p;
  const [fill, setFill] = useState<Fill>(() => startFill(p.asked, createRng(p.seed)));
  // The clock is set for the letters of this round: 80 seconds for all 26, less for fewer.
  const totalMs = fillSeconds(fill.order.length) * 1000;
  // Clicks can arrive faster than React renders: handlers read the board from here.
  const live = useRef(fill);
  const lastAt = useRef(p.startedAt);
  const ended = useRef(false);
  const [msLeft, setMsLeft] = useState(totalMs);
  const [pressed, setPressed] = useState<{ code: string; correct: boolean; at: number } | null>(null);

  const end = () => {
    if (ended.current) return;
    ended.current = true;
    p.finish(fillSummary(live.current).unreached);
  };

  // The clock calls the latest `end`, so the timer is started once.
  const onTimeUp = useRef(end);
  useEffect(() => {
    onTimeUp.current = end;
  });
  const { startedAt } = p;
  useEffect(() => {
    const deadline = startedAt + totalMs;
    const timer = window.setInterval(() => {
      const left = deadline - performance.now();
      setMsLeft(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(timer);
        onTimeUp.current();
      }
    }, CLOCK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [startedAt, totalMs]);

  const choose = (code: string) => {
    const now = live.current;
    const letter = fillCurrent(now);
    if (letter === null || ended.current) return;
    // A key that already shows its letter is taken: clicking it is not an answer.
    if (Object.keys(now.results).some((placed) => codeOf(layout, placed) === code)) {
      p.say("That key is taken. Pick an empty one.", "info");
      return;
    }
    const correct = codeOf(layout, letter) === code;
    const t = performance.now();
    const ms = Math.max(0, Math.round(t - lastAt.current));
    lastAt.current = t;
    p.report({ key: letter, correct, ms, scored: true }, [{ kind: "place", key: letter, correct, ms }]);
    setPressed({ code, correct, at: t });
    const next = fillAnswer(now, correct);
    live.current = next;
    setFill(next);
    const name = keyLabel(layout, letter);
    if (correct) p.say(`Right. ${name}.`, "right");
    else p.say(`Not there. ${name} is now shown where it lives.`, "wrong");
    if (fillDone(next)) end();
  };

  const letter = fillCurrent(fill);
  if (letter === null) return null;
  const name = keyLabel(layout, letter);

  const tones: Record<string, KeyTone> = {};
  const shown = new Map<string, string>();
  for (const [placed, correct] of Object.entries(fill.results)) {
    const code = codeOf(layout, placed);
    if (!code) continue;
    tones[code] = correct ? "ok" : "weak";
    shown.set(code, keyLabel(layout, placed));
  }
  const rightSoFar = Object.values(fill.results).filter(Boolean).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <span role="timer" aria-label="Time left" className="shrink-0 font-mono text-2xl tabular-nums text-main">
          {fillClock(msLeft)}
        </span>
        <ProgressBar value={msLeft / totalMs} label="Time left" className="flex-1" />
        <span className="shrink-0 font-mono text-sm tabular-nums text-sub">
          {rightSoFar} of {fill.order.length} placed
        </span>
      </div>
      <div className="flex flex-col items-center gap-6 py-4">
        <Prompt>
          <span className="block text-sm text-sub">Click the key where this letter lives</span>
          <span className="sr-only">{name}</span>
        </Prompt>
        <BigKey name={name} />
        <TurnPhone />
        <KeyboardVisual
          layout={layout}
          blank
          shape={p.shape}
          legends={p.legends}
          rows={rowsFor(layout, p.keys)}
          onKeyClick={choose}
          pressed={pressed}
          tones={tones}
          renderKey={(key) => {
            const text = shown.get(key.code);
            return text === undefined ? null : <Reveal>{text}</Reveal>;
          }}
          size="lg"
          label={`Blank keyboard. Choose the key where ${name} lives.`}
        />
      </div>
    </div>
  );
}
