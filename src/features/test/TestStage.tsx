"use client";

import { RotateCcw } from "lucide-react";
import { useRef, type ReactNode, type Ref } from "react";
import { TypingArea, type FinishedRun, type Live, type TypingAreaHandle } from "@/features/typing";
import { useSettings, type TestConfig } from "@/store/settings";
import { Button } from "@/ui";
import { LiveLine, type LiveLineHandle } from "./LiveLine";
import { TestKeyboard, type TestKeyboardHandle } from "./TestKeyboard";
import type { TestRun } from "./useTestRun";

/** Holds the place of the text while it is not there yet, so nothing jumps when it arrives. */
export function Waiting({ children }: { children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="h-8" />
      <div
        role="status"
        className="grid place-items-center text-sm text-sub"
        style={{ height: "calc(var(--typing-size) * 1.6 * 3)" }}
      >
        {children}
      </div>
      <div className="h-9" />
    </div>
  );
}

/**
 * A test while it is typed: the live line, the text, the button that starts
 * over and, for learners who want it, the on-screen keyboard.
 */
export function TestStage({
  test,
  config,
  onFinish,
  onRestart,
  onLive,
  label,
  restartLabel,
  children,
  ref,
}: {
  test: Pick<TestRun, "session" | "runKey" | "total">;
  config: Pick<TestConfig, "mode" | "seconds">;
  onFinish(run: FinishedRun): void;
  onRestart(): void;
  /** The typing area's summaries, a few times a second. */
  onLive?(live: Live): void;
  /** Describes the text for screen readers. */
  label: string;
  /** What the button after the text does: "New test". */
  restartLabel: string;
  /** Shown between the live line and the text. */
  children?: ReactNode;
  ref?: Ref<TypingAreaHandle>;
}) {
  const liveWpm = useSettings((s) => s.liveWpm);
  const liveAccuracy = useSettings((s) => s.liveAccuracy);
  const testKeyboard = useSettings((s) => s.testKeyboard);
  const liveRef = useRef<LiveLineHandle>(null);
  const keyboardRef = useRef<TestKeyboardHandle>(null);
  const { session, runKey, total } = test;

  return (
    <div className="flex flex-col gap-3">
      <LiveLine
        key={`live:${runKey}`}
        ref={liveRef}
        mode={config.mode === "time" ? "time" : "count"}
        seconds={config.seconds}
        total={total}
        showWpm={liveWpm}
        showAccuracy={liveAccuracy}
      />
      {children}
      <TypingArea
        key={`text:${runKey}`}
        ref={ref}
        session={session}
        lines={3}
        onFinish={onFinish}
        onLive={(live) => {
          liveRef.current?.update(live);
          onLive?.(live);
        }}
        onKeystroke={testKeyboard === "off" ? undefined : (k) => keyboardRef.current?.key(k)}
        onErase={testKeyboard === "off" ? undefined : (next) => keyboardRef.current?.next(next)}
        label={label}
      />
      {/* Straight after the text in the tab order: Tab, then Enter, starts over. */}
      <div className="dim-while-typing flex justify-center">
        <Button variant="ghost" onClick={onRestart} aria-label={restartLabel} title={`${restartLabel} (Tab, then Enter)`}>
          <RotateCcw aria-hidden size={18} />
        </Button>
      </div>
      {testKeyboard !== "off" && (
        <div className="mt-4">
          <TestKeyboard key={runKey} ref={keyboardRef} first={session.expected()} showNext={testKeyboard === "next"} />
        </div>
      )}
    </div>
  );
}
