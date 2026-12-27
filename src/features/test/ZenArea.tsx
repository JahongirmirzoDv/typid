"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Button, Kbd } from "@/ui";
import { zenLive, zenRun, type ZenSample } from "./zen";

export type ZenResult = ReturnType<typeof zenRun>;

const LIVE_EVERY_MS = 250;

/** A pause this long means the learner has stopped typing for now. */
const IDLE_MS = 2000;

/** The learner stopped typing: the page comes back, and work that waited may go on. */
function handsFree(): void {
  useUi.getState().setTyping(false);
  useUi.getState().setHandsOn(false);
}

/**
 * Zen mode: no text to copy, just a place to type. The box is a plain text
 * field the browser handles itself; this component only notes how long the
 * text is after each change, and counts from that.
 */
export function ZenArea({
  onFinish,
  onRestart,
  showWpm,
}: {
  onFinish(run: ZenResult): void;
  onRestart(): void;
  showWpm: boolean;
}) {
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const samples = useRef<ZenSample[]>([]);
  const done = useRef(false);
  const [live, setLive] = useState({ chars: 0, wpm: 0 });
  const [started, setStarted] = useState(false);

  useEffect(() => {
    boxRef.current?.focus({ preventScroll: true });
    return handsFree;
  }, []);

  // While typing, refresh the counters a few times a second rather than on every key.
  useEffect(() => {
    if (!started) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      setLive(zenLive(samples.current, now));
      if (now - (samples.current.at(-1)?.t ?? 0) > IDLE_MS) useUi.getState().setHandsOn(false);
    }, LIVE_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [started]);

  const finish = () => {
    if (done.current || samples.current.length === 0) return;
    done.current = true;
    handsFree();
    onFinish(zenRun(samples.current));
  };

  const onInput = () => {
    const el = boxRef.current;
    if (!el) return;
    samples.current.push({ t: performance.now(), length: el.value.length });
    // Grow with the text, so there is never a scrollbar inside the box.
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
    if (!started) setStarted(true);
    useUi.getState().setHandsOn(true);
    if (getSettings().focusMode) useUi.getState().setTyping(true);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className={`flex h-8 items-baseline gap-6 font-mono text-2xl tabular-nums ${started ? "text-main" : "text-sub"}`}>
        <span>
          {live.chars}
          <span className="ml-1 text-sm text-sub">{live.chars === 1 ? "character" : "characters"}</span>
        </span>
        {started && showWpm && (
          <span>
            {Math.round(live.wpm)}
            <span className="ml-1 text-sm text-sub">wpm</span>
          </span>
        )}
      </div>

      <div className="border-b-2 border-line pb-2 focus-within:border-main">
        <textarea
          ref={boxRef}
          rows={3}
          aria-label="Zen mode. Type anything you like. Press Shift and Enter when you are done."
          placeholder="Type anything you like."
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onInput={onInput}
          onBlur={handsFree}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.shiftKey) {
              e.preventDefault();
              finish();
            }
          }}
          className="block w-full resize-none overflow-hidden bg-transparent font-mono leading-[1.6] text-text caret-caret placeholder:text-sub"
          // The line under the box is its focus mark; the site-wide ring around a whole page of text would shout.
          style={{ fontSize: "var(--typing-size)", outline: "none" }}
        />
      </div>

      <div className="dim-while-typing flex flex-wrap items-center gap-3">
        {/* Straight after the box in the tab order, as in every other mode: Tab, then Enter, starts again. */}
        <Button variant="ghost" onClick={onRestart} aria-label="Start again with an empty page">
          <RotateCcw aria-hidden size={16} />
          Start again
        </Button>
        <Button variant="primary" onClick={finish} disabled={!started}>
          Finish <Kbd>Shift</Kbd>
          <Kbd>Enter</Kbd>
        </Button>
        <p className="text-sm text-sub">Pasting is off here, so the count is only what you type.</p>
      </div>
    </div>
  );
}
