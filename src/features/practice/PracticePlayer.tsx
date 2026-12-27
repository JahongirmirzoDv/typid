"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { bookPath, findBook } from "@/content/books";
import { getLayout } from "@/content/layouts";
import { tokenize } from "@/engine/generate";
import { createRng } from "@/engine/rng";
import { TypingSession } from "@/engine/session";
import type { Token } from "@/engine/types";
import { useCourse } from "@/features/learn/useCourse";
import { completeRun, madeOfListedWords, type Completed } from "@/features/progress/complete";
import { canSpeak } from "@/features/recall/speech";
import { useSyncStatus } from "@/features/sync/status";
import type { CustomText, Quote } from "@/features/test/build";
import { CustomTextDialog } from "@/features/test/CustomTextDialog";
import { practiceText } from "@/features/test/practice";
import { Result, type ResultMeta } from "@/features/test/Result";
import { useSettingsReady } from "@/features/test/useTestData";
import { useHydrated } from "@/lib/useHydrated";
import { forgiveMissedWord, getBookmark, getValue, localDay, setBookmark, setValue, updateValue } from "@/store/db";
import { useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { Button, ButtonLink, EmptyState, toast } from "@/ui";
import { leftOutBefore, leftOutNote, pageAfter, pageBefore, pageToType, parseBook } from "./books";
import { SLOW_MISSED_RESULT, defaultOptions, resultModeId, sanitizeOptions } from "./catalog";
import { DAILY_KEY, dailyStreak, recordDaily, sanitizeDaily, type DailyLog, type DailyResult } from "./daily";
import { splitParts } from "./merge";
import { getMode } from "./modes";
import { resultNotes, wordsToForgive } from "./notes";
import { OptionsBar } from "./OptionsBar";
import { Runner, type Plan, type Run, type RunExtras } from "./Runner";
import type { Pace, PracticeMode } from "./types";
import { useRestartEvent } from "./useEnter";
import { usePracticeData, type PracticeData } from "./usePracticeData";

/** Where the last text of the learner's own is kept, so the mode survives a reload. */
const OWN_KEY = "practice.ownText";

/** A finished run and what is known about it so far. */
interface Shown {
  run: Run;
  /** The mode the run counts for in the extra lines; empty for a run of slow and missed words. */
  modeId: string;
  meta: ResultMeta;
  completed: Completed | null;
  extras: RunExtras;
  pace?: Pace;
  forgiven?: number;
  daily?: { counted: boolean; streak: number; today: DailyResult | null };
  book?: { page: number; pages: number; last: boolean; leftOut: number[] };
}

/** The book that is open: its pages and the page being typed (`null` once every page is done). */
interface OpenBook {
  id: string;
  pages: string[];
  page: number | null;
}

interface Seed {
  /** Decides the random text. */
  seed: string;
  /** When the text was asked for, epoch ms. */
  now: number;
  /** Counts "Repeat": the same text again is a new run. */
  attempt: number;
}

function freshSeed(): Seed {
  // Prerendering has no visitor to vary the text for, and its run is never shown.
  if (typeof window === "undefined") return { seed: "prerender", now: 0, attempt: 0 };
  return { seed: Math.random().toString(36).slice(2, 10), now: Date.now(), attempt: 0 };
}

/**
 * What each mode gives you to type, as "My missed words" sees it. That list is
 * for real words, so only they may reach it:
 * - "words": real words, from the word lists or from written text;
 * - "fitting": real words while enough of them fit the keys, made-up ones or
 *   words with a mark stuck on ("jfj", "recall;") when they do not;
 * - "other": letter groups, numbers, symbols or code, with or without words between them.
 */
export const TEXT_KIND: Readonly<Record<string, "words" | "fitting" | "other">> = {
  sprint: "words",
  "top-words": "words",
  bursts: "words",
  race: "words",
  "zero-mistake": "words",
  "must-correct": "words",
  "slow-steady": "words",
  blind: "words",
  "missed-words": "words",
  "slow-pairs": "other",
  "pick-key": "fitting",
  finger: "other",
  row: "other",
  "known-keys": "fitting",
  bigrams: "other",
  trigrams: "other",
  doubles: "words",
  "one-hand": "words",
  capitals: "words",
  punctuation: "words",
  numbers: "other",
  symbols: "other",
  numpad: "other",
  quotes: "words",
  books: "words",
  "own-text": "words",
  code: "other",
  dictation: "words",
  "read-ahead": "words",
  memory: "words",
  daily: "words",
};

/**
 * True when the words typed wrong in a run of this mode belong in "My missed
 * words". A run of slow and missed words asks for the mode it was started
 * from: its words came out of that mode's text.
 */
export function countsMissedWords(modeId: string, stats: Pick<Run["stats"], "words">, pools: PracticeData["pools"]): boolean {
  const kind = TEXT_KIND[modeId];
  if (kind === "words") return true;
  return kind === "fitting" && madeOfListedWords(stats, Object.values(pools));
}

let counter = 0;
const nextId = () => ++counter;

/** Holds the place of the text while it is not there yet, so nothing jumps when it arrives. */
function Waiting({ children }: { children?: ReactNode }) {
  return (
    <div role="status" className="grid place-items-center text-sm text-sub" style={{ height: "calc(var(--typing-size) * 1.6 * 3 + 5rem)" }}>
      {children}
    </div>
  );
}

/** The test in a few words, for the result screen: "word sprints · 25". */
function typeLabel(mode: PracticeMode, options: Readonly<Record<string, string>>): string {
  const parts = [mode.title.toLowerCase()];
  for (const def of mode.options) {
    const value = options[def.id] ?? def.default;
    if (def.kind === "keys") {
      if (value) parts.push([...value].join(" "));
    } else if (def.id !== "book") {
      const label = def.choices.find((c) => c.value === value)?.label;
      if (label) parts.push(label.toLowerCase());
    }
  }
  return parts.join(" · ");
}

/**
 * Runs one practice mode: its options above the text, the text itself, and
 * the shared result screen when the run is over. Every finished run is saved
 * once, as kind "practice" and mode "practice-<id>"; a run of slow and missed
 * words started from a result screen is saved under an id of its own.
 */
export function PracticePlayer({ id }: { id: string }) {
  const mode = getMode(id);
  if (!mode) throw new Error(`Unknown practice mode "${id}".`);
  return <Player mode={mode} />;
}

function Player({ mode }: { mode: PracticeMode }) {
  const hydrated = useHydrated();
  const settingsReady = useSettingsReady();
  const course = useCourse();
  const layoutId = useSettings((s) => s.layout);
  const onError = useSettings((s) => s.onError);
  const backspace = useSettings((s) => s.backspace);
  const targetWpm = useSettings((s) => s.targetWpm);
  const liveWpm = useSettings((s) => s.liveWpm);
  const liveAccuracy = useSettings((s) => s.liveAccuracy);
  const layout = getLayout(layoutId) ?? getLayout("qwerty");

  const [options, setOptions] = useState<Record<string, string>>(() => defaultOptions(mode));
  /** True once the options used last time have been read. */
  const [optionsRead, setOptionsRead] = useState(false);
  const [seed, setSeed] = useState(freshSeed);
  /** The known keys the text of this seed was built from. */
  const [held, setHeld] = useState<{ seed: string; knownKeys: readonly string[] } | null>(null);
  const [result, setResult] = useState<Shown | null>(null);
  /** A one-off run of slow and missed words, started from a result screen. */
  const [extra, setExtra] = useState<{ id: number; tokens: Token[] } | null>(null);
  /** True from the end of a run until its numbers are saved, where the next text depends on them. */
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);
  /** True while the focus is in a control that takes several presses, so the text does not grab it. */
  const [hold, setHold] = useState(false);

  const [book, setBook] = useState<OpenBook | null>(null);
  const [bookFailed, setBookFailed] = useState<string | null>(null);
  const [own, setOwn] = useState<(CustomText & { id: number }) | null>(null);
  const [ownRead, setOwnRead] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  /** Bumped to hand the keyboard focus back to the text. */
  const [focusTick, setFocusTick] = useState(0);
  const [dailyLog, setDailyLog] = useState<DailyLog | null>(null);

  const optionsKey = `practice.options.${mode.id}`;
  const base = hydrated && settingsReady && course.ready;

  // The options chosen last time.
  useEffect(() => {
    if (!base || optionsRead) return;
    let live = true;
    getValue<unknown>(optionsKey)
      .then((stored) => {
        if (!live) return;
        if (stored) setOptions(sanitizeOptions(mode, stored));
        setOptionsRead(true);
      })
      .catch(() => live && setOptionsRead(true));
    return () => {
      live = false;
    };
  }, [base, optionsRead, optionsKey, mode]);

  const enabled = base && optionsRead;
  const needs = mode.needs(options);
  const reloads = Boolean(needs.stats || needs.missed || needs.best || needs.average);
  const { ready, data } = usePracticeData({ modeId: mode.id, needs, options, layout: layout.id, enabled, version });

  // Books: fetch the chosen book and open it at the bookmark.
  const bookId = options.book ?? "";
  const isBooks = needs.text === "book";
  useEffect(() => {
    if (!enabled || !isBooks || !bookId) return;
    let live = true;
    Promise.all([
      fetch(bookPath(bookId)).then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error("not found")))),
      getBookmark(bookId).catch(() => 0),
    ])
      .then(([json, mark]) => {
        const parsed = parseBook(json);
        if (!parsed) throw new Error("not a book");
        if (live) setBook({ id: bookId, pages: parsed.pages, page: pageToType(bookId, mark, parsed.pages.length) });
      })
      .catch(() => {
        if (!live) return;
        setBookFailed(bookId);
        toast("That book could not be loaded. Check your connection and try again.", "error");
      });
    return () => {
      live = false;
    };
  }, [enabled, isBooks, bookId]);

  // My own text: bring back the text used last time.
  const isOwn = needs.text === "own";
  useEffect(() => {
    if (!enabled || !isOwn || ownRead) return;
    let live = true;
    getValue<{ text?: unknown; keepNewlines?: unknown }>(OWN_KEY)
      .then((saved) => {
        if (!live) return;
        if (saved && typeof saved.text === "string" && saved.text.length > 0) {
          setOwn({ id: nextId(), text: saved.text, keepNewlines: saved.keepNewlines === true });
        }
        setOwnRead(true);
      })
      .catch(() => live && setOwnRead(true));
    return () => {
      live = false;
    };
  }, [enabled, isOwn, ownRead]);

  // Daily challenge: which days have been played. Read for each text, and again when syncing brought something in.
  // The note stands above the text, so once the text is begun it is not changed any more: that could move the lines.
  const isDaily = mode.id === "daily";
  const arrived = useSyncStatus((s) => s.arrived);
  const begun = useRef(false);
  useEffect(() => {
    begun.current = false;
    return useUi.subscribe((ui) => {
      if (ui.handsOn) begun.current = true;
    });
  }, [seed]);
  useEffect(() => {
    if (!enabled || !isDaily) return;
    let live = true;
    getValue<unknown>(DAILY_KEY)
      .then((stored) => {
        if (!live) return;
        const keep = begun.current;
        setDailyLog((shown) => (shown && keep ? shown : sanitizeDaily(stored)));
      })
      .catch(() => live && setDailyLog((shown) => shown ?? {}));
    return () => {
      live = false;
    };
  }, [enabled, isDaily, seed, arrived]);

  const openBook = isBooks && book && book.id === bookId ? book : null;
  const textReady = isBooks ? openBook !== null || bookFailed === bookId : isOwn ? ownRead : true;
  const text = openBook ? (openBook.page !== null ? (openBook.pages[openBook.page] ?? null) : null) : isOwn ? (own?.text ?? null) : null;
  const textKey = openBook ? `${openBook.id}:${openBook.page}` : isOwn ? String(own?.id ?? 0) : "";
  const keepNewlines = own?.keepNewlines === true;
  const usable = enabled && ready && textReady && !saving;

  // A text keeps to the keys that were known when it was built. More may arrive from another device while it
  // is being typed: they count from the next text on. With no text on screen there is nothing to keep.
  const knownKeys = held?.seed === seed.seed ? held.knownKeys : course.knownKeys;

  const plan = useMemo<Plan | null>(() => {
    if (!usable) return null;
    if (extra) {
      return {
        built: { session: { onError, backspace, fail: "none", end: { kind: "text" } }, tokens: extra.tokens },
        parts: [extra.tokens],
        stream: null,
        play: {},
      };
    }
    const built = mode.build({
      seed: seed.seed,
      options,
      layout,
      knownKeys,
      pools: data.pools,
      rules: { onError, backspace },
      targetWpm,
      now: seed.now,
      day: localDay(seed.now),
      keyStats: data.keyStats,
      pairStats: data.pairStats,
      missed: data.missed,
      quotes: data.quotes,
      averageWpm: data.averageWpm,
      bestWpm: data.bestWpm,
      text,
      keepNewlines,
    });
    if (built.empty || (!built.tokens && !built.source)) return { built, parts: null, stream: null, play: mode.play };
    return {
      built,
      parts: built.tokens ? splitParts(built.tokens, built.parts) : null,
      stream: built.source ? new TypingSession(built.source, built.session) : null,
      play: mode.play,
    };
    // "Repeat" replaces `seed` with a copy, so the same text is built again, with a fresh stream.
  }, [usable, extra, mode, seed, options, layout, knownKeys, data, onError, backspace, targetWpm, text, keepNewlines]);

  if (plan && (plan.parts || plan.stream) && held?.seed !== seed.seed) setHeld({ seed: seed.seed, knownKeys });

  // Everything that decides the text. A change here is a new run.
  const planKey = [mode.id, seed.seed, seed.attempt, JSON.stringify(options), layout.id, textKey, extra?.id ?? 0, onError, backspace].join("|");

  /** A new text. After a finished page of a book, that is the next page. */
  const next = () => {
    if (result?.book && openBook) {
      setBook({ ...openBook, page: pageAfter(openBook.id, result.book.page, openBook.pages.length) });
    }
    setResult(null);
    setExtra(null);
    setSeed(freshSeed());
  };

  /** The same text again. */
  const repeat = () => {
    setResult(null);
    setSeed((s) => ({ ...s, attempt: s.attempt + 1 }));
  };

  useRestartEvent(next);

  const changeOption = (optionId: string, value: string) => {
    const changed = sanitizeOptions(mode, { ...options, [optionId]: value });
    setOptions(changed);
    setResult(null);
    setExtra(null);
    setSeed(freshSeed());
    setValue(optionsKey, changed, Date.now()).catch(() => {
      // Not saved: the choice still works for this visit.
    });
  };

  const goToPage = (page: number | null) => {
    if (!openBook || page === null) return;
    setBook({ ...openBook, page });
    setResult(null);
    setSeed(freshSeed());
    setBookmark(openBook.id, page, Date.now()).catch(() => {});
  };

  const applyOwn = (custom: CustomText) => {
    setOwn({ ...custom, id: nextId() });
    setOwnRead(true);
    setOwnOpen(false);
    setFocusTick((n) => n + 1);
    setResult(null);
    setExtra(null);
    setValue(OWN_KEY, { text: custom.text, keepNewlines: custom.keepNewlines }, Date.now()).catch(() => {});
  };

  const practise = (missed: string[], slow: string[]) => {
    const words = practiceText(missed, slow, createRng(freshSeed().seed));
    if (!words) return;
    setExtra({ id: nextId(), tokens: tokenize(words) });
    setResult(null);
  };

  const finish = (run: Run, extras: RunExtras) => {
    if (!plan) return;
    const at = Date.now();
    const { built } = plan;
    const normal = extra === null;
    const patch = (more: Partial<Shown>) => setResult((shown) => (shown && shown.run === run ? { ...shown, ...more } : shown));

    const bookMeta = findBook(bookId);
    const source: Quote | null =
      normal && openBook && bookMeta
        ? { id: bookMeta.id, text: "", source: bookMeta.title, author: bookMeta.author, length: "long" }
        : ((normal && built.quote) || null);
    const shown: Shown = {
      run,
      modeId: normal ? mode.id : "",
      meta: { typeLabel: normal ? typeLabel(mode, options) : "slow and missed words", quote: source, zen: false },
      completed: null,
      extras,
      pace: built.pace,
    };

    const jobs: Promise<unknown>[] = [];
    if (normal && mode.id === "books" && openBook && openBook.page !== null && !run.failed) {
      // The bookmark moves on as soon as the page is done, whatever is pressed next.
      const after = pageAfter(openBook.id, openBook.page, openBook.pages.length);
      shown.book = {
        page: openBook.page,
        pages: openBook.pages.length,
        last: after === null,
        leftOut: leftOutBefore(openBook.id, after ?? openBook.pages.length),
      };
      jobs.push(
        setBookmark(openBook.id, after ?? openBook.pages.length, at).catch(() =>
          toast("Your bookmark could not be saved on this device.", "error"),
        ),
      );
    }
    if (normal && mode.id === "missed-words") {
      const right = wordsToForgive(run.stats);
      shown.forgiven = right.length;
      jobs.push(Promise.all(right.map((word) => forgiveMissedWord(word))).catch(() => {}));
    }
    if (normal && mode.id === "daily" && !run.failed) {
      const day = typeof built.info?.day === "string" ? built.info.day : localDay(at);
      const mine: DailyResult = { wpm: run.stats.wpm, accuracy: run.stats.accuracy, at };
      let counted = false;
      jobs.push(
        // Only the first finished try of a day is kept, also when that one was typed in another tab or on another device.
        updateValue<unknown>(
          DAILY_KEY,
          (stored) => {
            const tried = recordDaily(sanitizeDaily(stored), day, mine);
            counted = tried.counted;
            return counted ? tried.log : undefined;
          },
          at,
        )
          .then((stored) => {
            const log = sanitizeDaily(stored);
            setDailyLog(log);
            patch({ daily: { counted, streak: dailyStreak(log, day), today: log[day] ?? null } });
          })
          .catch(() => {}),
      );
    }

    setResult(shown);
    if (reloads) setSaving(true);
    // The one place this run is recorded.
    jobs.push(
      completeRun({
        kind: "practice",
        mode: normal ? resultModeId(mode.id) : SLOW_MISSED_RESULT,
        run,
        info: normal ? built.info : { source: "slow and missed words" },
        // Letter groups, numbers and code are not words to learn.
        missedWords: countsMissedWords(mode.id, run.stats, data.pools),
        at,
      })
        .then((completed) => patch({ completed }))
        .catch(() => toast("This result could not be saved on this device.", "error")),
    );
    void Promise.all(jobs).finally(() => {
      if (!reloads) return;
      setVersion((v) => v + 1);
      setSaving(false);
    });
  };

  // ------------------------------------------------------------------ what to show

  const speech = hydrated ? canSpeak() : true;
  let stage: ReactNode;
  if (result) {
    const lines = resultNotes({
      modeId: result.modeId,
      ...result.run,
      partWpms: result.extras.partWpms,
      pace: result.pace,
      wrongShift: result.extras.wrongShift,
      wrongCapitals: result.extras.wrongCapitals,
      offPad: result.extras.offPad,
      forgiven: result.forgiven,
      daily: result.daily,
      book: result.book,
    });
    stage = (
      <div className="flex flex-col gap-8">
        {lines.length > 0 && (
          <div role="status" className="flex flex-col gap-1 rounded-theme bg-surface px-4 py-3 text-text">
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        <Result run={result.run} meta={result.meta} completed={result.completed} onNext={next} onRepeat={repeat} onPractise={practise} />
      </div>
    );
  } else if (mode.play.speak && !speech) {
    stage = (
      <EmptyState title="Dictation needs a browser that can read aloud">
        <p className="mb-4">This one cannot, so there is nothing to hear. Memory trains the same skill with your eyes.</p>
        <ButtonLink href="/practice/memory/" variant="primary">
          Try Memory
        </ButtonLink>
      </EmptyState>
    );
  } else if (!plan) {
    stage = <Waiting>{enabled ? "Getting your text ready…" : ""}</Waiting>;
  } else if (!plan.parts && !plan.stream && mode.options.some((o) => o.kind === "keys")) {
    // The key picker above already says what to do.
    stage = null;
  } else if (!plan.parts && !plan.stream) {
    const finishedBook = openBook !== null && openBook.page === null;
    const leftOutAtEnd = openBook ? leftOutNote(leftOutBefore(openBook.id, openBook.pages.length)) : "";
    stage = finishedBook ? (
      <EmptyState title="You have reached the end of this book">
        {leftOutAtEnd && <p className="mb-2">{leftOutAtEnd}</p>}
        <p className="mb-4">Pick another book above, or start this one again.</p>
        <Button variant="primary" onClick={() => goToPage(pageToType(openBook.id, 0, openBook.pages.length))}>
          Start again from page 1
        </Button>
      </EmptyState>
    ) : (
      <EmptyState title="Nothing to type yet">
        <p className="mb-4">{isBooks && bookFailed === bookId ? "This book could not be loaded." : plan.built.empty}</p>
        {mode.id === "known-keys" && (
          <ButtonLink href="/learn/" variant="primary">
            Go to the course
          </ButtonLink>
        )}
        {(mode.id === "missed-words" || mode.id === "slow-pairs") && (
          <ButtonLink href="/" variant="primary">
            Take a test
          </ButtonLink>
        )}
        {isOwn && (
          <Button variant="primary" onClick={() => setOwnOpen(true)}>
            Choose a text
          </Button>
        )}
      </EmptyState>
    );
  } else {
    stage = (
      <Runner
        key={planKey}
        plan={plan}
        modeId={extra ? "" : mode.id}
        title={extra ? "Slow and missed words" : mode.title}
        layout={layout}
        autoFocus={!hold && !ownOpen}
        focusTick={focusTick}
        showWpm={liveWpm}
        showAccuracy={liveAccuracy}
        lookSeconds={Number(options.seconds) || 5}
        onDone={finish}
        onNew={next}
      />
    );
  }

  const page = openBook?.page ?? null;
  const before = openBook && page !== null ? pageBefore(openBook.id, page) : null;
  const after = openBook && page !== null ? pageAfter(openBook.id, page, openBook.pages.length) : null;

  let note = !result && plan && !extra ? (plan.built.note ?? "") : "";
  if (extra && !result) note = "Your slow and missed words, three times each.";
  if (openBook && page !== null && !extra && !result) {
    // Where the story jumps, say so: the pages left out before this one, and after it at the end of the book.
    const gaps = [leftOutBefore(openBook.id, page), after === null ? leftOutBefore(openBook.id, openBook.pages.length) : []];
    note = gaps.map(leftOutNote).filter(Boolean).join(" ");
  }
  if (isDaily && dailyLog && !result) {
    const today = dailyLog[localDay(seed.now)];
    const streak = dailyStreak(dailyLog, localDay(seed.now));
    const days = `${streak} ${streak === 1 ? "day" : "days"} in a row`;
    note = today
      ? `Today's counted result: ${Math.round(today.wpm)} wpm at ${Math.floor(today.accuracy)}%. You have played ${days}. Type it again for practice.`
      : `${note}${streak > 0 ? ` You have played ${days}.` : ""}`;
  }

  return (
    <div className="flex flex-1 flex-col pb-12">
      <header className="fade-while-typing mb-6 mt-6">
        <Link href="/practice/" className="inline-flex items-center gap-1 rounded-sm text-sm text-sub hover:text-text">
          <ArrowLeft aria-hidden size={14} />
          Practice
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl">{mode.title}</h1>
        <p className="mt-2 max-w-2xl text-sub">{mode.about}</p>
      </header>

      {enabled && (
        <div className="fade-while-typing flex flex-col items-center gap-3">
          <OptionsBar
            options={mode.options}
            values={options}
            onChange={changeOption}
            onHold={setHold}
            keyStats={data.keyStats}
            targetWpm={targetWpm}
          />
          {openBook && page !== null && (
            <div className="flex items-center gap-2 text-sm text-sub">
              <Button size="sm" variant="ghost" aria-label="Previous page" disabled={before === null} onClick={() => goToPage(before)}>
                <ChevronLeft aria-hidden size={16} />
              </Button>
              <span>
                Page <span className="font-mono tabular-nums text-text">{page + 1}</span> of{" "}
                <span className="font-mono tabular-nums">{openBook.pages.length}</span>
              </span>
              <Button size="sm" variant="ghost" aria-label="Next page" disabled={after === null} onClick={() => goToPage(after)}>
                <ChevronRight aria-hidden size={16} />
              </Button>
            </div>
          )}
          {isOwn && own && (
            <Button size="sm" onClick={() => setOwnOpen(true)}>
              <FileText aria-hidden size={15} />
              Change the text
            </Button>
          )}
        </div>
      )}

      {note && <p className="dim-while-typing mx-auto mt-4 max-w-2xl text-center text-sm text-sub">{note}</p>}

      <div className={`flex flex-1 flex-col ${result ? "pt-8" : "justify-center pb-16 pt-8"}`}>{stage}</div>

      {isOwn && (
        <CustomTextDialog
          open={ownOpen}
          initial={own}
          onUse={applyOwn}
          onClose={() => {
            setOwnOpen(false);
            setFocusTick((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
