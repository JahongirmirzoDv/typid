"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RESTART_EVENT } from "@/features/palette";
import { createRng } from "@/engine/rng";
import { completeRun, isWrittenWord, type Completed } from "@/features/progress/complete";
import { TypingArea, useRun, type FinishedRun, type TypingAreaHandle } from "@/features/typing";
import { getValue, setValue } from "@/store/db";
import { useSettings, type TestConfig } from "@/store/settings";
import { Button, EmptyState, toast } from "@/ui";
import { buildSession, pickQuote, runLength, type CustomText, type RunSpec } from "./build";
import { modeId, runInfo, testTypeLabel, usesWordList, type RunExtra } from "./config";
import { CustomTextDialog } from "./CustomTextDialog";
import { LearnBanner } from "./LearnBanner";
import { LiveLine, type LiveLineHandle } from "./LiveLine";
import { ModeBar } from "./ModeBar";
import { practiceText } from "./practice";
import { Result, type ResultMeta } from "./Result";
import { TestKeyboard, type TestKeyboardHandle } from "./TestKeyboard";
import { useQuotes, useSettingsReady, useWordPool } from "./useTestData";
import { ZenArea } from "./ZenArea";

type Run = Pick<FinishedRun, "record" | "stats" | "failed">;

/** A finished run and the test it belongs to. */
interface Shown {
  runKey: string;
  run: Run;
  meta: ResultMeta;
  completed: Completed | null;
}

/** The custom text in use. `id` changes with the text, so a new text starts a new run. */
type ActiveCustom = CustomText & { id: number };

/** Where the learner's last own text is kept, so custom mode survives a reload. */
const CUSTOM_KEY = "test.customText";

let customCount = 0;
const nextCustomId = () => ++customCount;

/** A fresh seed for a fresh text. */
function newSeed(): string {
  // Prerendering has no visitor to vary the text for, and its session is never shown.
  if (typeof window === "undefined") return "prerender";
  return Math.random().toString(36).slice(2, 10);
}

/** Holds the place of the text while it is not there yet, so nothing jumps when it arrives. */
function Waiting({ children }: { children?: ReactNode }) {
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
 * The home page: a typing test in the Monkeytype tradition. Pick a mode above
 * the text, type, and the text gives way to the result.
 */
export function TestPage() {
  const ready = useSettingsReady();
  const test = useSettings((s) => s.test);
  const setTest = useSettings((s) => s.setTest);
  const onError = useSettings((s) => s.onError);
  const backspace = useSettings((s) => s.backspace);
  const difficulty = useSettings((s) => s.difficulty);
  const liveWpm = useSettings((s) => s.liveWpm);
  const liveAccuracy = useSettings((s) => s.liveAccuracy);
  const testKeyboard = useSettings((s) => s.testKeyboard);

  const [seed, setSeed] = useState(newSeed);
  const [custom, setCustom] = useState<ActiveCustom | null>(null);
  /** True once we know whether an earlier custom text was saved. */
  const [customChecked, setCustomChecked] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [result, setResult] = useState<Shown | null>(null);

  const areaRef = useRef<TypingAreaHandle>(null);
  const liveRef = useRef<LiveLineHandle>(null);
  const keyboardRef = useRef<TestKeyboardHandle>(null);

  const { mode } = test;
  const pool = useWordPool(ready && usesWordList(mode) ? test.tier : null);
  const quotes = useQuotes(ready && mode === "quote");
  const quote = useMemo(
    () => (mode === "quote" && quotes ? pickQuote(quotes, test.quoteLength, createRng(`quote:${seed}`)) : null),
    [mode, quotes, test.quoteLength, seed],
  );
  const activeCustom = mode === "custom" ? custom : null;

  const spec: RunSpec = { config: test, seed, rules: { onError, backspace, difficulty }, pool, quote, custom: activeCustom };
  // Everything that decides the text. A change here is a new test; "Repeat" keeps it and bumps `attempt`.
  const key = [
    ready,
    modeId(test),
    test.tier,
    test.punctuation,
    test.numbers,
    onError,
    backspace,
    difficulty,
    seed,
    pool?.length ?? 0,
    quote?.id ?? "",
    activeCustom?.id ?? 0,
  ].join("|");
  const { session, attempt, restart } = useRun(() => buildSession(spec), key);
  const runKey = `${key}#${attempt}`;
  const total = useMemo(
    () => runLength({ config: test, seed: "", rules: { onError, backspace, difficulty }, pool: null, quote, custom: activeCustom }),
    [test, onError, backspace, difficulty, quote, activeCustom],
  );

  // Custom mode after a reload: bring back the text that was last used.
  useEffect(() => {
    if (!ready || mode !== "custom" || custom || customChecked) return;
    let live = true;
    getValue<{ text?: unknown; keepNewlines?: unknown }>(CUSTOM_KEY)
      .then((saved) => {
        if (!live) return;
        if (saved && typeof saved.text === "string" && saved.text.length > 0) {
          setCustom({ id: nextCustomId(), text: saved.text, keepNewlines: saved.keepNewlines === true });
        }
        setCustomChecked(true);
      })
      .catch(() => {
        if (live) setCustomChecked(true);
      });
    return () => {
      live = false;
    };
  }, [ready, mode, custom, customChecked]);

  /** Hands the keyboard back to the text, once whatever was open has closed. */
  const refocus = () => {
    window.setTimeout(() => areaRef.current?.focus(), 0);
  };

  /** A new test with a new text. */
  const nextTest = () => {
    setResult(null);
    setSeed(newSeed());
  };

  /** The same text again. */
  const repeat = () => {
    setResult(null);
    restart();
  };

  // The command palette's "Restart" asks every page to start over.
  const nextTestRef = useRef(nextTest);
  useEffect(() => {
    nextTestRef.current = nextTest;
  });
  useEffect(() => {
    const onRestart = () => {
      nextTestRef.current();
      window.setTimeout(() => areaRef.current?.focus(), 0);
    };
    window.addEventListener(RESTART_EVENT, onRestart);
    return () => window.removeEventListener(RESTART_EVENT, onRestart);
  }, []);

  const changeConfig = (patch: Partial<TestConfig>) => {
    setTest(patch);
    nextTest();
  };

  const finish = (run: Run) => {
    const level = mode === "zen" ? "normal" : difficulty;
    const extra: RunExtra = { quoteId: quote?.id, quoteLength: quote?.length, practice: activeCustom?.practice };
    setResult({
      runKey,
      run,
      meta: { typeLabel: testTypeLabel(test, level, extra), quote, zen: mode === "zen" },
      completed: null,
    });
    // The one place this run is recorded. Zen has no target text, so it teaches the key statistics nothing.
    // Only words go to "My missed words": a number typed wrong is not a word to practise.
    completeRun({ kind: "test", mode: modeId(test), run, info: runInfo(test, level, extra), learn: mode !== "zen", missedWords: isWrittenWord })
      .then((completed) => setResult((shown) => (shown && shown.run === run ? { ...shown, completed } : shown)))
      .catch(() => toast("This result could not be saved on this device.", "error"));
  };

  const applyCustom = (text: CustomText) => {
    setCustom({ ...text, id: nextCustomId() });
    setCustomChecked(true);
    setCustomOpen(false);
    setResult(null);
    if (mode !== "custom") setTest({ mode: "custom" });
    setValue(CUSTOM_KEY, { text: text.text, keepNewlines: text.keepNewlines }, Date.now()).catch(() => {
      // Not saved: the text still works for this visit.
    });
    refocus();
  };

  const practise = (missed: string[], slow: string[]) => {
    const text = practiceText(missed, slow, createRng(newSeed()));
    if (!text) return;
    setCustom({ id: nextCustomId(), text, keepNewlines: false, practice: true });
    setResult(null);
    setTest({ mode: "custom" });
  };

  const shown = result && result.runKey === runKey ? result : null;
  const chooseText = (
    <Button variant="primary" onClick={() => setCustomOpen(true)}>
      Choose a text
    </Button>
  );

  let stage: ReactNode;
  if (shown) {
    stage = (
      <Result run={shown.run} meta={shown.meta} completed={shown.completed} onNext={nextTest} onRepeat={repeat} onPractise={practise} />
    );
  } else if (!ready) {
    stage = <Waiting />;
  } else if (mode === "zen") {
    stage = <ZenArea key={runKey} onFinish={finish} onRestart={nextTest} showWpm={liveWpm} />;
  } else if (mode === "custom" && !activeCustom) {
    stage = customChecked ? (
      <EmptyState title="Type your own text">
        <p className="mb-4">Paste something you want to practise, or load a .txt file.</p>
        {chooseText}
      </EmptyState>
    ) : (
      <Waiting />
    );
  } else if (session.words.length === 0) {
    stage =
      mode === "custom" ? (
        <EmptyState title="This text has nothing to type">
          <p className="mb-4">It has no letters, numbers or symbols a keyboard can type. Pick another one.</p>
          {chooseText}
        </EmptyState>
      ) : mode === "quote" && quotes ? (
        <Waiting>No quote of that length was found. Try another length.</Waiting>
      ) : (
        <Waiting>{mode === "quote" ? "Finding a quote…" : "Getting the words ready…"}</Waiting>
      );
  } else {
    stage = (
      <div className="flex flex-col gap-3">
        <LiveLine
          key={`live:${runKey}`}
          ref={liveRef}
          mode={mode === "time" ? "time" : "count"}
          seconds={test.seconds}
          total={total}
          showWpm={liveWpm}
          showAccuracy={liveAccuracy}
        />
        <TypingArea
          key={`text:${runKey}`}
          ref={areaRef}
          session={session}
          lines={3}
          onFinish={finish}
          onLive={(live) => liveRef.current?.update(live)}
          onKeystroke={testKeyboard === "off" ? undefined : (k) => keyboardRef.current?.key(k)}
          onErase={testKeyboard === "off" ? undefined : (next) => keyboardRef.current?.next(next)}
          label="Typing test. Type the words shown. Press Tab, then Enter, for a new test."
        />
        {/* Straight after the text in the tab order: Tab, then Enter, starts a new test. */}
        <div className="dim-while-typing flex justify-center">
          <Button variant="ghost" onClick={nextTest} aria-label="New test" title="New test (Tab, then Enter)">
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

  return (
    <div className="flex flex-1 flex-col gap-4 pb-12 pt-2">
      <h1 className="sr-only">Typing test</h1>
      <LearnBanner />
      <ModeBar config={test} onChange={changeConfig} onCustom={() => setCustomOpen(true)} onSettled={refocus} />
      <div className={`flex flex-1 flex-col ${shown ? "pt-6" : "justify-center pb-20"}`}>{stage}</div>
      <CustomTextDialog
        open={customOpen}
        initial={custom}
        onUse={applyCustom}
        onClose={() => {
          setCustomOpen(false);
          refocus();
        }}
      />
    </div>
  );
}
