// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { Suspense, act, lazy, useEffect, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TypingSession } from "@/engine/session";
import { computeStats } from "@/engine/stats";
import type { FinishedRun } from "@/features/typing";
import * as store from "@/store/db";
import { getValue, localDay, setValue, updateKnowledge, updateValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { dayStateFrom, stateKey, type DayState, type PartDone, type PartId, type ReviewProgress } from "./plan";
import { answerReview, reviewQueue } from "./review";
import { TodayPage } from "./TodayPage";

const mounts = vi.hoisted(() => ({ weak: 0 }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {} }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
// The parts themselves are tested beside this. Here each one is done by a press.
vi.mock("./ReviewPart", () => ({
  ReviewPart: ({ progress, onProgress, onDone }: { progress: ReviewProgress; onProgress(next: ReviewProgress): void; onDone(final: ReviewProgress): void }) => (
    <button
      data-do="answer"
      onClick={() => {
        const next = answerReview(progress, reviewQueue(progress)[0], true);
        onProgress(next);
        if (reviewQueue(next).length === 0) onDone(next);
      }}
    >
      {reviewQueue(progress).join(" ")}
    </button>
  ),
}));
function typedRun(): FinishedRun {
  const session = new TypingSession([{ text: "ask", sep: "" }]);
  [..."ask"].forEach((ch, i) => session.input(ch, i * 150));
  const record = session.record();
  return { record, stats: computeStats(record), failed: false };
}
vi.mock("./TypedParts", () => {
  const Weak = ({ onDone }: { onDone(run: FinishedRun): void }) => {
    useEffect(() => void mounts.weak++, []);
    return (
      <button data-do="weak" onClick={() => onDone(typedRun())}>
        weak
      </button>
    );
  };
  return {
    WeakPart: Weak,
    TextPart: ({ onDone }: { onDone(run: FinishedRun): void }) => (
      <button data-do="text" onClick={() => onDone(typedRun())}>
        text
      </button>
    ),
  };
});
vi.mock("./DrillPart", () => ({
  DrillPart: ({ id, drill, onDone }: { id: string; drill: { mode: string }; onDone(run: FinishedRun, notes: string[]): void }) => (
    <button data-do={id} onClick={() => onDone(typedRun(), ["A line about the drill."])}>
      {drill.mode}
    </button>
  ),
}));
// `next/dynamic` is React.lazy inside a Suspense boundary (see the lazy-loading guide in Next's docs).
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<ComponentType<object>>) => {
    const Lazy = lazy(() => loader().then((component) => ({ default: component })));
    return function Dynamic(props: object) {
      return (
        <Suspense fallback={null}>
          <Lazy {...props} />
        </Suspense>
      );
    };
  },
}));
vi.mock("./RecapPart", () => ({ Recap: ({ finished }: { finished: boolean }) => <p>{finished ? "All done" : "Recap"}</p> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY_MS = 86_400_000;
const today = localDay(Date.now());
const KEY = stateKey(today);
const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
/** The units before the letters, and the first four with letters. What comes next is a unit of ten minutes: enough for a day. */
const HOME_UNITS = [
  "keyboard-tour",
  "keyboard-home-position",
  "keyboard-fingers",
  "keyboard-space-enter-backspace",
  "keyboard-posture",
  "home-fj",
  "home-dk",
  "home-sl",
  "home-a-semicolon",
];

let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const text = () => host.textContent ?? "";
const saved = async () => dayStateFrom(await getValue(KEY), today);
const partsDone = async () => Object.keys((await saved()).done).sort();

async function open() {
  act(() => root.render(<TodayPage />));
  for (let i = 0; i < 100 && text().includes("Getting your session ready"); i++) await settle();
  expect(text()).not.toContain("Getting your session ready");
}

/** Presses a button of the page, by its words or by the part it stands for. */
async function press(what: string) {
  const button =
    host.querySelector<HTMLButtonElement>(`[data-do="${what}"]`) ??
    [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === what);
  expect(button, `the "${what}" button`).toBeTruthy();
  act(() => button!.click());
  await settle();
}

/** The page's list of parts, or what is left of it: "Reviews (next)", "Weak keys (done)"… */
const partSays = (title: string) => [...host.querySelectorAll("ol li p")].find((p) => p.textContent?.startsWith(title))?.textContent;
const partOnScreen = () => host.querySelector("h1")?.textContent ?? "";

/** What a round of syncing does while the page is open: parts done on another device are now in the record here. */
const arrives = (done: Partial<Record<PartId, PartDone>>, more: Partial<DayState> = {}) =>
  updateValue(KEY, (old) => {
    const state = dayStateFrom(old, today);
    return { ...state, ...more, done: { ...state.done, ...done } };
  }, 5);

async function comeBack() {
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await settle();
}

const typedThere: PartDone = { at: 5, skipped: false, wpm: 21, accuracy: 96 };
const there: PartDone = { at: 5, skipped: false };

beforeEach(async () => {
  await wipeData();
  mounts.weak = 0;
  window.scrollTo = () => {};
  // Met three days ago, so both are due today.
  for (const key of ["f", "j"]) await updateKnowledge("qwerty", key, Date.now() - 3 * DAY_MS, (k) => k);
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({
    ...DEFAULT_PROGRESS,
    profile: "new",
    onboardedAt: 5,
    units: Object.fromEntries(HOME_UNITS.map((id) => [id, learned])),
    hydrated: true,
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe("TodayPage: parts done on another device while the page is open", () => {
  it("stay done when a part is finished here", async () => {
    await open();
    await press("Start");
    await arrives({ weak: typedThere, text: typedThere });

    await press("answer");
    await press("answer");

    expect(await partsDone()).toEqual(["review", "text", "weak"]);
    expect((await saved()).done.weak).toEqual(typedThere);
    // The page shows them too: after the reviews and the new keys nothing is left but the recap.
    await press("Continue");
    await press("Skip for today");
    expect(partOnScreen()).toContain("Recap");
  });

  it("are shown when the page comes back into view", async () => {
    await open();
    expect(partSays("Reviews")).toContain("(next)");
    await arrives({ review: there, new: there });
    await comeBack();
    expect(partSays("Reviews")).toContain("(done)");
    expect(partSays("Weak keys")).toContain("(next)");
  });

  it("are not begun again: the page looks once more before a part starts", async () => {
    await open();
    await arrives({ review: there, new: there, weak: typedThere });
    await press("Start");
    expect(partOnScreen()).toContain("Real text");
  });

  it("stay done, not skipped, when the same part is skipped here", async () => {
    await open();
    await press("Start");
    await arrives({ review: there });
    await press("Skip this part");
    expect((await saved()).done.review).toEqual(there);
  });

  it("put the answers of a review begun on both together", async () => {
    await open();
    await press("Start");
    const [first, second] = host.querySelector('[data-do="answer"]')!.textContent!.split(" ");
    // The other device answered the second key, and missed it.
    await arrives({}, { review: { keys: [first, second], first: { [second]: false }, again: [] } });
    await press("answer");
    expect((await saved()).review?.first).toEqual({ [first]: true, [second]: false });
    // The missed key comes back once, here as there.
    expect(host.querySelector('[data-do="answer"]')?.textContent).toBe(second);
    await press("answer");
    expect(await saved()).toMatchObject({ review: { again: [second] }, done: { review: { skipped: false } } });
    expect(text()).toContain("1/2");
  });

  it("do not leave an empty page when the other device answered the last key", async () => {
    await open();
    await press("Start");
    const [first, second] = host.querySelector('[data-do="answer"]')!.textContent!.split(" ");
    await arrives({}, { review: { keys: [first, second], first: { [second]: true }, again: [] } });
    await press("answer");
    expect(await partsDone()).toEqual(["review"]);
    expect(host.querySelector('[data-do="answer"]')).toBeNull();
    expect(host.querySelector("a[href*='/learn/'], a[href*='from']")).not.toBeNull();
  });
});

describe("TodayPage: today's record", () => {
  it("keeps the parts done before when the page is opened again", async () => {
    await arrives({ review: there, new: there });
    await open();
    expect(partSays("Weak keys")).toContain("(next)");
    expect(await partsDone()).toEqual(["new", "review"]);
    // The unit offered today is fixed from now on.
    expect((await saved()).unit).not.toBeNull();
  });

  it("is not written, and no part begins again, when nothing arrived", async () => {
    await arrives({ review: there, new: there });
    await open();
    await press("Continue");
    expect(mounts.weak).toBe(1);
    const before = await store.db().kv.get(KEY);
    await setValue("something else", 1, 5);
    await comeBack();
    expect(mounts.weak).toBe(1);
    expect(host.querySelector('[data-do="weak"]')).not.toBeNull();
    expect(await store.db().kv.get(KEY)).toEqual(before);
  });

  it("does not move a run that is under way when another part arrives", async () => {
    await arrives({ review: there, new: there });
    await open();
    await press("Continue");
    await arrives({ text: typedThere });
    await comeBack();
    expect(mounts.weak).toBe(1);
    await press("weak");
    expect(await partsDone()).toEqual(["new", "review", "text", "weak"]);
  });

  it("carries on in memory while the storage is full, and saves it all once there is room", async () => {
    await arrives({ review: there, new: there });
    await open();
    await press("Continue");
    // Reading works, writing does not.
    const put = vi.spyOn(store, "updateValue").mockImplementation(async (key, change) => {
      if (change(await getValue(key)) !== undefined) throw new Error("no room");
      return undefined;
    });
    await press("weak");
    await comeBack();
    await press("Continue");
    expect(partOnScreen()).toContain("Real text");
    expect(await partsDone()).toEqual(["new", "review"]);

    put.mockRestore();
    await press("text");
    expect(await partsDone()).toEqual(["new", "review", "text", "weak"]);
  });

  it("carries on when the storage cannot be opened at all", async () => {
    vi.spyOn(store, "updateValue").mockRejectedValue(new Error("no database"));
    await open();
    await press("Start");
    await press("answer");
    await press("answer");
    await comeBack();
    await press("Continue");
    await press("Skip for today");
    expect(partOnScreen()).toContain("Weak keys");
  });
});

/** The parts on the list, by name. */
const partsShown = () => [...host.querySelectorAll("ol li p:first-child")].map((p) => p.textContent?.replace(/ \((next|done)\)$/, ""));
const link = (words: string) => [...host.querySelectorAll("a")].find((a) => a.textContent?.trim() === words);
const unitsDone = (ids: readonly string[], at = 5) => Object.fromEntries(ids.map((id) => [id, { ...learned, completedAt: at }]));
/** Has the learner practise last this many days ago. */
const lastPractice = (daysAgo: number) =>
  store.db().days.put({ day: localDay(Date.now() - daysAgo * DAY_MS), activeMs: 60_000, runs: 1, chars: 100, xp: 10 });

describe("TodayPage: the first days", () => {
  beforeEach(async () => {
    await wipeData();
    useProgress.setState({ units: {} });
  });

  it("puts short units together until the day has about ten minutes, and keeps to them", async () => {
    await open();
    // 5 + 3 + 4 minutes: with two units it would still be 8.
    expect(partsShown()).toEqual(["Start the course", "One more unit", "One more unit", "Recap"]);
    expect(text()).toContain("About 12 minutes");

    // The first unit was done on its own page: the next one of the day follows, and no other joins them.
    act(() => useProgress.setState({ units: unitsDone(["keyboard-tour"], Date.now()) }));
    await comeBack();
    expect(partsShown()).toHaveLength(4);
    expect(partSays("Next unit")).toContain("(done)");
    expect(link("Start")?.getAttribute("href")).toBe("/learn/keyboard-home-position/?from=today");
    expect((await saved()).unit?.id).toBe("keyboard-tour");
  });

  it("skips all of the day's units at once", async () => {
    await open();
    await press("Skip for today");
    expect((await saved()).done).toMatchObject({ new: { skipped: true }, "unit:keyboard-home-position": { skipped: true } });
    expect(partOnScreen()).toContain("Recap");
  });

  it("teaches new keys once a day, also when they were learned before the session was opened", async () => {
    const intro = HOME_UNITS.slice(0, 5);
    useProgress.setState({ units: { ...unitsDone(intro), ...unitsDone(["home-fj"], Date.now()) } });
    await open();
    expect(partSays("New keys")).toContain("(done)");
    expect(link("Start")).toBeUndefined();
    // Their first review is for another day.
    expect(partSays("Reviews")).toBeUndefined();
  });
});

describe("TodayPage: after a break", () => {
  it("is an easy day, with the next unit one click away", async () => {
    await lastPractice(10);
    await open();
    expect(partsShown()).toEqual(["Reviews", "Weak keys", "Real text", "Recap"]);
    expect(text()).toContain("Welcome back! It has been 10 days, and forgetting a little is normal.");
    expect(link("Open the next unit anyway")?.getAttribute("href")).toBe("/learn/home-review/?from=today");
  });

  it("stays one when some practice of today is in, and shows the unit when it was learned all the same", async () => {
    await lastPractice(10);
    await open();
    await lastPractice(0);
    act(() => useProgress.setState((s) => ({ units: { ...s.units, ...unitsDone(["home-review"], Date.now()) } })));
    act(() => root.unmount());
    root = createRoot(host);
    await open();
    expect(partsShown()).toEqual(["Reviews", "Next unit", "Weak keys", "Real text", "Recap"]);
    expect(partSays("Next unit")).toContain("(done)");
    expect(link("Open the next unit anyway")).toBeUndefined();
  });

  it("outlives another tab with last week's version, which writes the record without the plan", async () => {
    await lastPractice(10);
    await open();
    await updateValue(KEY, (old) => {
      const { plan, ...rest } = old as DayState;
      expect(plan).not.toBeNull();
      return { ...rest, done: { ...rest.done, review: there } };
    }, 5);
    await press("Start");
    expect(partOnScreen()).toContain("Weak keys");
    expect((await saved()).plan?.kind).toBe("back");
  });
});

describe("TodayPage: a day with much forgotten", () => {
  it("holds new keys back, kindly, with a way round it", async () => {
    // The next unit has new keys: G and H.
    useProgress.setState({ units: unitsDone([...HOME_UNITS, "home-review"]) });
    await open();
    expect(partsShown()).toContain("New keys");
    await press("Start");
    // Four of five are answered already, and two of those missed.
    const review: ReviewProgress = { keys: ["f", "j", "d", "k", "s"], first: { f: false, j: false, d: true, k: true }, again: ["f", "j"] };
    await arrives({}, { review });
    await comeBack();
    await press("Skip this part");
    // Four answers are too few to say that much was forgotten.
    expect(link("Start")).toBeDefined();

    // Answered to the end, it is 3 of 5: 60%, less than 70%.
    await arrives({ review: there }, { review: { ...review, first: { ...review.first, s: true } } });
    await comeBack();
    expect(link("Start")).toBeUndefined();
    expect(partOnScreen()).toContain("Weak keys");
  });

  it("says so with the result of the reviews", async () => {
    useProgress.setState({ units: unitsDone([...HOME_UNITS, "home-review"]) });
    await arrives({}, { review: { keys: ["f", "j", "d", "k", "s"], first: { f: false, j: false, d: true, k: true }, again: ["f", "j"] } });
    await open();
    await press("Continue");
    await press("answer");
    expect(text()).toContain("3/5");
    expect(text()).toContain("Some keys slipped away today. That happens to everyone, so new keys can wait for another day.");
    expect(link("Learn new keys anyway")?.getAttribute("href")).toBe("/learn/home-gh/?from=today");
    await press("Continue");
    expect(partOnScreen()).toContain("Weak keys");
  });
});

describe("TodayPage: for someone who types already", () => {
  it("is a suggestion of drills, the same after a reload", async () => {
    await wipeData();
    useProgress.setState({ profile: "experienced", placementWpm: 64, units: {} });
    await open();
    expect(partsShown()).toEqual(["Weak keys", "Speed drill", "Steady drill", "Real text", "Recap"]);
    expect(text()).toContain("This is a suggestion");
    const { plan } = await saved();
    await press("Start");
    await press("weak");
    await press("Continue");
    expect(host.querySelector('[data-do="speed"]')?.textContent).toBe(plan?.drills?.speed.mode);
    await press("speed");
    expect(text()).toContain("Speed drill: done");
    expect(text()).toContain("A line about the drill.");

    // Faster by now: the drills of the day stay as they were chosen.
    act(() => useProgress.setState({ placementWpm: 110 }));
    act(() => root.unmount());
    root = createRoot(host);
    await open();
    expect((await saved()).plan).toEqual(plan);
    expect(partSays("Steady drill")).toContain("(next)");
    expect(await partsDone()).toEqual(["speed", "weak"]);
  });
});
