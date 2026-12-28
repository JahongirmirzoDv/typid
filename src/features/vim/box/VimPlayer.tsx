"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSettings } from "@/store/settings";
import { Button } from "@/ui";
import { useInSight } from "../learn/inSight";
import type { VimPlayerProps } from "../types";
import "./box.css";
import { matcherOf } from "./matches";
import { lookOf } from "./picture";
import { holdMs, playbackOf, stepBack, stepForward } from "./playback";
import { Rows } from "./Rows";
import { smallFor } from "./small";
import { VimKeys } from "./VimKeys";
import { describeLines, modeWords, plainMessage } from "./words";

const LESS_MOTION = "(prefers-reduced-motion: reduce)";
function watchMotion(onChange: () => void) {
  const query = window.matchMedia?.(LESS_MOTION);
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** True when the system or the learner's settings ask for less motion. */
function useCalm(): boolean {
  const system = useSyncExternalStore(watchMotion, () => window.matchMedia?.(LESS_MOTION).matches ?? false, () => false);
  return useSettings((s) => s.motion === "reduce") || system;
}

/** Plays keys on a text, one beat after another, with a caption for each. Takes no keys itself. */
export function VimPlayer({ start, before, beats, autoPlay = false, onEnd }: VimPlayerProps) {
  const playback = useMemo(() => playbackOf(start, beats, before), [start, beats, before]);
  const { frames } = playback;
  const calm = useCalm();
  const [at, setAt] = useState(0);
  const [wantsPlay, setWantsPlay] = useState(autoPlay);
  const playing = wantsPlay && !calm;

  const last = frames.length - 1;
  const frame = frames[Math.min(at, last)];
  const { state } = frame;
  const beat = frame.beat < 0 ? null : beats[frame.beat];
  const ended = at >= last;

  useEffect(() => {
    if (!playing || at >= last) return;
    const timer = window.setTimeout(() => setAt(at + 1), holdMs(playback, at, beats));
    return () => window.clearTimeout(timer);
  }, [playing, at, last, playback, beats]);

  const end = useRef({ onEnd, told: false });
  useEffect(() => {
    end.current.onEnd = onEnd;
  });
  useEffect(() => {
    if (!ended || end.current.told) return;
    end.current.told = true;
    end.current.onEnd?.();
  }, [ended]);

  const rows = Math.max(...frames.map((f) => Math.min(f.state.lines.length, f.state.options.height)));
  const small = useMemo(() => smallFor(frames[0].state.lines, "alone"), [frames]);
  const root = useRef<HTMLDivElement>(null);
  useInSight(root);
  const [modeName, meaning] = modeWords(state.mode).split(/(?=:)/);
  const note = plainMessage(state.message) ?? (beat?.fails && frame.pressed > 0 ? { tone: "info" as const, text: "Vim beeps, and nothing happens." } : null);

  const goTo = (to: number) => {
    setWantsPlay(false);
    setAt(to);
  };
  const play = () => {
    if (ended) setAt(0);
    setWantsPlay(ended || !playing);
  };

  return (
    <div ref={root} className="@container flex flex-col gap-4">
      <div className="vb" data-mode={state.mode} data-small={small} translate="no">
        <div className="vb-window cursor-default!" style={{ "--vb-rows": rows } as React.CSSProperties}>
          <Rows look={{ ...lookOf(state), matches: matcherOf(state) }} />
          {state.output.length > 0 && <div className="vb-output">{state.output.join("\n")}</div>}
        </div>
        <div className="vb-status">
          <div className="vb-bar">
            <span className="vb-mode">
              <span>{modeName}</span>
              <span className="vb-meaning">{meaning}</span>
            </span>
            <span className="vb-pending">{state.pending}</span>
            <span className="vb-recording">{state.recording === null ? "" : `recording @${state.recording}`}</span>
          </div>
          <div className="vb-says" data-tone={state.prompt ? "prompt" : (note?.tone ?? "")}>
            {state.prompt ? (
              <span>
                {state.prompt}
                {state.commandLine}
                <span className="vb-block"> </span>
              </span>
            ) : (
              note && <span>{note.text}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex min-h-10 items-center justify-center">
        {beat && <VimKeys keys={playback.beats[frame.beat].keys} next={frame.pressed} from={playback.beats[frame.beat].start.mode} />}
      </div>
      {/* Two lines are kept free, three on a phone, so the buttons stay where they are. */}
      <p data-see aria-live="polite" className="min-h-[5.25rem] text-center text-lg leading-7 text-text @xl:min-h-14">
        {beat?.say ?? (calm ? "This is the text before the first key. Go on one step at a time." : "This is the text before the first key.")}
      </p>
      <p className="sr-only">
        {describeLines(state.lines).join(" ")} {modeWords(state.mode)}.
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button variant="secondary" aria-label="One step back" title="One step back" disabled={at === 0} onClick={() => goTo(stepBack(frames, at))}>
          <ChevronLeft aria-hidden className="size-5" />
        </Button>
        {!calm && (
          <Button variant={ended || playing ? "secondary" : "primary"} className="min-w-28" onClick={play}>
            {ended ? <RotateCcw aria-hidden className="size-4" /> : playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
            {ended ? "Again" : playing ? "Pause" : "Play"}
          </Button>
        )}
        {calm && (
          <Button variant="secondary" className="min-w-28" disabled={at === 0} onClick={() => goTo(0)}>
            <RotateCcw aria-hidden className="size-4" />
            Again
          </Button>
        )}
        <Button variant={calm && !ended ? "primary" : "secondary"} aria-label="One step forward" title="One step forward" disabled={ended} onClick={() => goTo(stepForward(frames, at))}>
          <ChevronRight aria-hidden className="size-5" />
        </Button>
        {beats.length > 1 && (
          <span className="ml-2 min-w-[5ch] font-mono text-sm tabular-nums text-sub">
            {frame.beat + 1} / {beats.length}
          </span>
        )}
      </div>
    </div>
  );
}
