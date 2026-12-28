// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildAllUnits, buildUnit } from "@/content/curriculum/build";
import * as courseTexts from "@/content/curriculum/texts";
import type { Step, TypePurpose, Unit } from "@/content/curriculum/types";
import { STAGE_PHRASES, STAGE_WORDS } from "@/content/phrases";
import { PANGRAMS, PARAGRAPHS, SENTENCES, TRICKY_WORDS } from "@/content/sentences";
import words10k from "@/content/words/en-10k.json";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import { getKeyStats, getKnowledge, getMissedWords, recentResults, updateKnowledge, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { LessonPlayer, missedWordsIn } from "./LessonPlayer";
import { placeKey, storePlace, type Place, type SavedRun } from "./scoring";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// The typing itself is not under test: the last step is skipped to reach the result.
vi.mock("./steps/TypeStep", () => ({ TypeStep: () => <p>the text to type</p> }));
vi.mock("./steps/CheckStep", () => ({ CheckStep: () => <p>the key check</p> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.UTC(2026, 11, 26, 12);
/** A unit that teaches capitals: each one sits on a key whose small letter was learned long before. */
const UNIT = buildUnit("caps-left-shift");

let host: HTMLDivElement;
let root: Root;

const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
const link = (name: string) => [...host.querySelectorAll("a")].find((a) => a.textContent?.trim() === name);
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 25))));

/** Opens the unit on its last step, skips it, and waits for the result. `runs` is the typing finished on the way there. */
async function finishUnit(address: string, unit: Unit = UNIT, runs: Place["runs"] = {}, results: Place["results"] = {}) {
  window.history.replaceState(null, "", address);
  window.sessionStorage.setItem(placeKey(unit.id), storePlace({ index: unit.steps.length - 1, results, runs }));
  await act(async () => root.render(<LessonPlayer unit={unit} />));
  await settle();
  await act(async () => button("Skip this step")!.click());
  // Saving goes through the (in-memory) database; give it a few seconds on a busy machine.
  for (let i = 0; i < 300 && !host.querySelector("#unit-result"); i++) await settle();
  expect(host.querySelector("#unit-result")).not.toBeNull();
}

/** The first step of a unit that types text for this purpose. */
function typeStep(unit: Unit, purpose: TypePurpose): Step {
  const step = unit.steps.find((s) => s.kind === "type" && s.purpose === purpose);
  if (!step) throw new Error(`${unit.id} has no ${purpose} step`);
  return step;
}

/** A finished run of a step's own text. The words at the places in `wrong` end on a wrong letter. */
function runOf(step: Step, wrong: readonly number[]): SavedRun {
  if (step.kind !== "type" && step.kind !== "check") throw new Error(`${step.id} is not typed`);
  const session = new TypingSession(step.tokens);
  let t = 0;
  step.tokens.forEach((token, i) => {
    const text = wrong.includes(i) ? `${token.text.slice(0, -1)}${token.text.endsWith("x") ? "y" : "x"}` : token.text;
    for (const ch of text + token.sep) session.input(ch, (t += 150));
  });
  const record = session.record();
  return { record, stats: computeStats(record), failed: false };
}

/** What a screen reader hears for one key's three lights, for example "Place lit". */
function lightsOf(key: string): string[] {
  const row = [...host.querySelectorAll("li")].find((li) => li.querySelector("kbd")?.textContent === key);
  if (!row) throw new Error(`no lights for ${key}`);
  return [...row.querySelectorAll(":scope > span > span")].map((light) => {
    const [, name, state] = light.querySelectorAll("span");
    return `${name.textContent} ${state.textContent}`;
  });
}

beforeEach(async () => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  window.scrollTo = (() => {}) as typeof window.scrollTo;
  window.sessionStorage.clear();
  await wipeData();
  act(() => {
    useSettings.setState({ ...DEFAULT_SETTINGS });
    useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.history.replaceState(null, "", "/");
});

describe("LessonPlayer: the result of a unit", { timeout: 15_000 }, () => {
  it("shows a capital the lights its key has already earned", async () => {
    // Small j: found on three days (Place lit), its finger named on one day so far.
    await updateKnowledge(DEFAULT_SETTINGS.layout, "j", NOW, (k) => ({
      ...k,
      place: { streak: 3, lastDay: "2026-12-20", lit: true },
      finger: { streak: 1, lastDay: "2026-12-20", lit: false },
    }));

    await finishUnit(`/learn/${UNIT.id}/`);

    // What is stored for the capital itself is still empty: it is the key that has the lights.
    const stored = (await getKnowledge(DEFAULT_SETTINGS.layout)).find((k) => k.key === "J");
    expect(stored?.place).toMatchObject({ streak: 0, lit: false });
    expect(lightsOf("J")).toEqual(["Place lit", "Finger not lit yet, 1 of 2 days", "Fluency not lit yet, 0 of 2 days"]);
    // K was never practised in either case.
    expect(lightsOf("K")).toEqual(["Place not lit yet, 0 of 3 days", "Finger not lit yet, 0 of 2 days", "Fluency not lit yet, 0 of 2 days"]);
  });

  it("saves a step with the accuracy the lesson showed for it", async () => {
    // One letter left out and five keys refused after it: one slip among 50 keys, 49 / 50 = 98%.
    // A test would call the same typing 44 right out of 50, 88%.
    const step = typeStep(UNIT, "words");
    const run = runOf(step, []);
    run.stats.accuracy = 88;
    const result = { id: step.id, kind: "type" as const, scored: true, correct: 49, total: 50, wpm: 20, passed: true };
    await finishUnit(`/learn/${UNIT.id}/`, UNIT, { [step.id]: run }, { [step.id]: result });
    const [row] = await recentResults({ kind: "lesson" });
    expect(row).toMatchObject({ mode: step.id, accuracy: 98 });
  });

  it("offers the way back to today's session when the unit was opened from it", async () => {
    await finishUnit(`/learn/${UNIT.id}/?from=today`);
    expect(link("Back to today's session")?.getAttribute("href")).toBe("/today/");
    expect(link("Back to the course")).toBeUndefined();
  });

  it("offers the way back to the assignment when the unit was opened from it", async () => {
    await finishUnit(`/learn/${UNIT.id}/?from=assignment`);
    expect(link("Back to your assignment")?.getAttribute("href")).toBe("/assignment/");
    expect(link("Back to today's session")).toBeUndefined();
    expect(link("Back to the course")).toBeUndefined();
  });

  it("offers the course, and no way back to a session, when the unit was opened from the course", async () => {
    await finishUnit(`/learn/${UNIT.id}/`);
    expect(link("Back to today's session")).toBeUndefined();
    expect(link("Back to the course")?.getAttribute("href")).toBe("/learn/");
  });
});

describe("LessonPlayer: on a phone with no keyboard", { timeout: 15_000 }, () => {
  const NEEDS = "This lesson needs a real keyboard. Open it on a computer.";
  const TOUR = buildUnit("keyboard-tour");

  /** Opens the first step of the keyboard tour of this kind. */
  async function open(kind: Step["kind"]) {
    const index = TOUR.steps.findIndex((s) => s.kind === kind);
    window.sessionStorage.setItem(placeKey(TOUR.id), storePlace({ index, results: {}, runs: {} }));
    await act(async () => root.render(<LessonPlayer key={kind} unit={TOUR} />));
    await settle();
    expect(host.querySelector("h2")?.textContent).toBe(TOUR.steps[index].title);
  }

  beforeEach(() => {
    localStorage.clear();
    window.matchMedia = ((query: string) => ({
      matches: query.includes("coarse"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });

  it("says so on a step that asks for a key, and leaves reading alone", async () => {
    await open("press");
    expect(host.textContent).toContain(NEEDS);
    expect(button("Send me the link")).toBeDefined();
    expect(button("Skip this step")).toBeDefined();
    await open("read");
    expect(host.textContent).not.toContain(NEEDS);
    expect(button("Next")).toBeDefined();
  });

  it("stops saying so with the first real key, in this lesson and in the next", async () => {
    await open("press");
    await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", code: "KeyF" })));
    expect(host.textContent).not.toContain(NEEDS);
    act(() => root.render(null));
    await open("press");
    expect(host.textContent).not.toContain(NEEDS);
  });
});

describe("LessonPlayer: the first review of a unit's keys", { timeout: 15_000 }, () => {
  const DAY_MS = 86_400_000;
  /** Capital J was first met three days ago, so the review it was given then fell due two days ago. */
  const MET = NOW - 3 * DAY_MS;
  const capitalJ = async () => (await getKnowledge(DEFAULT_SETTINGS.layout)).find((k) => k.key === "J");

  beforeEach(async () => {
    await updateKnowledge(DEFAULT_SETTINGS.layout, "J", MET, (k) => k);
    expect((await capitalJ())?.review).toEqual({ box: 0, due: MET + DAY_MS, last: null });
  });

  it("is a day after the unit, the first time the unit is learned", async () => {
    const before = Date.now();
    await finishUnit(`/learn/${UNIT.id}/`);
    const review = (await capitalJ())?.review;
    expect(review?.last).toBeNull();
    expect(review?.due).toBeGreaterThanOrEqual(before + DAY_MS);
    expect(review?.due).toBeLessThanOrEqual(Date.now() + DAY_MS);
  });

  it("stays due when a unit that was already learned is done again", async () => {
    // The Shift units have no key check, so a capital gets no answer inside the unit.
    act(() => {
      useProgress.setState({
        units: { [UNIT.id]: { stars: 2, checkPassed: true, bestAccuracy: 96, bestWpm: 0, attempts: 1, completedAt: MET } },
      });
    });
    await finishUnit(`/learn/${UNIT.id}/`);

    // Not pushed back a day: it is still waiting for today's session.
    expect((await capitalJ())?.review).toEqual({ box: 0, due: MET + DAY_MS, last: null });
    // A capital that had no record yet gets one, first due a day from now.
    const capitalK = (await getKnowledge(DEFAULT_SETTINGS.layout)).find((k) => k.key === "K");
    expect(capitalK?.review.due).toBeGreaterThan(Date.now());
    expect(useProgress.getState().units[UNIT.id]?.attempts).toBe(2);
  });

  it("starts the wait when the unit was tried before but not yet learned", async () => {
    act(() => {
      useProgress.setState({
        units: { [UNIT.id]: { stars: 0, checkPassed: false, bestAccuracy: 70, bestWpm: 0, attempts: 1, completedAt: null } },
      });
    });
    const before = Date.now();
    await finishUnit(`/learn/${UNIT.id}/`);
    expect((await capitalJ())?.review.due).toBeGreaterThanOrEqual(before + DAY_MS);
  });
});

describe("missedWordsIn: which words of a lesson step can be missed words", () => {
  const units = buildAllUnits();
  const unitOf = (id: string) => units.find((u) => u.id === id)!;

  it("counts nothing in a key check: it asks for single keys", () => {
    const checks = units.flatMap((unit) => unit.steps.filter((s) => s.kind === "check").map((s) => missedWordsIn(unit, s)));
    expect(checks.length).toBeGreaterThan(20);
    expect(checks.every((rule) => rule === false)).toBe(true);
  });

  it("counts nothing in a key drill, whatever the unit", () => {
    const drills: readonly TypePurpose[] = ["reach", "hintsOff", "tellApart", "mixed", "drill"];
    for (const unit of units) {
      for (const s of unit.steps) {
        if (s.kind === "type" && drills.includes(s.purpose)) expect(missedWordsIn(unit, s), s.id).toBe(false);
      }
    }
  });

  it("counts nothing before the first vowel is taught: the words there are made-up letter groups", () => {
    for (const id of ["home-fj", "home-dk", "home-sl"]) {
      const unit = unitOf(id);
      // "jff ffjjf ffj" is what the F and J unit calls its words.
      expect(typeStep(unit, "words").kind).toBe("type");
      for (const s of unit.steps) expect(missedWordsIn(unit, s), s.id).toBe(false);
    }
  });

  it("counts the words of the unit that teaches A, but not its warm-up on the keys before it", () => {
    const unit = unitOf("home-a-semicolon");
    // The warm-up is "fjf fjj ksd": A is not in it yet.
    expect(missedWordsIn(unit, typeStep(unit, "warmup"))).toBe(false);
    const words = missedWordsIn(unit, typeStep(unit, "words"));
    expect(words !== false && ["salsa", "ask;", "fad"].every(words)).toBe(true);
    // From the next unit on, the warm-up is made of real words too.
    const next = unitOf("home-review");
    expect(missedWordsIn(next, typeStep(next, "warmup"))).not.toBe(false);
  });

  it("counts the words of a text and leaves out a dash, a number or a lone letter among them", () => {
    const caps = unitOf("caps-checkpoint");
    const text = missedWordsIn(caps, typeStep(caps, "text"));
    expect(text !== false && ["bicycle", "efficient", "machine."].every(text)).toBe(true);
    expect(text !== false && text("-")).toBe(false);

    const exam = unitOf("mastery-final-exam");
    const test = missedWordsIn(exam, typeStep(exam, "test"));
    expect(test !== false && test("subjects")).toBe(true);
    expect(test !== false && ["10:15", "1998.", "555-0142", "F"].some(test)).toBe(false);
  });

  it("counts nothing in code or on the number pad", () => {
    for (const unit of units) {
      if (unit.stage !== "code" && unit.stage !== "numpad") continue;
      for (const s of unit.steps) expect(missedWordsIn(unit, s), s.id).toBe(false);
    }
  });

  it("only ever counts a word the course wrote down: never a made-up one", () => {
    // Letters only, because a unit drops the marks it has not taught yet ("wizard's" is typed "wizards").
    const letters = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");
    const written = new Set<string>(words10k as string[]);
    const read = (source: unknown): void => {
      if (typeof source === "string") for (const word of source.split(/\s+/)) written.add(letters(word));
      else if (Array.isArray(source)) source.forEach(read);
      else if (source && typeof source === "object") Object.values(source).forEach(read);
    };
    read([courseTexts, STAGE_PHRASES, STAGE_WORDS, SENTENCES, PARAGRAPHS, PANGRAMS, TRICKY_WORDS]);

    const madeUp: string[] = [];
    let steps = 0;
    for (const unit of units) {
      for (const s of unit.steps) {
        const rule = missedWordsIn(unit, s);
        if (rule === false || (s.kind !== "type" && s.kind !== "check")) continue;
        steps++;
        for (const token of s.tokens) {
          if (rule(token.text) && !written.has(letters(token.text))) madeUp.push(`${s.id}: ${token.text}`);
        }
      }
    }
    expect(madeUp).toEqual([]);
    // Most of the course's words, phrases, sentences and texts are counted.
    expect(steps).toBeGreaterThan(100);
  });
});

describe("LessonPlayer: what a finished unit adds to the missed words", { timeout: 15_000 }, () => {
  it("adds nothing for a wrong key in the key check or a wrong letter group", async () => {
    const unit = buildUnit("home-fj");
    const words = typeStep(unit, "words");
    const check = unit.steps.find((s) => s.kind === "check")!;
    // The first group of the "words" step and the first key of the check are typed wrong.
    await finishUnit(`/learn/${unit.id}/`, unit, { [words.id]: runOf(words, [0]), [check.id]: runOf(check, [0]) });

    expect(await getMissedWords()).toEqual([]);
    // The keys themselves are still learned from both runs.
    expect(Object.keys(await getKeyStats(DEFAULT_SETTINGS.layout)).sort()).toEqual([" ", "f", "j"]);
  });

  it("adds a real word typed wrong, and not a letter group from the warm-up of the same unit", async () => {
    const unit = buildUnit("home-a-semicolon");
    const warmup = typeStep(unit, "warmup");
    const words = typeStep(unit, "words");
    if (words.kind !== "type") throw new Error("not typed");
    const salsa = words.tokens.findIndex((t) => t.text === "salsa");
    expect(salsa).toBeGreaterThanOrEqual(0);
    await finishUnit(`/learn/${unit.id}/`, unit, { [warmup.id]: runOf(warmup, [0]), [words.id]: runOf(words, [salsa]) });

    expect((await getMissedWords()).map((m) => [m.word, m.count])).toEqual([["salsa", 1]]);
  });
});
