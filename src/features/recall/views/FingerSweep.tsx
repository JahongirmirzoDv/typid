"use client";

import { useRef, useState } from "react";
import { fingerLabel } from "@/content/keyboard";
import { createRng } from "@/engine/rng";
import type { KeyTone } from "@/features/learn/visual.types";
import { Button, Kbd } from "@/ui";
import { KeyCapture } from "../KeyCapture";
import { baseKey, codeOf, fingerOf, fingerTitle, keyLabel, rowsFor, whoPresses } from "../keyset";
import { GoOn, Keycap, Prompt, RoundProgress } from "../parts";
import { sweepQuestions, type SweepQuestion } from "../questions";
import { answerQueue, continueQueue, currentItem, startQueue, type Queue } from "../queue";
import { startSweep, sweepComplete, sweepLeft, sweepPress, type Sweep } from "../sweep";
import type { ViewProps } from "../useQuestions";
import { Hands, KeyboardVisual } from "../visuals";

interface State {
  queue: Queue<SweepQuestion>;
  /** The sweep of the finger on screen; `null` once the round is over. */
  sweep: Sweep | null;
}

function open(queue: Queue<SweepQuestion>): State {
  const item = currentItem(queue);
  return { queue, sweep: item ? startSweep(item.q.finger, item.q.keys) : null };
}

/**
 * Finger sweep: a finger is named and lit, and the learner types every key it
 * owns, in any order. Enter ends the finger; the keys not found are then shown.
 */
export function FingerSweep(p: ViewProps) {
  const { layout } = p;
  const [state, setState] = useState<State>(() =>
    open(startQueue(sweepQuestions(layout, p.keys, p.knowledge, p.seed, createRng(p.seed), p.six, p.asked))),
  );
  // Key presses can arrive faster than React renders: handlers read the state from here.
  const live = useRef(state);
  const lastAt = useRef(p.startedAt);

  const set = (next: State) => {
    live.current = next;
    setState(next);
    if (next.queue.phase === "done") p.finish();
  };

  const next = () => {
    const now = live.current;
    if (now.queue.phase !== "wrong") return;
    // The correction belongs to the finger being left behind.
    p.say("", "info");
    lastAt.current = performance.now();
    set(open(continueQueue(now.queue)));
  };

  /** Ends the finger on screen: the keys not found count as missed. */
  const stop = () => {
    const now = live.current;
    const item = currentItem(now.queue);
    if (!item || !now.sweep || now.queue.phase !== "asking") return;
    const left = sweepLeft(now.sweep);
    if (left.length === 0) return;
    const ms = Math.max(0, Math.round(performance.now() - lastAt.current));
    for (const key of left) {
      p.report({ key, correct: false, ms, scored: !item.retry }, [{ kind: "finger", key, correct: false }]);
    }
    const names = left.map((key) => keyLabel(layout, key)).join(", ");
    p.say(`The ${fingerLabel(item.q.finger)} also presses ${names}.`, "wrong");
    set({ queue: answerQueue(now.queue, false), sweep: now.sweep });
  };

  const onChar = (ch: string) => {
    const now = live.current;
    if (now.queue.phase === "wrong") {
      if (ch === " ") next();
      return;
    }
    const item = currentItem(now.queue);
    const key = baseKey(layout, ch);
    if (!item || !now.sweep || key === null) return;
    const name = keyLabel(layout, key);

    // A key of this finger that is not in play this round is neither right nor wrong.
    if (!item.q.keys.includes(key) && fingerOf(layout, key, p.six) === item.q.finger) {
      p.say(`${name} is this finger's too, but it is not part of this round.`, "info");
      return;
    }

    const out = sweepPress(now.sweep, key);
    const t = performance.now();
    const ms = Math.max(0, Math.round(t - lastAt.current));
    switch (out.hit) {
      case "found": {
        lastAt.current = t;
        p.report({ key, correct: true, ms, scored: !item.retry }, [{ kind: "finger", key, correct: true }]);
        if (sweepComplete(out.sweep)) {
          p.say(`Right. That is every key of the ${fingerLabel(item.q.finger)}.`, "right");
          set(open(answerQueue(now.queue, true)));
        } else {
          const left = sweepLeft(out.sweep).length;
          p.say(`Right, ${name}. ${left} more to find.`, "right");
          set({ queue: now.queue, sweep: out.sweep });
        }
        return;
      }
      case "stray":
        // A key outside this round was a slip of the hand, not something to hold against the learner.
        if (p.keys.includes(key)) {
          p.report({ key, correct: false, ms, scored: false }, [{ kind: "finger", key, correct: false }]);
        }
        p.say(`Not this finger. ${whoPresses(layout, key, p.six)}`, "wrong");
        set({ queue: now.queue, sweep: out.sweep });
        return;
      case "strayAgain":
        p.say(`Not this finger. ${whoPresses(layout, key, p.six)}`, "wrong");
        return;
      case "again":
        p.say(`You already have ${name}.`, "info");
        return;
    }
  };

  const item = currentItem(state.queue);
  const sweep = state.sweep;
  if (!item || !sweep) return null;
  const wrong = state.queue.phase === "wrong";
  const missed = wrong ? sweepLeft(sweep) : [];
  const title = fingerTitle(item.q.finger);

  const tones: Record<string, KeyTone> = {};
  if (wrong) {
    for (const key of sweep.owned) {
      const code = codeOf(layout, key);
      if (code) tones[code] = missed.includes(key) ? "weak" : "ok";
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <RoundProgress done={state.queue.index} total={state.queue.items.length} noun="Finger" />
      <KeyCapture
        label={`Type every key the ${fingerLabel(item.q.finger)} presses`}
        onChar={onChar}
        onEnter={() => (live.current.queue.phase === "wrong" ? next() : stop())}
      >
        <Prompt>
          <span className="block text-2xl font-semibold">{title}</span>
          <span className="mt-1 block text-sm text-sub">
            Type every key it presses. It has {sweep.owned.length} {sweep.owned.length === 1 ? "key" : "keys"} in this round.
          </span>
        </Prompt>
        {/* The keyboard picture takes the place of the hands while the missed keys are shown. */}
        {!wrong && <Hands active={[item.q.finger]} size="md" />}

        <ul aria-label="Keys found" className="flex flex-wrap justify-center gap-2">
          {sweep.owned.map((key, i) => {
            const found = sweep.found[i];
            return (
              <li key={key}>
                {found !== undefined ? (
                  <Keycap tone="right">{keyLabel(layout, found)}</Keycap>
                ) : (
                  <Keycap tone="empty">
                    <span className="sr-only">not found yet</span>
                  </Keycap>
                )}
              </li>
            );
          })}
        </ul>

        {sweep.strays.length > 0 && (
          <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-sub">
            Not this finger:
            {sweep.strays.map((key) => (
              <Keycap key={key} tone="wrong">
                {keyLabel(layout, key)}
              </Keycap>
            ))}
          </p>
        )}

        {wrong ? (
          <>
            <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-sub">
              You missed:
              {missed.map((key) => (
                <Keycap key={key} tone="wrong">
                  {keyLabel(layout, key)}
                </Keycap>
              ))}
            </p>
            <KeyboardVisual
              layout={layout}
              shape={p.shape}
              legends={p.legends}
              rows={rowsFor(layout, p.keys)}
              tones={tones}
              size="md"
              label={`Keyboard with the keys of the ${fingerLabel(item.q.finger)} marked`}
            />
            <GoOn onNext={next} keys />
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-sub">
            <span>
              Cannot think of any more? Press <Kbd>Enter</Kbd>
            </span>
            <Button size="sm" onClick={stop}>
              Show me the rest
            </Button>
          </div>
        )}
      </KeyCapture>
    </div>
  );
}
