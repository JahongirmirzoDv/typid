// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, useEffect, type ReactNode } from "react";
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
vi.mock("./RecapPart", () => ({ Recap: ({ finished }: { finished: boolean }) => <p>{finished ? "All done" : "Recap"}</p> }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DAY_MS = 86_400_000;
const today = localDay(Date.now());
const KEY = stateKey(today);
const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
const HOME_UNITS = ["home-fj", "home-dk", "home-sl", "home-a-semicolon"];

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
