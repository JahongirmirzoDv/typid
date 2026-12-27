"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { challengeFrom } from "@/features/challenge/challenge";
import { RESTART_EVENT } from "@/features/palette";
import { createRng } from "@/engine/rng";
import type { Completed } from "@/features/progress/complete";
import type { FinishedRun, TypingAreaHandle } from "@/features/typing";
import { getValue, setValue } from "@/store/db";
import { useSettings, type TestConfig } from "@/store/settings";
import { Button, EmptyState, toast } from "@/ui";
import type { CustomText } from "./build";
import { testTypeLabel, type RunExtra } from "./config";
import { CustomTextDialog } from "./CustomTextDialog";
import { LearnBanner } from "./LearnBanner";
import { ModeBar } from "./ModeBar";
import { practiceText } from "./practice";
import { Result, type ResultMeta } from "./Result";
import { TestStage, Waiting } from "./TestStage";
import { useSettingsReady } from "./useTestData";
import { recordTest, useTestRun, type ActiveCustom } from "./useTestRun";
import { ZenArea } from "./ZenArea";

type Run = Pick<FinishedRun, "record" | "stats" | "failed">;

/** A finished run and the test it belongs to. */
interface Shown {
  runKey: string;
  run: Run;
  meta: ResultMeta;
  completed: Completed | null;
}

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

/**
 * The home page: a typing test in the Monkeytype tradition. Pick a mode above
 * the text, type, and the text gives way to the result.
 */
export function TestPage() {
  const ready = useSettingsReady();
  const test = useSettings((s) => s.test);
  const setTest = useSettings((s) => s.setTest);
  const difficulty = useSettings((s) => s.difficulty);
  const liveWpm = useSettings((s) => s.liveWpm);

  const [seed, setSeed] = useState(newSeed);
  const [custom, setCustom] = useState<ActiveCustom | null>(null);
  /** True once we know whether an earlier custom text was saved. */
  const [customChecked, setCustomChecked] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [result, setResult] = useState<Shown | null>(null);

  const areaRef = useRef<TypingAreaHandle>(null);

  const { mode } = test;
  const activeCustom = mode === "custom" ? custom : null;
  const testRun = useTestRun({ config: test, difficulty, seed, custom: activeCustom }, ready);
  const { session, runKey, restart, quote, quotes } = testRun;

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
      meta: {
        typeLabel: testTypeLabel(test, level, extra),
        quote,
        zen: mode === "zen",
        challenge: challengeFrom({ config: test, seed, quoteId: quote?.id, difficulty: level }, run),
      },
      completed: null,
    });
    recordTest(run, test, level, extra)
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
      <TestStage
        ref={areaRef}
        test={testRun}
        config={test}
        onFinish={finish}
        onRestart={nextTest}
        label="Typing test. Type the words shown. Press Tab, then Enter, for a new test."
        restartLabel="New test"
      />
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
