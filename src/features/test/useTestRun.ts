"use client";

import { useMemo } from "react";
import { createRng } from "@/engine/rng";
import type { TypingSession } from "@/engine/session";
import { completeRun, isWrittenWord, type Completed } from "@/features/progress/complete";
import { useRun, type FinishedRun } from "@/features/typing";
import { useSettings, type TestConfig } from "@/store/settings";
import { buildSession, pickQuote, runLength, type CustomText, type Quote, type RunSpec } from "./build";
import { modeId, runInfo, usesWordList, type Difficulty, type RunExtra } from "./config";
import { useQuotes, useWordPool } from "./useTestData";

/** The custom text in use. `id` changes with the text, so a new text starts a new run. */
export type ActiveCustom = CustomText & { id: number };

/** A test and everything that decides its text. */
export interface TestSpec {
  config: TestConfig;
  difficulty: Difficulty;
  /** The same seed gives the same random words, and the same pick of a quote. */
  seed: string;
  /** The quote to type. Left out, the seed picks one of the chosen length. */
  quoteId?: string | null;
  /** The text of custom mode. */
  custom?: ActiveCustom | null;
}

export interface TestRun {
  /** Has no words while its text is still being fetched, or when there is none. */
  session: TypingSession;
  /** Changes with every new run, the same text again included. */
  runKey: string;
  /** Starts the same text again. */
  restart(): void;
  /** How many words the run has; `null` for one with no fixed length. */
  total: number | null;
  /** The quote being typed, in quote mode. */
  quote: Quote | null;
  /** Every quote there is; `null` until they arrive, and in the other modes. */
  quotes: readonly Quote[] | null;
}

/**
 * The run of a test: fetches the word list or the quotes it needs and builds
 * its session, a new one whenever the test, its text or the typist's own rules
 * for mistakes change. Nothing is fetched before `ready` (`useSettingsReady`).
 */
export function useTestRun({ config, difficulty, seed, quoteId = null, custom = null }: TestSpec, ready: boolean): TestRun {
  const onError = useSettings((s) => s.onError);
  const backspace = useSettings((s) => s.backspace);

  const { mode } = config;
  const pool = useWordPool(ready && usesWordList(mode) ? config.tier : null);
  const quotes = useQuotes(ready && mode === "quote");
  const quote = useMemo(() => {
    if (mode !== "quote" || !quotes) return null;
    if (quoteId !== null) return quotes.find((q) => q.id === quoteId) ?? null;
    return pickQuote(quotes, config.quoteLength, createRng(`quote:${seed}`));
  }, [mode, quotes, quoteId, config.quoteLength, seed]);

  const spec: RunSpec = { config, seed, rules: { onError, backspace, difficulty }, pool, quote, custom };
  // Everything that decides the text. A change here is a new test; "Repeat" keeps it and bumps `attempt`.
  const key = [
    ready,
    modeId(config),
    config.tier,
    config.punctuation,
    config.numbers,
    onError,
    backspace,
    difficulty,
    seed,
    pool?.length ?? 0,
    quote?.id ?? "",
    custom?.id ?? 0,
  ].join("|");
  const { session, attempt, restart } = useRun(() => buildSession(spec), key);
  const total = useMemo(
    () => runLength({ config, seed: "", rules: { onError, backspace, difficulty }, pool: null, quote, custom }),
    [config, onError, backspace, difficulty, quote, custom],
  );

  return { session, runKey: `${key}#${attempt}`, restart, total, quote, quotes };
}

/**
 * The one place a finished test is recorded. Zen has no target text, so it
 * teaches the key statistics nothing. Only words go to "My missed words": a
 * number typed wrong is not a word to practise.
 */
export function recordTest(
  run: Pick<FinishedRun, "record" | "stats" | "failed">,
  config: TestConfig,
  difficulty: Difficulty,
  extra: RunExtra,
): Promise<Completed> {
  return completeRun({
    kind: "test",
    mode: modeId(config),
    run,
    info: runInfo(config, difficulty, extra),
    learn: config.mode !== "zen",
    missedWords: isWrittenWord,
  });
}
