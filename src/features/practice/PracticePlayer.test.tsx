// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { knownKeysAfter } from "@/content/curriculum";
import { getLayout } from "@/content/layouts";
import { WORDS_200 } from "@/content/words";
import words1k from "@/content/words/en-1k.json";
import words5k from "@/content/words/en-5k.json";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { Token } from "@/engine/types";
import { completeRun } from "@/features/progress/complete";
import { getValue, localDay, updateValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { MODE_INFOS, SLOW_MISSED_RESULT, defaultOptions } from "./catalog";
import { DAILY_KEY, dayBefore, type DailyLog } from "./daily";
import { MODES, getMode } from "./modes";
import { PracticePlayer, TEXT_KIND, countsMissedWords } from "./PracticePlayer";
import type { Plan, Run, RunExtras } from "./Runner";
import type { PracticeContext } from "./types";
import type { PracticeData } from "./usePracticeData";

const POOLS: PracticeData["pools"] = { "200": WORDS_200, "1k": words1k, "5k": words5k };
const LISTED = new Set<string>([...WORDS_200, ...words1k, ...words5k]);

/** The home row: enough letters for real words (ask, dad, fall, sad). */
const HOME_ROW = knownKeysAfter(["home-fj", "home-dk", "home-sl", "home-a-semicolon"]);
/** F and J alone: no real word fits, so the drill is made-up words (jfj, fjjf). */
const F_AND_J = knownKeysAfter(["home-fj"]);

/** A run of this text, typed with no mistakes, one key every 150 ms. */
function typed(tokens: readonly Token[]): Run {
  const s = new TypingSession(
    tokens.map((t) => ({ ...t })),
    {},
  );
  let t = 0;
  for (const token of tokens) for (const ch of token.text + token.sep) s.input(ch, (t += 150));
  const record = s.record();
  return { record, stats: computeStats(record), failed: false };
}

const wordsOf = (text: string) => typed(text.split(" ").map((w, i, all) => ({ text: w, sep: i === all.length - 1 ? "" : " " }))).stats;

// ------------------------------------------------------------------ the page around the text

let knownKeys: readonly string[] = HOME_ROW;
/** What the stand-in Runner reports beside the run: Shift slips and number-pad slips. */
let extras: RunExtras = { wrongShift: 0, offPad: 0 };
const DATA: PracticeData = { pools: POOLS, keyStats: {}, pairStats: {}, missed: [], quotes: [], averageWpm: null, bestWpm: null };

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/test/useTestData", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/test/useTestData")>()),
  useSettingsReady: () => true,
}));
vi.mock("@/features/learn/useCourse", () => ({ useCourse: () => ({ ready: true, knownKeys }) }));
vi.mock("./usePracticeData", () => ({ usePracticeData: () => ({ ready: true, data: DATA }) }));
// The text is "typed" by one press: the run handed back is the mode's own text, typed right.
vi.mock("./Runner", () => ({
  Runner: ({ plan, onDone }: { plan: Plan; onDone(run: Run, extras: RunExtras): void }) => (
    <button data-do="finish" onClick={() => onDone(typed(plan.parts?.flat() ?? []), extras)}>
      finish
    </button>
  ),
}));
// The result screen is not under test: only its way into a run of slow and missed words.
vi.mock("@/features/test/Result", () => ({
  Result: ({ run, onPractise }: { run: Run; onPractise(missed: string[], slow: string[]): void }) => (
    <button data-do="practise" onClick={() => onPractise(run.stats.words.slice(0, 3).map((w) => w.target), [])}>
      practise
    </button>
  ),
}));
vi.mock("@/features/progress/complete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/progress/complete")>()),
  completeRun: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const saved = vi.mocked(completeRun);
let host: HTMLDivElement;
let root: Root;

/** Lets stored options and the text arrive. */
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

async function open(id: string) {
  act(() => root.render(<PracticePlayer id={id} />));
  await settle();
}

async function press(what: "finish" | "practise") {
  const button = host.querySelector<HTMLButtonElement>(`[data-do="${what}"]`);
  expect(button, `the "${what}" button`).toBeTruthy();
  act(() => button!.click());
  await settle();
}

/** How the last finished run was recorded. */
const lastSave = () => saved.mock.calls.at(-1)![0];

beforeEach(async () => {
  await wipeData();
  knownKeys = HOME_ROW;
  extras = { wrongShift: 0, offPad: 0 };
  saved.mockReset();
  saved.mockRejectedValue(new Error("not saved in this test"));
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// ------------------------------------------------------------------ which modes type real words

/** Every mode the player runs. */
const PLAYED = MODE_INFOS.map((m) => m.id).sort();
const REAL_WORDS = [
  "sprint",
  "top-words",
  "bursts",
  "race",
  "zero-mistake",
  "must-correct",
  "slow-steady",
  "blind",
  "missed-words",
  "doubles",
  "one-hand",
  "capitals",
  "punctuation",
  "quotes",
  "books",
  "own-text",
  "dictation",
  "read-ahead",
  "memory",
  "daily",
];
/** Letter groups, numbers, symbols and code. */
const NOT_WORDS = ["slow-pairs", "finger", "row", "bigrams", "trigrams", "numbers", "symbols", "numpad", "code"];
/** Real words where enough fit the keys, made-up ones or words with a mark stuck on where they do not. */
const DEPENDS = ["known-keys", "pick-key"];

function context(id: string, over: Partial<PracticeContext> = {}): PracticeContext {
  return {
    seed: "seed-1",
    options: defaultOptions(getMode(id)!),
    layout: getLayout("qwerty"),
    knownKeys: HOME_ROW,
    pools: POOLS,
    rules: { onError: "continue", backspace: "free" },
    targetWpm: 30,
    now: 1_700_000_000_000,
    day: "2026-03-14",
    keyStats: {},
    // "th" and "he" are slow enough, and typed often enough, to be drilled.
    pairStats: { th: { n: 30, emaMs: 300, emaErr: 0, lastSeen: 0 }, he: { n: 30, emaMs: 280, emaErr: 0, lastSeen: 0 } },
    missed: [],
    quotes: [],
    averageWpm: null,
    bestWpm: null,
    text: null,
    ...over,
  };
}

const textOf = (id: string, over: Partial<PracticeContext> = {}) => (getMode(id)!.build(context(id, over)).tokens ?? []).map((t) => t.text);

describe("which practice modes feed My missed words", () => {
  it("has an answer for every mode in the catalog, and for nothing else", () => {
    expect(Object.keys(TEXT_KIND).sort()).toEqual(PLAYED);
    expect([...REAL_WORDS, ...NOT_WORDS, ...DEPENDS].sort()).toEqual(PLAYED);
  });

  it("counts the words of modes whose text is real words", () => {
    const anything = wordsOf("jfj 12:30 it's");
    for (const id of REAL_WORDS) expect(countsMissedWords(id, anything, POOLS), id).toBe(true);
  });

  it("counts nothing in drills of letter groups, numbers, symbols and code", () => {
    const real = wordsOf("sad dad ask");
    for (const id of NOT_WORDS) expect(countsMissedWords(id, real, POOLS), id).toBe(false);
  });

  it("looks at the words themselves where a mode makes words up when too few fit", () => {
    for (const id of DEPENDS) {
      expect(countsMissedWords(id, wordsOf("sad dad ask"), POOLS), id).toBe(true);
      expect(countsMissedWords(id, wordsOf("sad jfj ask"), POOLS), id).toBe(false);
      // A word with a mark or a number stuck on is drill material, not a word to learn.
      expect(countsMissedWords(id, wordsOf("sad; ask5"), POOLS), id).toBe(false);
    }
  });

  it("counts nothing for a mode it does not know", () => {
    expect(countsMissedWords("no-such-mode", wordsOf("sad dad"), POOLS)).toBe(false);
  });

  // The table above is a claim about the builders. These check it against what they really make.
  it("agrees with the builders: every drill it leaves out has something that is not a word", () => {
    for (const id of NOT_WORDS) {
      const text = textOf(id);
      expect(text.length, id).toBeGreaterThan(0);
      expect(
        text.some((w) => !LISTED.has(w)),
        `${id}: ${text.slice(0, 8).join(" ")}`,
      ).toBe(true);
    }
  });

  it("agrees with the builders: modes made from the word lists give listed words only", () => {
    for (const id of ["sprint", "bursts", "race", "zero-mistake", "must-correct", "slow-steady", "blind", "doubles", "one-hand"]) {
      const text = textOf(id);
      expect(text.length, id).toBeGreaterThan(0);
      expect(
        text.filter((w) => !LISTED.has(w)),
        id,
      ).toEqual([]);
    }
  });

  it("agrees with the builders: known keys and picked keys are words only when enough words fit", () => {
    const stats = (id: string, over: Partial<PracticeContext>) => wordsOf(textOf(id, over).join(" "));
    // Home row: ask, dad, fall, sad. F and J alone: jfj, fjjf.
    expect(countsMissedWords("known-keys", stats("known-keys", { knownKeys: HOME_ROW }), POOLS)).toBe(true);
    expect(countsMissedWords("known-keys", stats("known-keys", { knownKeys: F_AND_J }), POOLS)).toBe(false);
    // Q: quiet, equal. A semicolon is stuck on to words: "recall;".
    expect(countsMissedWords("pick-key", stats("pick-key", { options: { keys: "q" } }), POOLS)).toBe(true);
    expect(countsMissedWords("pick-key", stats("pick-key", { options: { keys: ";" } }), POOLS)).toBe(false);
  });

  it("covers every mode the player can run", () => {
    expect(MODES.map((m) => m.id).sort()).toEqual(Object.keys(TEXT_KIND).sort());
  });
});

// ------------------------------------------------------------------ what the player records

describe("PracticePlayer: recording a finished run", () => {
  it("counts missed words for a run of real words", async () => {
    await open("sprint");
    await press("finish");
    expect(saved).toHaveBeenCalledTimes(1);
    expect(lastSave()).toMatchObject({ kind: "practice", mode: "practice-sprint", missedWords: true });
  });

  it("does not count them for a finger drill", async () => {
    await open("finger");
    await press("finish");
    expect(saved).toHaveBeenCalledTimes(1);
    expect(lastSave()).toMatchObject({ kind: "practice", mode: "practice-finger", missedWords: false });
  });

  it("counts them in Words from keys I know once the keys make real words", async () => {
    knownKeys = HOME_ROW;
    await open("known-keys");
    await press("finish");
    expect(lastSave()).toMatchObject({ mode: "practice-known-keys", missedWords: true });
  });

  it("does not count them in Words from keys I know while the words are made up", async () => {
    knownKeys = F_AND_J;
    await open("known-keys");
    await press("finish");
    expect(lastSave()).toMatchObject({ mode: "practice-known-keys", missedWords: false });
  });

  it("treats a run of slow and missed words like the mode its words came from", async () => {
    // The words to practise come out of a finger drill: letter groups again.
    await open("finger");
    await press("finish");
    await press("practise");
    await press("finish");
    expect(saved).toHaveBeenCalledTimes(2);
    expect(lastSave()).toMatchObject({ mode: SLOW_MISSED_RESULT, missedWords: false });
  });

  it("keeps counting them in a run of slow and missed words that came from real words", async () => {
    await open("sprint");
    await press("finish");
    await press("practise");
    await press("finish");
    expect(saved).toHaveBeenCalledTimes(2);
    expect(lastSave()).toMatchObject({ mode: SLOW_MISSED_RESULT, missedWords: true });
  });
});

describe("PracticePlayer: the daily challenge", () => {
  const today = localDay(Date.now());
  const elsewhere = (wpm: number) => ({ wpm, accuracy: 97, at: 5 });
  /** A round of syncing stores a day played on another device, at the very moment the run ends here. */
  const finishAsItArrives = async (day: string, result: ReturnType<typeof elsewhere>) => {
    const button = host.querySelector<HTMLButtonElement>('[data-do="finish"]');
    expect(button).toBeTruthy();
    act(() => button!.click());
    await updateValue(DAILY_KEY, (old) => ({ ...(old as DailyLog | undefined), [day]: result }), 5);
    await settle();
  };
  const log = () => getValue<DailyLog>(DAILY_KEY);

  it("keeps the first finished try of the day", async () => {
    await open("daily");
    await press("finish");
    const first = (await log())?.[today];
    expect(first?.accuracy).toBe(100);
    act(() => root.unmount());
    root = createRoot(host);
    await open("daily");
    await press("finish");
    expect(await log()).toEqual({ [today]: first });
  });

  it("loses no day that another device played", async () => {
    await open("daily");
    await finishAsItArrives(dayBefore(today), elsewhere(50));
    const days = await log();
    expect(Object.keys(days ?? {}).sort()).toEqual([dayBefore(today), today]);
    expect(days?.[dayBefore(today)]).toEqual(elsewhere(50));
  });

  it("does not count today a second time when it was played on another device while the page was open", async () => {
    await open("daily");
    await updateValue(DAILY_KEY, () => ({ [today]: elsewhere(61) }), 5);
    await press("finish");
    expect(await log()).toEqual({ [today]: elsewhere(61) });
  });
});

describe("PracticePlayer: what the result says about Shift", () => {
  const note = () => [...host.querySelectorAll("p, li")].map((el) => el.textContent ?? "").find((said) => said.includes("wrong Shift key"));

  it("speaks of the letter when every wrong Shift was for a capital, as the reminder did", async () => {
    extras = { wrongShift: 1, wrongCapitals: 1, offPad: 0 };
    await open("capitals");
    await press("finish");
    expect(note()).toBe("One key was typed with the wrong Shift key. Shift is held by the hand that is not typing the letter.");
  });

  it("speaks of the key when a symbol was among them", async () => {
    extras = { wrongShift: 2, wrongCapitals: 1, offPad: 0 };
    await open("capitals");
    await press("finish");
    expect(note()).toBe("2 keys were typed with the wrong Shift key. Shift is held by the hand that is not pressing the key.");
  });
});
