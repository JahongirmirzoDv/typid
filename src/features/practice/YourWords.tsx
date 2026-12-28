"use client";

import { useEffect, useRef, useState } from "react";
import { completeRun } from "@/features/progress/complete";
import { useSyncStatus } from "@/features/sync/status";
import { useSettingsReady } from "@/features/test/useTestData";
import { zenRun, type ZenSample } from "@/features/test/zen";
import { useHydrated } from "@/lib/useHydrated";
import { recentResults } from "@/store/db";
import { getSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Button, Kbd, toast } from "@/ui";
import { resultModeId } from "./catalog";
import { usualWpm } from "./history";
import { ModeHeader } from "./ModeHeader";
import { useEnterKey, useRestartEvent } from "./useEnter";
import { longestStop, stopLabel, taskFor, whatNext, type WritingFacts } from "./writing";

const ID = "your-words";

/** A pause this long means the learner has stopped typing for now. */
const IDLE_MS = 2000;

/** A finished piece of writing. The text is held here, in memory, and nowhere else. */
interface Written {
  text: string;
  facts: WritingFacts;
}

/** The learner stopped typing: the page comes back, and work that waited may go on. */
function handsFree(): void {
  useUi.getState().setTyping(false);
  useUi.getState().setHandsOn(false);
}

/**
 * The practice mode with nothing to copy: a small task, and a few sentences of
 * the learner's own. Only the timing and the length of the text are looked at.
 */
export function YourWords() {
  const hydrated = useHydrated();
  const settingsReady = useSettingsReady();
  const [seed] = useState(() => (typeof window === "undefined" ? "" : Math.random().toString(36).slice(2, 10)));
  /** How many tasks have been passed. */
  const [at, setAt] = useState(0);
  const [written, setWritten] = useState<Written | null>(null);
  const [usual, setUsual] = useState<number | null>(null);
  const arrived = useSyncStatus((s) => s.arrived);

  useEffect(() => {
    let live = true;
    recentResults()
      .then((rows) => live && setUsual(usualWpm(rows)))
      .catch(() => {
        // No stored results to read: the result then has no usual speed beside it.
      });
    return () => {
      live = false;
    };
  }, [arrived]);

  const next = () => {
    setWritten(null);
    setAt((n) => n + 1);
  };
  useRestartEvent(next);

  const finish = (text: string, samples: readonly ZenSample[], backspaces: number) => {
    const run = zenRun(samples);
    const { stats } = run;
    setWritten({
      text,
      facts: {
        wpm: stats.wpm,
        usualWpm: usual,
        typed: stats.keystrokes.correct,
        left: stats.chars.correct,
        backspaces,
        longestStopMs: longestStop(samples),
      },
    });
    // The run holds times and lengths, never the text, so the text cannot be stored with it.
    completeRun({ kind: "practice", mode: resultModeId(ID), run, learn: false }).catch(() =>
      toast("This result could not be saved on this device.", "error"),
    );
  };

  return (
    <div className="flex flex-1 flex-col pb-12">
      <ModeHeader id={ID} />
      <div className="flex flex-1 flex-col justify-center pb-10 pt-4">
        {hydrated && settingsReady ? (
          written ? (
            <Outcome task={taskFor(seed, at)} written={written} onNext={next} />
          ) : (
            <Writing key={at} task={taskFor(seed, at)} onFinish={finish} onNext={next} />
          )
        ) : (
          // The task is drawn in the browser. This holds its place.
          <div className="h-80" />
        )}
      </div>
    </div>
  );
}

function Writing({
  task,
  onFinish,
  onNext,
}: {
  task: string;
  onFinish(text: string, samples: readonly ZenSample[], backspaces: number): void;
  onNext(): void;
}) {
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const samples = useRef<ZenSample[]>([]);
  const backspaces = useRef(0);
  /** True while a key is held down and repeats: Backspace held is one press, not twenty. */
  const repeating = useRef(false);
  const done = useRef(false);
  const idle = useRef<number | undefined>(undefined);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    boxRef.current?.focus({ preventScroll: true });
    return () => {
      window.clearTimeout(idle.current);
      handsFree();
    };
  }, []);

  const finish = () => {
    const text = boxRef.current?.value ?? "";
    if (done.current || text.trim() === "") return;
    done.current = true;
    handsFree();
    onFinish(text, samples.current, backspaces.current);
  };

  const onInput = (e: React.InputEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    // "deleteContentBackward", or a word or a line at once: all of them are Backspace.
    const { inputType } = e.nativeEvent as InputEvent;
    if (/^delete.*Backward$/.test(inputType ?? "") && !repeating.current) backspaces.current++;
    samples.current.push({ t: performance.now(), length: el.value.length });
    // Grow with the text, so there is never a scrollbar inside the box.
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
    setEmpty(el.value.trim() === "");
    useUi.getState().setHandsOn(true);
    if (getSettings().focusMode) useUi.getState().setTyping(true);
    window.clearTimeout(idle.current);
    idle.current = window.setTimeout(() => useUi.getState().setHandsOn(false), IDLE_MS);
  };

  return (
    <div className="flex flex-col gap-6">
      <h2 id="writing-task" className="max-w-3xl text-xl font-medium text-text sm:text-2xl">
        {task}
      </h2>

      <div className="border-b-2 border-line pb-2 focus-within:border-main">
        <textarea
          ref={boxRef}
          // Esc opens the search box from here too, as in every other mode: closing it leaves the text as it was.
          data-typing-input
          rows={3}
          aria-labelledby="writing-task"
          aria-describedby="writing-how writing-stays"
          placeholder="Write two or three sentences."
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          // Some browsers send the text to a server to check its spelling. This text stays here.
          spellCheck={false}
          onInput={onInput}
          onBlur={handsFree}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            repeating.current = e.repeat;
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

      <div className="dim-while-typing flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Straight after the box in the tab order, as in every other mode: Tab, then Enter, gives something new. */}
          <Button variant="ghost" onClick={onNext}>
            Another task
          </Button>
          <Button variant="primary" onClick={finish} disabled={empty}>
            Finish <Kbd>Shift</Kbd>
            <Kbd>Enter</Kbd>
          </Button>
          <p id="writing-how" className="sr-only">
            Press Shift and Enter when you are done.
          </p>
          <p id="writing-stays" className="text-sm text-sub">
            What you write stays on this page: it is not saved and not sent.
          </p>
        </div>
        <p className="text-sm text-sub">Pasting is off here, so the speed is only what you type.</p>
      </div>
    </div>
  );
}

/** One number of the result. `value` is like "34 wpm": the number is large and the words around it small. */
function Figure({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-sub">{label}</dt>
      <dd className={`m-0 font-mono text-3xl tabular-nums ${accent ? "text-main" : "text-text"}`}>
        {value.split(/(\d+)/).map((part, i) =>
          i % 2 === 1 ? (
            part
          ) : (
            <span key={i} className="font-sans text-base text-sub">
              {part}
            </span>
          ),
        )}
      </dd>
    </div>
  );
}

function Outcome({ task, written, onNext }: { task: string; written: Written; onNext(): void }) {
  const { text, facts } = written;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const figuresRef = useRef<HTMLDListElement>(null);
  useEnterKey(onNext);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    // After a long text on a phone the page is still scrolled down to where its end was.
    figuresRef.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  return (
    <section aria-labelledby="writing-result" className="flex flex-col gap-8">
      <h2 id="writing-result" ref={headingRef} tabIndex={-1} className="sr-only">
        Your result: {Math.round(facts.wpm)} words per minute
      </h2>
      <dl ref={figuresRef} className="m-0 flex scroll-mt-4 flex-wrap gap-x-12 gap-y-5">
        <Figure label="Speed" value={`${Math.round(facts.wpm)} wpm`} accent />
        {facts.usualWpm !== null && <Figure label="When you copy a text" value={`${Math.round(facts.usualWpm)} wpm`} />}
        <Figure label="Backspace" value={`${facts.backspaces} ${facts.backspaces === 1 ? "time" : "times"}`} />
        <Figure label="Longest stop" value={stopLabel(facts.longestStopMs)} />
      </dl>
      <div className="max-w-2xl">
        <p className="text-lg text-text">{whatNext(facts)}</p>
        <p className="mt-2 text-sm text-sub">There is no accuracy here: only you know what you wanted to write.</p>
      </div>
      <div>
        <Button variant="primary" onClick={onNext}>
          Another task <Kbd>Enter</Kbd>
        </Button>
      </div>
      <section aria-labelledby="writing-text" className="max-w-3xl">
        <h3 id="writing-text" className="text-sm text-sub">
          {task}
        </h3>
        <p className="mt-2 whitespace-pre-wrap font-mono text-lg leading-relaxed text-text [overflow-wrap:anywhere]">{text}</p>
      </section>
    </section>
  );
}
