"use client";

import { useEffect, useRef, useState } from "react";
import { formatSeconds } from "../catalog";
import type { GameEngine } from "../engine";
import { MEDALS, PENALTY_MS, ghostProgress, medalTimeMs, timeMs, type AlphabetState } from "../models/alphabet";
import { Hud, HudStat, write } from "./stage";

/** The mark for a space key: a low open box. */
function SpaceMark() {
  return <span aria-label="space" className="mt-3 block h-1.5 w-4 border-x-2 border-b-2 border-current" />;
}

/**
 * Alphabet Sprint on screen: the clock, the letters to type, and two bars
 * (this run and the ghost of the best run). Drawn from the model on every
 * frame by writing straight to the elements.
 */
export function AlphabetView({ engine, bestMs }: { engine: GameEngine<AlphabetState>; bestMs: number | null }) {
  // A view lives for one round, so the keys of that round can be read once.
  const [keys] = useState<readonly string[]>(() => engine.current()?.keys ?? []);
  const timeRef = useRef<HTMLDivElement>(null);
  const slipsRef = useRef<HTMLDivElement>(null);
  const lettersRef = useRef<HTMLDivElement>(null);
  const youRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let shown = -1;
    const stopDraw = engine.onDraw((s) => {
      const ms = timeMs(s);
      write(timeRef.current, formatSeconds(ms));
      write(slipsRef.current, s.mistakes === 0 ? "0" : `${s.mistakes} (+${formatSeconds(s.mistakes * PENALTY_MS)} s)`);
      if (youRef.current) youRef.current.style.width = `${(s.keys.length > 0 ? s.index / s.keys.length : 0) * 100}%`;
      if (ghostRef.current) ghostRef.current.style.width = `${ghostProgress(ms, bestMs) * 100}%`;
      write(hintRef.current, s.started ? "" : "The clock starts on your first key.");
      if (s.index === shown) return;
      shown = s.index;
      const cells = lettersRef.current?.children;
      if (!cells) return;
      for (let i = 0; i < cells.length; i++) {
        (cells[i] as HTMLElement).dataset.state = i < s.index ? "done" : i === s.index ? "now" : "todo";
      }
    });
    // A wrong key nudges the letter that is waiting.
    const stopEvents = engine.onEvents((events, s) => {
      if (!events.some((e) => e.type === "wrong")) return;
      const cell = lettersRef.current?.children[s.index] as HTMLElement | undefined;
      if (!cell) return;
      cell.classList.remove("animate-[ty-nudge_160ms_ease]");
      // Reading the size restarts the animation when the class comes back.
      void cell.offsetWidth;
      cell.classList.add("animate-[ty-nudge_160ms_ease]");
    });
    return () => {
      stopDraw();
      stopEvents();
    };
  }, [engine, bestMs]);

  return (
    <>
      <Hud>
        <HudStat label="Time" valueRef={timeRef} accent />
        <HudStat label="Wrong keys" valueRef={slipsRef} />
        {bestMs !== null && (
          <div>
            <div className="text-xs text-sub">Best</div>
            <div className="font-mono text-xl tabular-nums leading-tight text-text">{formatSeconds(bestMs)}</div>
          </div>
        )}
      </Hud>
      <div className="rounded-theme bg-surface px-4 py-8 sm:px-8 sm:py-10">
        <div
          ref={lettersRef}
          aria-label={`Type: ${keys.map((k) => (k === " " ? "space" : k)).join(" ")}`}
          className="mx-auto flex max-w-2xl flex-wrap justify-center gap-1.5 font-mono text-2xl sm:text-3xl"
        >
          {keys.map((k, i) => (
            <span
              key={i}
              data-state={i === 0 ? "now" : "todo"}
              className="grid h-11 w-8 place-items-center rounded-md text-sub motion-reduce:animate-none data-[state=done]:text-main data-[state=now]:bg-main data-[state=now]:text-on-main sm:h-12 sm:w-10"
            >
              {k === " " ? <SpaceMark /> : k}
            </span>
          ))}
        </div>

        <div className="mx-auto mt-10 grid max-w-2xl grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 text-sm text-sub">
          <span>You</span>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div ref={youRef} className="h-full w-0 rounded-full bg-main" />
          </div>
          {bestMs !== null && (
            <>
              <span>Your best</span>
              <div aria-hidden className="h-2 overflow-hidden rounded-full bg-surface-2">
                <div ref={ghostRef} className="h-full w-0 rounded-full bg-sub" />
              </div>
            </>
          )}
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-sub">
          {MEDALS.map(({ medal }, i) => (
            <span key={medal}>
              {i > 0 && " · "}
              <span className="capitalize">{medal}</span>{" "}
              <span className="font-mono tabular-nums">{formatSeconds(medalTimeMs(medal, keys.length))} s</span>
            </span>
          ))}
        </p>
        <p ref={hintRef} className="mt-3 h-5 text-center text-sm text-sub" />
      </div>
    </>
  );
}
