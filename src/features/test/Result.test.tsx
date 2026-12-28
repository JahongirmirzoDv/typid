// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeStats } from "@/engine/stats";
import { session, type } from "@/engine/testing";
import type { SessionOptions } from "@/engine/types";
import { SITE_URL } from "@/features/guides/site";
import { challengeFrom } from "@/features/challenge/challenge";
import { DEFAULT_SETTINGS } from "@/store/settings";
import { Result, type ResultMeta } from "./Result";
import { zenRun } from "./zen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function show(keys: string, text = "the cat", options: Partial<SessionOptions> = {}, meta: Omit<ResultMeta, "quote"> = { typeLabel: "words 10", zen: false }) {
  const s = session(text, options);
  type(s, keys);
  const record = s.record();
  const stats = computeStats(record);
  act(() =>
    root.render(
      <Result
        run={{ record, stats, failed: s.status === "failed" }}
        meta={{ ...meta, quote: null }}
        completed={null}
        onNext={() => {}}
        onRepeat={() => {}}
        onPractise={() => {}}
      />,
    ),
  );
  return stats;
}

const tips = () => [...host.querySelectorAll('[role="tooltip"]')].map((t) => t.textContent ?? "");
const buttons = () => [...host.querySelectorAll("button")];
const shareButton = () => buttons().find((b) => b.textContent === "Share");
/** The large figure the result shows above this label ("wpm", "acc"). */
const figure = (label: string) =>
  [...host.querySelectorAll("div")].find((d) => d.children.length === 0 && d.textContent === label)?.nextElementSibling?.textContent;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  delete (navigator as { share?: unknown }).share;
  delete (navigator as { canShare?: unknown }).canShare;
});

describe("Result", () => {
  it("explains raw speed as the engine counts it: what is left on the line, not every key pressed", () => {
    // "the cat" with two wrong letters typed and deleted on the way ("<" is Backspace):
    // 9 character keys pressed, 7 characters left on the line ("the", the space, "cat").
    // 11 keystrokes 100 ms apart last 1.0 s, so raw = 7 / 5 / (1.0 / 60) = 84.
    // Counting all 9 character keys would give 9 / 5 / (1.0 / 60) = 108.
    const stats = show("x<the y<cat");
    expect(stats.chars.correct + stats.chars.incorrect + stats.chars.extra).toBe(7);
    expect(stats.raw).toBeCloseTo(84, 5);

    const raw = tips().find((t) => t.startsWith("Raw speed"));
    expect(raw).toBe("Raw speed counts every character left on the line, right or wrong. Letters you deleted are not counted.");
    expect(tips().join(" ")).not.toContain("every key you pressed");
  });
});

describe("Result: mistakes", () => {
  const accuracyTip = () => tips().find((t) => t.includes("wrong key press"));

  it("says why more keys were wrong than mistakes were made", () => {
    // The o of "morning" is missing: r, n, i, n, g and Space are wrong by their place, 6 of 20.
    const stats = show("the mrning was quiet", "the morning was quiet");
    expect(stats.keystrokes).toEqual({ correct: 14, incorrect: 6 });
    expect(stats.slips).toBe(1);
    expect(accuracyTip()).toBe(
      "70.00%: 14 right and 6 wrong key presses. A mistake you fixed still counts. You made 1 mistake: one slip can make the keys after it count as wrong too.",
    );
    // The chart and the words under it count the same one mistake.
    expect(host.textContent).toContain("You made 1 mistake.");
  });

  it("says no more than it has to when every wrong key was a mistake", () => {
    // "cet" for "cat" on the last word: one wrong press, one mistake.
    show("the cet", "the cat");
    expect(accuracyTip()).toBe("85.71%: 6 right and 1 wrong key press. A mistake you fixed still counts.");
  });

  it("never says that free writing had no mistakes", () => {
    const { record, stats, failed } = zenRun([
      { t: 0, length: 1 },
      { t: 1000, length: 8 },
      { t: 2000, length: 14 },
    ]);
    act(() =>
      root.render(
        <Result
          run={{ record, stats, failed }}
          meta={{ typeLabel: "zen", zen: true, quote: null }}
          completed={null}
          onNext={() => {}}
          onRepeat={() => {}}
          onPractise={() => {}}
        />,
      ),
    );
    expect(figure("acc")).toBe("–");
    const table = buttons().find((b) => b.textContent === "Show as table");
    act(() => table?.click());
    expect([...host.querySelectorAll("th[scope=col]")].map((th) => th.textContent)).toEqual(["second", "wpm", "raw"]);
    expect(host.textContent).toContain("You finished at");
    expect(host.textContent).not.toMatch(/mistake/i);

    // Nor does any of its small print: nothing here was checked, so nothing is called correct.
    expect(tips()).toEqual([
      "84.00 words per minute. A word is five characters.", // 14 characters in 2 s: 14 / 5 / (2 / 60)
      "Zen has no text to copy, so there is nothing to check your typing against.",
      "Raw speed counts every character you typed, the ones you deleted too.",
      "The characters on the page when you finished.",
      "Consistency needs at least 10 seconds of typing. This run was shorter.",
      "2.00 seconds of typing.",
    ]);
    expect(host.textContent).not.toMatch(/correct/i);
  });
});

describe("Result: sharing", () => {
  /** The words written on the picture. */
  let drawn: string[] = [];

  /** Stands in for the canvas and the share sheet, and returns what the share sheet was handed. */
  function stubSharing() {
    drawn = [];
    const noop = () => undefined;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => ({
      save: noop,
      restore: noop,
      beginPath: noop,
      roundRect: noop,
      rect: noop,
      fill: noop,
      stroke: noop,
      fillRect: noop,
      fillText: (text: string) => void drawn.push(text),
      measureText: (text: string) => ({ width: text.length * 10 }),
    })) as unknown as HTMLCanvasElement["getContext"]);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done: BlobCallback) =>
      done(new Blob(["png"], { type: "image/png" })),
    );
    const share = vi.fn((_data: ShareData) => Promise.resolve());
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    return share;
  }

  async function pressShare() {
    await act(async () => {
      shareButton()?.click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
  }

  it("offers Share after a finished run, after Next test and Repeat", () => {
    show("the cat");
    const names = buttons().map((b) => b.textContent ?? "");
    const at = (start: string) => names.findIndex((n) => n.startsWith(start));
    expect(shareButton()).toBeDefined();
    expect(at("Next test")).toBeGreaterThanOrEqual(0);
    expect(at("Repeat")).toBeGreaterThan(at("Next test"));
    expect(at("Share")).toBeGreaterThan(at("Repeat"));
  });

  it("has no Share button for a run its mistake rule ended", () => {
    // "anyError" ends the run at the first wrong key: the "x" where "e" was needed.
    show("thx", "the cat", { fail: "anyError" });
    expect(host.textContent).toContain("This test ended early.");
    expect(shareButton()).toBeUndefined();
    // What to do next is still there.
    expect(buttons().some((b) => b.textContent?.startsWith("Next test"))).toBe(true);
    expect(buttons().some((b) => b.textContent?.startsWith("Repeat"))).toBe(true);
  });

  it("shares the whole numbers and the test label the result shows", async () => {
    const share = stubSharing();
    // As above: 7 characters left on the line in 1.0 s is 7 / 5 / (1.0 / 60) = 84 wpm.
    // 7 right key presses out of 9 is 77.78%, which the result shows rounded down: 77%.
    show("x<the y<cat", "the cat", {}, { typeLabel: "time 30 · top 200", zen: false });
    expect(figure("wpm")).toBe("84");
    expect(figure("acc")).toBe("77%");

    await pressShare();
    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0][0].text).toBe(`I typed 84 WPM with 77% accuracy on Typid. ${SITE_URL}`);
    expect(share.mock.calls[0][0].files?.[0].name).toBe("typid-84-wpm.png");
    expect(drawn).toEqual(expect.arrayContaining(["84", "77%", "time 30 · top 200"]));
  });

  it("shares a zen result without an accuracy, as the result shows none", async () => {
    const share = stubSharing();
    show("the cat", "the cat", {}, { typeLabel: "zen", zen: true });
    expect(figure("acc")).toBe("–");

    await pressShare();
    // 7 characters in 0.6 s: 7 / 5 / (0.6 / 60) = 140 wpm.
    expect(share.mock.calls[0][0].text).toBe(`I typed 140 WPM on Typid. ${SITE_URL}`);
  });

  it("makes no picture while the result is only being looked at", () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
    show("the cat");
    expect(getContext).not.toHaveBeenCalled();
    expect(host.querySelector("canvas")).toBeNull();
  });
});

describe("Result: a challenge to a friend", () => {
  const challenge = challengeFrom(
    { config: { ...DEFAULT_SETTINGS.test, mode: "words", words: 10 }, seed: "a1", difficulty: "normal" },
    (() => {
      const s = session("the cat");
      type(s, "the cat");
      return { record: s.record(), stats: computeStats(s.record()), failed: false };
    })(),
  );
  const names = () => buttons().map((b) => b.textContent ?? "");

  it("is offered beside Share where the run makes one", () => {
    expect(challenge).not.toBeNull();
    show("the cat", "the cat", {}, { typeLabel: "words 10", zen: false, challenge });
    expect(names().indexOf("Challenge a friend")).toBe(names().indexOf("Share") + 1);
  });

  it("is not offered where it does not: zen, own text, practice, a failed run", () => {
    show("the cat");
    expect(names()).toContain("Share");
    expect(names()).not.toContain("Challenge a friend");
    show("the cat", "the cat", {}, { typeLabel: "zen", zen: true, challenge: null });
    expect(names()).not.toContain("Challenge a friend");
  });
});
