"use client";

import { Check, Minus, Plus, RotateCcw, SkipForward } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { storeOf } from "@/content/layouts";
import { WORD_TIERS, type WordTier } from "@/content/words";
import { explain, type KeyStat } from "@/engine/adaptive";
import { TypingSession } from "@/engine/session";
import { useCourse } from "@/features/learn/useCourse";
import { toneLook, type KeyTone } from "@/features/learn/visuals";
import { useEnterKey, useRestartEvent } from "@/features/practice/useEnter";
import { completeRun, madeOfListedWords } from "@/features/progress/complete";
import { LiveLine, type LiveLineHandle } from "@/features/test/LiveLine";
import { useSettingsReady, useWordPool } from "@/features/test/useTestData";
import { TypingArea, type FinishedRun } from "@/features/typing";
import { useHydrated } from "@/lib/useHydrated";
import { getKeyStats, getPairStats, getValue, setValue } from "@/store/db";
import { useProgress } from "@/store/progress";
import { useSettings } from "@/store/settings";
import { Button, ButtonLink, EmptyState, Kbd, PageHeader, Segmented, Stat, Switch, toast } from "@/ui";
import {
  ACCURACY_GATE,
  allMastered,
  buildDrill,
  chooseFocus,
  keysInPlay,
  nextMastered,
  summarizeDrill,
  toneOf,
  type DrillSummary,
} from "./drill";

/** Where the learner's word list and "All keys" choice are kept. */
const PREFS_KEY = "trainer.prefs";
/** Where the mastered marks of a layout are kept, so a key keeps its mark through a small dip. */
const masteredKey = (layout: string) => `trainer.mastered.${storeOf(layout)}`;

const MIN_TARGET = 10;
const MAX_TARGET = 200;
const TARGET_STEP = 5;

/** Every letter: the mastered marks are kept for all of them, whichever are in play. */
const ALL_LETTERS = keysInPlay([], true);

interface Prefs {
  tier: WordTier;
  allKeys: boolean;
}

interface Stats {
  keyStats: Readonly<Record<string, KeyStat>>;
  pairStats: Readonly<Record<string, KeyStat>>;
}

interface Seed {
  seed: string;
  now: number;
  /** The last word of the drill before, so the next one does not open with it. */
  previous: string | null;
}

/** The part of the learner's progress that decides which keys are in play. */
interface Learner {
  /** The seed of the drill it belongs to. */
  seed: string;
  knownKeys: readonly string[];
  /** Someone who types already has every letter in play. */
  experienced: boolean;
}

/** A finished drill; `summary` arrives once the drill is saved and the key statistics are read again. */
interface Done {
  run: FinishedRun;
  summary: DrillSummary | null;
}

function freshSeed(previous: string | null = null): Seed {
  // Prerendering has no visitor to vary the drill for, and its drill is never shown.
  if (typeof window === "undefined") return { seed: "prerender", now: 0, previous };
  return { seed: Math.random().toString(36).slice(2, 10), now: Date.now(), previous };
}

function readPrefs(stored: unknown): Prefs {
  const src = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const tier = WORD_TIERS.includes(src.tier as WordTier) ? (src.tier as WordTier) : "1k";
  return { tier, allKeys: src.allKeys === true };
}

const TONE_WORD: Readonly<Record<KeyTone, string>> = {
  none: "not typed yet",
  weak: "weak",
  ok: "getting there",
  good: "strong",
};

function tileClass(tone: KeyTone): string {
  const look = toneLook(tone);
  const edge = look.edge ? `${look.edge.border} ${look.edge.dashed ? "border-dashed" : ""}` : "border-transparent";
  return `${look.bg} ${look.ink} ${edge}`;
}

function Waiting({ children }: { children?: ReactNode }) {
  return (
    <div role="status" className="grid place-items-center text-sm text-sub" style={{ height: "calc(var(--typing-size) * 1.6 * 3 + 5rem)" }}>
      {children}
    </div>
  );
}

/** What a finished drill changed, and the way on to the next one. */
function Summary({ done, onNext }: { done: Done; onNext(): void }) {
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { stats } = done.run;
  const summary = done.summary;
  // The next drill is built from the new key statistics, so it waits for them.
  useEnterKey(onNext, summary !== null);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section aria-labelledby={`${id}-done`} className="flex flex-col items-center gap-6 text-center">
      <h2 id={`${id}-done`} ref={headingRef} tabIndex={-1} className="sr-only">
        Drill finished: {Math.floor(stats.accuracy)} percent accuracy, {Math.round(stats.wpm)} words per minute
      </h2>
      <div className="flex flex-wrap items-end justify-center gap-10">
        <Stat label="accuracy" value={`${Math.floor(stats.accuracy)}%`} accent size="lg" />
        <Stat label="wpm" value={Math.round(stats.wpm)} size="lg" />
      </div>

      <div role="status" className="flex min-h-24 flex-col items-center gap-3">
        {summary && (
          <>
            <p className="text-lg text-text">{summary.message}</p>
            {summary.slowDown && (
              <p className="max-w-md text-sm text-sub">
                Under {ACCURACY_GATE}% accuracy, speed does not count. Aim for the right key every time and the speed will come.
              </p>
            )}
            {summary.improved.length > 0 && (
              <ul className="flex flex-wrap justify-center gap-2 font-mono text-sm" aria-label="Keys that got stronger">
                {summary.improved.map((k) => (
                  <li key={k.key} className="rounded-theme bg-surface px-2.5 py-1 tabular-nums">
                    <span className="text-text">{k.key.toUpperCase()}</span>{" "}
                    <span className="text-sub">
                      {k.from}% <span aria-hidden>→</span>
                      <span className="sr-only">to</span>{" "}
                    </span>
                    <span className="text-success">{k.to}%</span>
                  </li>
                ))}
              </ul>
            )}
            {summary.newlyMastered.length > 0 && (
              <p className="text-sm text-text">
                Mastered: <span className="font-mono">{summary.newlyMastered.map((k) => k.toUpperCase()).join(" ")}</span>
              </p>
            )}
          </>
        )}
      </div>

      <Button variant="primary" onClick={onNext} disabled={summary === null}>
        Next drill <Kbd>Enter</Kbd>
      </Button>
    </section>
  );
}

/**
 * The smart trainer: a loop of short drills made of real words that lean on
 * the learner's weakest keys. Above the text are the keys in play, coloured
 * from weak to strong, and the focus key with the reason it was picked.
 */
export function Trainer() {
  const hydrated = useHydrated();
  const settingsReady = useSettingsReady();
  const course = useCourse();
  const profile = useProgress((s) => s.profile);
  const layoutId = useSettings((s) => s.layout);
  const onError = useSettings((s) => s.onError);
  const backspace = useSettings((s) => s.backspace);
  const targetWpm = useSettings((s) => s.targetWpm);
  const liveWpm = useSettings((s) => s.liveWpm);
  const liveAccuracy = useSettings((s) => s.liveAccuracy);
  const setSetting = useSettings((s) => s.set);

  const [prefs, setPrefs] = useState<Prefs | null>(null);
  /** Key statistics and mastered marks, read together for one layout. */
  const [loaded, setLoaded] = useState<{ layout: string; stats: Stats; mastered: string[] } | null>(null);
  const [seed, setSeed] = useState(freshSeed);
  /** What was known about the learner when the drill of this seed was made. */
  const [held, setHeld] = useState<Learner | null>(null);
  /** The focus key the learner picked by clicking a tile. */
  const [chosen, setChosen] = useState<string | null>(null);
  /** Focus keys skipped for this visit. */
  const [skipped, setSkipped] = useState<string[]>([]);
  const [done, setDone] = useState<Done | null>(null);
  /** True while the keyboard is being used on the controls, so a rebuilt drill does not pull the focus away. */
  const [hold, setHold] = useState(false);
  const liveRef = useRef<LiveLineHandle>(null);

  const base = hydrated && settingsReady && course.ready;

  useEffect(() => {
    if (!base) return;
    let live = true;
    getValue<unknown>(PREFS_KEY)
      .then((stored) => live && setPrefs(readPrefs(stored)))
      .catch(() => live && setPrefs(readPrefs(null)));
    return () => {
      live = false;
    };
  }, [base]);

  useEffect(() => {
    if (!base) return;
    let live = true;
    Promise.all([getKeyStats(layoutId), getPairStats(layoutId), getValue<unknown>(masteredKey(layoutId))])
      .then(([keyStats, pairStats, stored]) => {
        if (!live) return;
        const was = new Set(Array.isArray(stored) ? stored.filter((k): k is string => typeof k === "string") : []);
        // Keys that reached the bar in tests and other practice are marked too.
        const mastered = nextMastered(ALL_LETTERS, keyStats, useSettings.getState().targetWpm, was, true);
        setLoaded({ layout: layoutId, stats: { keyStats, pairStats }, mastered });
      })
      .catch(() => live && setLoaded({ layout: layoutId, stats: { keyStats: {}, pairStats: {} }, mastered: [] }));
    return () => {
      live = false;
    };
  }, [base, layoutId]);

  const data = loaded && loaded.layout === layoutId ? loaded : null;
  const ready = base && prefs !== null && data !== null;
  const pool = useWordPool(ready && prefs ? prefs.tier : null);

  // A drill, and the keys shown above it, stay with what was known when it was made. More may arrive from
  // another device while it is being typed: that counts from the next drill on. With no drill there is nothing to keep.
  const learner: Learner =
    held?.seed === seed.seed ? held : { seed: seed.seed, knownKeys: course.knownKeys, experienced: profile === "experienced" };
  const { knownKeys, experienced } = learner;
  const allKeys = experienced || prefs?.allKeys === true;
  const keys = useMemo(() => keysInPlay(knownKeys, allKeys), [knownKeys, allKeys]);
  const mastered = useMemo(() => new Set(data?.mastered ?? []), [data]);
  const keyStats = data?.stats.keyStats;
  const pairStats = data?.stats.pairStats;

  const focus = keyStats ? chooseFocus(keys, keyStats, targetWpm, { chosen, skipped: new Set(skipped), mastered }) : null;

  const drill = useMemo(() => {
    if (!pool || !keyStats || !pairStats || keys.length === 0) return null;
    return buildDrill({ pool, keys, keyStats, pairStats, focus, targetWpm, now: seed.now, seed: seed.seed, previous: seed.previous });
  }, [pool, keys, keyStats, pairStats, focus, targetWpm, seed]);

  const session = useMemo(
    () => (drill && drill.tokens.length > 0 ? new TypingSession(drill.tokens, { onError, backspace }) : null),
    [drill, onError, backspace],
  );
  if (session && held !== learner) setHeld(learner);

  const savePrefs = (next: Prefs) => {
    setPrefs(next);
    setValue(PREFS_KEY, next, Date.now()).catch(() => {
      // Not saved: the choice still works for this visit.
    });
  };

  const saveMastered = (list: string[]) => {
    setValue(masteredKey(layoutId), list, Date.now()).catch(() => {});
  };

  /** A new drill. `after` is the drill just finished, so the new one does not open with its last word. */
  const newDrill = (after: Done | null = null) => {
    setDone(null);
    setSeed(freshSeed(after?.run.record.words.at(-1)?.target ?? null));
  };

  useRestartEvent(() => newDrill());

  const changeTarget = (value: number) => {
    const target = Math.min(MAX_TARGET, Math.max(MIN_TARGET, value));
    if (target === targetWpm) return;
    setSetting("targetWpm", target);
    if (!data) return;
    // A higher target can take a mark away; a lower one can hand marks out.
    const list = nextMastered(ALL_LETTERS, data.stats.keyStats, target, new Set(data.mastered), true);
    setLoaded({ ...data, mastered: list });
    saveMastered(list);
  };

  const skip = () => {
    if (!focus) return;
    setSkipped((list) => (list.includes(focus) ? list : [...list, focus]));
    if (chosen === focus) setChosen(null);
  };

  const finish = (run: FinishedRun) => {
    if (!data) return;
    const before = data.stats.keyStats;
    const was = new Set(data.mastered);
    const inPlay = keys;
    setDone({ run, summary: null });

    const summarize = (after: Stats | null) => {
      const summary = summarizeDrill({
        keys: inPlay,
        before,
        after: after?.keyStats ?? before,
        accuracy: run.stats.accuracy,
        wpm: run.stats.wpm,
        targetWpm,
        wasMastered: was,
      });
      // Marks of keys that are not in play right now are left as they were.
      const list = [...data.mastered.filter((k) => !inPlay.includes(k)), ...summary.mastered];
      setLoaded({ layout: data.layout, stats: after ?? data.stats, mastered: list });
      setDone((d) => (d && d.run === run ? { ...d, summary } : d));
      saveMastered(list);
    };

    // The one place this drill is recorded; it also updates the key and pair statistics.
    completeRun({
      kind: "practice",
      mode: "trainer",
      run,
      info: { focus: focus ?? "", target: targetWpm, tier: prefs?.tier ?? "1k" },
      // While too few real words fit the keys in play, a drill is filled up with made-up ones: not words to learn.
      missedWords: pool !== null && madeOfListedWords(run.stats, [pool]),
    })
      .catch(() => toast("This drill could not be saved on this device.", "error"))
      .then(() => Promise.all([getKeyStats(data.layout), getPairStats(data.layout)]))
      .then(([keyStats, pairStats]) => summarize({ keyStats, pairStats }))
      .catch(() => summarize(null));
  };

  // ------------------------------------------------------------------ what to show

  const everyKeyMastered = ready && allMastered(keys, mastered);
  // Everything that decides the text: a change here is a new drill.
  const drillKey = [seed.seed, focus ?? "", targetWpm, prefs?.tier ?? "", keys.join(""), onError, backspace].join("|");

  let stage: ReactNode;
  if (!ready) {
    stage = <Waiting />;
  } else if (keys.length === 0) {
    stage = (
      <EmptyState title="No letters to train yet">
        <p className="mb-4">
          The trainer uses the letters the course has taught you. Learn your first keys, or switch on All keys above.
        </p>
        <ButtonLink href="/learn/" variant="primary">
          Go to the course
        </ButtonLink>
      </EmptyState>
    );
  } else if (done) {
    stage = <Summary done={done} onNext={() => newDrill(done)} />;
  } else if (!session) {
    stage = <Waiting>Getting the words ready…</Waiting>;
  } else {
    stage = (
      <div className="flex flex-col gap-3">
        <LiveLine
          key={`live:${drillKey}`}
          ref={liveRef}
          mode="count"
          seconds={0}
          total={session.words.length}
          showWpm={liveWpm}
          showAccuracy={liveAccuracy}
        />
        <TypingArea
          key={`text:${drillKey}`}
          session={session}
          lines={3}
          autoFocus={!hold}
          onFinish={finish}
          onLive={(live) => liveRef.current?.update(live)}
          label="Trainer drill. Type the words shown. Press Tab, then Enter, for a new drill."
        />
        {/* Straight after the text in the tab order: Tab, then Enter, starts a new drill. */}
        <div className="dim-while-typing flex justify-center">
          <Button variant="ghost" onClick={() => newDrill()} aria-label="New drill" title="New drill (Tab, then Enter)">
            <RotateCcw aria-hidden size={18} />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col pb-12">
      <div className="fade-while-typing">
        <PageHeader
          title="Smart trainer"
          lead="Short drills of real words that lean on your weakest keys. Accuracy comes first, then speed."
        />
      </div>

      {ready && prefs && keyStats && (
        <div
          // A click hands the focus back to the text; someone tabbing through the controls keeps their place.
          onFocus={(e) => setHold(e.target.matches(":focus-visible"))}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setHold(false);
          }}
        >
          <div className="fade-while-typing mb-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-sub" id="trainer-target">
                Target speed
              </span>
              <div role="group" aria-labelledby="trainer-target" className="flex items-center gap-1 rounded-theme bg-surface p-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Lower the target speed by ${TARGET_STEP}`}
                  disabled={targetWpm <= MIN_TARGET}
                  onClick={() => changeTarget(targetWpm - TARGET_STEP)}
                >
                  <Minus aria-hidden size={14} />
                </Button>
                <span className="min-w-16 text-center font-mono text-sm tabular-nums text-text" aria-live="polite">
                  {targetWpm} wpm
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Raise the target speed by ${TARGET_STEP}`}
                  disabled={targetWpm >= MAX_TARGET}
                  onClick={() => changeTarget(targetWpm + TARGET_STEP)}
                >
                  <Plus aria-hidden size={14} />
                </Button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-sub" aria-hidden>
                Word list
              </span>
              <Segmented
                label="Word list"
                value={prefs.tier}
                options={WORD_TIERS.map((t) => ({ value: t, label: t }))}
                onChange={(tier) => savePrefs({ ...prefs, tier })}
              />
            </div>
            {!experienced && (
              <div className="w-60">
                <Switch checked={prefs.allKeys} onChange={(on) => savePrefs({ ...prefs, allKeys: on })} label="All keys" />
              </div>
            )}
          </div>

          {keys.length > 0 && (
            <div className="dim-while-typing mb-6 flex flex-col items-center gap-4">
              <ul className="flex max-w-3xl flex-wrap justify-center gap-1.5" aria-label="Keys in play. Choose one to make it the focus key.">
                {keys.map((key) => {
                  const tone = toneOf(keyStats[key], targetWpm);
                  const isMastered = mastered.has(key);
                  const isFocus = key === focus;
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        aria-pressed={chosen === key}
                        aria-label={`${key.toUpperCase()}: ${TONE_WORD[tone]}${isMastered ? ", mastered" : ""}${isFocus ? ", focus key" : ""}`}
                        title={explain(key, keyStats[key], targetWpm, isMastered)}
                        onClick={() => setChosen(chosen === key ? null : key)}
                        className={`relative grid h-10 w-10 place-items-center rounded-theme border-2 font-mono text-base ${tileClass(tone)} ${
                          isFocus ? "ring-2 ring-main ring-offset-2 ring-offset-bg" : ""
                        }`}
                      >
                        {key.toUpperCase()}
                        {isMastered && <Check aria-hidden size={11} strokeWidth={3} className="absolute right-0.5 top-0.5" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-sub" aria-label="What the colours mean">
                {(["none", "weak", "ok", "good"] as const).map((tone) => (
                  <li key={tone} className="flex items-center gap-1.5">
                    <span aria-hidden className={`h-3 w-3 rounded-sm border ${tileClass(tone)}`} />
                    {TONE_WORD[tone]}
                  </li>
                ))}
                <li className="flex items-center gap-1.5">
                  <Check aria-hidden size={12} strokeWidth={3} />
                  mastered
                </li>
              </ul>

              <div className="flex flex-col items-center gap-2 text-center">
                {everyKeyMastered ? (
                  <>
                    <p className="text-text">Every key in play is mastered.</p>
                    <p className="max-w-md text-sm text-sub">
                      Raise the target speed{allKeys ? "" : ", or switch on All keys,"} to keep getting faster.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button size="sm" onClick={() => changeTarget(targetWpm + TARGET_STEP)} disabled={targetWpm >= MAX_TARGET}>
                        Raise the target to {Math.min(MAX_TARGET, targetWpm + TARGET_STEP)} wpm
                      </Button>
                      {!allKeys && (
                        <Button size="sm" onClick={() => savePrefs({ ...prefs, allKeys: true })}>
                          Add all keys
                        </Button>
                      )}
                    </div>
                  </>
                ) : focus ? (
                  <>
                    <p className="text-text">
                      Focus key: <Kbd>{focus.toUpperCase()}</Kbd>
                    </p>
                    <p className="text-sm text-sub">{explain(focus, keyStats[focus], targetWpm, mastered.has(focus))}</p>
                  </>
                ) : (
                  <p className="text-sm text-sub">No focus key right now. Every key gets its share.</p>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  {focus && !everyKeyMastered && (
                    <Button size="sm" variant="ghost" onClick={skip}>
                      <SkipForward aria-hidden size={14} />
                      Skip this key
                    </Button>
                  )}
                  {chosen !== null && (
                    <Button size="sm" variant="ghost" onClick={() => setChosen(null)}>
                      Let the trainer choose
                    </Button>
                  )}
                  {skipped.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setSkipped([])}>
                      Bring back skipped keys
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className={`flex flex-1 flex-col ${done ? "pt-2" : "justify-center pb-16"}`}>{stage}</div>
    </div>
  );
}
