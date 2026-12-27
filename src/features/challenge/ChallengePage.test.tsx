// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import quotes from "@/content/quotes.json";
import { WORDS_200 } from "@/content/words";
import { computeStats } from "@/engine/stats";
import { completeRun, type Completed } from "@/features/progress/complete";
import { buildSession, type Quote } from "@/features/test/build";
import { RESTART_EVENT } from "@/features/practice/useEnter";
import { encodeLink } from "@/lib/linkCode";
import { DEFAULT_SETTINGS, useSettings, type TestConfig } from "@/store/settings";
import { challengeCode, challengeFrom, readChallenge, type Challenge } from "./challenge";
import { ChallengePage } from "./ChallengePage";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The saved settings are read by the site's shell, which is not on this page.
vi.mock("@/features/test/useTestData", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/test/useTestData")>()),
  useSettingsReady: () => true,
}));

// Nothing is stored: only what the page asks to be recorded.
vi.mock("@/features/progress/complete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/progress/complete")>()),
  completeRun: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const saved = vi.mocked(completeRun);
const RULES = { onError: "continue", backspace: "free", difficulty: "normal" } as const;
const WORDS_TEN: TestConfig = { ...DEFAULT_SETTINGS.test, mode: "words", words: 10 };

/** Sam's challenge: the test typed one key every `step` ms, without a mistake, or with the first key wrong and left so. */
function sams(
  config: TestConfig,
  step: number,
  over: { quote?: Quote; difficulty?: Challenge["difficulty"]; mistake?: boolean } = {},
): Challenge {
  const seed = "k3f9x2ab";
  const s = buildSession({ config, seed, rules: RULES, pool: WORDS_200, quote: over.quote ?? null, custom: null });
  for (let t = 0; ; t += step) {
    s.tick(t);
    const ch = s.expected();
    if (ch === null) break;
    s.input(over.mistake && t === 0 ? "#" : ch, t);
  }
  const record = s.record();
  const run = { record, stats: computeStats(record), failed: false };
  const challenge = challengeFrom({ config, seed, quoteId: over.quote?.id, difficulty: over.difficulty ?? "normal" }, run);
  return { ...challenge!, name: "Sam" };
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  saved.mockReset();
  saved.mockImplementation(() => new Promise(() => undefined));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  act(() => useSettings.setState(DEFAULT_SETTINGS));
  window.history.replaceState(null, "", "/challenge/");
  vi.useRealTimers();
});

function open(hash: string) {
  window.history.replaceState(null, "", `/challenge/${hash ? `#${hash}` : ""}`);
  act(() => root.render(<ChallengePage />));
}

/** Follows a link that only changes the part of the address after the "#", as the browser does. */
function goTo(hash: string) {
  window.history.pushState(null, "", `#${hash}`);
  // The page may be drawn again before the browser gets to telling it.
  act(() => root.render(<ChallengePage />));
  act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
}

const text = () => host.textContent ?? "";
const heading = () => host.querySelector("h1")?.textContent;
const named = (name: string) => [...host.querySelectorAll<HTMLElement>("button, a")].find((el) => (el.getAttribute("aria-label") ?? el.textContent)?.startsWith(name));
const words = () => [...host.querySelectorAll(".ty-word")].map((word) => word.textContent!);
const bar = (label: string) => host.querySelector(`[role=progressbar][aria-label="${label}"]`)?.getAttribute("aria-valuenow");

/** Lets `ms` pass, so that the page's own timers run. */
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

/** Types the keys, waiting `step` ms before each but the first. */
function typeKeys(keys: string, step: number) {
  [...keys].forEach((data, i) => {
    if (i > 0) wait(step);
    act(() => {
      host
        .querySelector(".ty textarea")!
        .dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data, bubbles: true, cancelable: true }));
    });
  });
}

describe("the challenge page without a race", () => {
  it("explains how a challenge works when the address holds none", () => {
    open("");
    expect(heading()).toBe("Typing challenge");
    expect(host.querySelectorAll("ol > li")).toHaveLength(3);
    expect(named("Take a test")?.getAttribute("href")).toBe("/");
  });

  it("says so when the link is broken, and offers a test", () => {
    for (const hash of [challengeCode(sams(WORDS_TEN, 200)).slice(0, -8), encodeLink({ t: 30 }), "nonsense"]) {
      open(hash);
      expect(text()).toContain("This link is broken. Ask your friend to send it again.");
      expect(named("Take a test")?.getAttribute("href")).toBe("/");
      expect(host.querySelector(".ty")).toBeNull();
      act(() => root.render(null));
    }
  });

  it("asks for a reload when the link comes from a newer version", () => {
    open(challengeCode(sams(WORDS_TEN, 200)).replace(/^1\./, "2."));
    expect(text()).toContain("Reload the page and try again.");
    expect(text()).not.toContain("broken");
  });

  it("reads the link again when another one is opened in the same tab", () => {
    open("");
    window.history.replaceState(null, "", `/challenge/#${challengeCode({ ...sams(WORDS_TEN, 200), name: "Ada" })}`);
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(heading()).toMatch(/^Ada typed \d+ WPM with 100% accuracy\. Can you beat it\?$/);
  });
});

describe("another link in the same tab", () => {
  it("starts a race of its own, though it is about the same text", () => {
    const challenge = sams(WORDS_TEN, 200);
    open(challengeCode(challenge));
    typeKeys(words()[0], 100);
    expect(host.querySelectorAll(".ty-correct")).toHaveLength(words()[0].length);

    // A friend sent it back: the same settings and seed, so the same words.
    goTo(challengeCode({ ...challenge, name: "Ada" }));
    expect(heading()).toMatch(/^Ada typed /);
    expect(words()).toHaveLength(10);
    expect(host.querySelectorAll(".ty-correct")).toHaveLength(0);
  });

  it("is read out to a screen reader when it is broken", () => {
    open(challengeCode(sams(WORDS_TEN, 200)));
    // Only what changes inside a region that is already on the page is read out.
    const before = [...host.querySelectorAll("[role=status]")];
    goTo("nonsense");
    expect(host.querySelector(".ty")).toBeNull();
    const regions = [...host.querySelectorAll("[role=status]")];
    expect(regions).toHaveLength(1);
    expect(before).toContain(regions[0]);
    expect(regions[0].textContent).toContain("This link is broken. Ask your friend to send it again.");
  });
});

describe("the link that skips to the content", () => {
  // The site's frame, which is not on this page, has the place it leads to.
  beforeEach(() => void (host.id = "main"));

  it("leaves the three steps as they are", () => {
    open("");
    goTo("main");
    expect(heading()).toBe("Typing challenge");
    expect(host.querySelectorAll("ol > li")).toHaveLength(3);
    expect(text()).not.toContain("broken");
  });

  it("shows the steps when the page is opened at that address", () => {
    open("main");
    expect(host.querySelectorAll("ol > li")).toHaveLength(3);
    expect(text()).not.toContain("broken");
  });

  it("leaves a race as it is, and its challenge in the address for the next reload", () => {
    const code = challengeCode(sams(WORDS_TEN, 200));
    open(code);
    typeKeys(words()[0], 100);
    goTo("main");
    expect(heading()).toMatch(/^Sam typed /);
    expect(host.querySelectorAll(".ty-correct")).toHaveLength(words()[0].length);
    expect(window.location.pathname + window.location.hash).toBe(`/challenge/#${code}`);
  });

  it("leaves the result as it is", () => {
    open(challengeCode(sams(WORDS_TEN, 200)));
    typeKeys(words().join(" "), 100);
    goTo("main");
    expect(heading()).toBe("You win!");
    expect(host.querySelectorAll("[data-side]")).toHaveLength(2);
  });
});

describe("a link inside the site", () => {
  it("is heard too, though it changes the address without a hashchange", async () => {
    // The browser's Navigation API, which jsdom does not have.
    const navigation = new EventTarget();
    Object.defineProperty(window, "navigation", { configurable: true, value: navigation });
    open(challengeCode(sams(WORDS_TEN, 200)));
    expect(heading()).toMatch(/^Sam typed/);

    // The footer's link to this page, pressed during a race.
    window.history.pushState(null, "", "/challenge/");
    await act(async () => void navigation.dispatchEvent(new Event("currententrychange")));
    Reflect.deleteProperty(window, "navigation");
    expect(heading()).toBe("Typing challenge");
    expect(host.querySelector(".ty")).toBeNull();
  });
});

describe("the race", () => {
  it("says who set it and shows the challenger's text, whatever test the learner takes themselves", () => {
    act(() => useSettings.getState().setTest({ mode: "time", seconds: 60, tier: "10k" }));
    const challenge = sams({ ...WORDS_TEN, punctuation: true }, 200);
    open(challengeCode(challenge));

    expect(heading()).toBe(`Sam typed ${challenge.wpm} WPM with 100% accuracy. Can you beat it?`);
    expect(text()).toContain("words 10 · top 200 · punctuation");
    const again = buildSession({ config: challenge.config, seed: challenge.seed, rules: RULES, pool: WORDS_200, quote: null, custom: null });
    expect(words()).toEqual(again.words.map((w) => w.target));
    expect(text()).not.toContain("changed a little");
    expect(useSettings.getState().test).toMatchObject({ mode: "time", seconds: 60, tier: "10k" });
  });

  it("calls a challenger without a name a friend", () => {
    open(challengeCode({ ...sams(WORDS_TEN, 200), name: "" }));
    expect(heading()).toMatch(/^A friend typed /);
    expect(bar("Your friend")).toBe("0");
  });

  it("moves both bars by the characters finished, a few times a second and not on a key", () => {
    // Sam typed one key every 200 ms: 5 characters a second, 5 of them before the end of the first one.
    const challenge = sams(WORDS_TEN, 200);
    const total = challenge.progress.at(-1)!;
    open(challengeCode(challenge));
    expect([bar("You"), bar("Sam")]).toEqual(["0", "0"]);

    // The learner types ten keys 10 ms apart, then rests. Nothing moves on the keys themselves.
    const target = words().join(" ");
    typeKeys(target.slice(0, 10), 5);
    expect([bar("You"), bar("Sam")]).toEqual(["0", "0"]);

    // The page looks at the clock every 100 ms and moves the bars at most every 250 ms:
    // 2 s in, the last look was between 1.7 s and 2 s, where Sam had 8.5 to 10 characters.
    wait(2000 - 45);
    expect(Number(bar("You"))).toBe(Math.round((10 / total) * 100));
    expect(Number(bar("Sam"))).toBeGreaterThanOrEqual(Math.round((8.5 / total) * 100));
    expect(Number(bar("Sam"))).toBeLessThanOrEqual(Math.round((10 / total) * 100));

    expect(text()).toContain("level");

    // Half a minute of rest later Sam's bar is full, and the learner's is where they stopped.
    wait(30_000);
    expect([bar("You"), bar("Sam")]).toEqual([String(Math.round((10 / total) * 100)), "100"]);
    expect(text()).toContain("Sam has finished.");
  });

  it("says that the challenger has finished, and nothing of being ahead, once their time is over", () => {
    // Sam left the first word wrong, so Sam's own characters end before the end of the text.
    const challenge = sams(WORDS_TEN, 200, { mistake: true });
    open(challengeCode(challenge));
    const target = words().join(" ");
    expect(challenge.progress.at(-1)).toBe(target.length - words()[0].length - 1);

    // A little slower than Sam, without a mistake, and not yet at the last key.
    typeKeys(target.slice(0, -1), 220);
    wait(500);
    expect([bar("You"), bar("Sam")]).toEqual([String(Math.round(((target.length - 1) / target.length) * 100)), "100"]);
    expect(text()).toContain("Sam has finished.");
    expect(text()).not.toContain("ahead");
  });

  it("says who won, shows both results and records the run as an ordinary test", () => {
    const challenge = sams(WORDS_TEN, 200);
    open(challengeCode(challenge));
    // Twice as fast as Sam.
    typeKeys(words().join(" "), 100);

    const run = saved.mock.calls[0][0];
    const own = Math.round(run.run.stats.wpm);
    expect(own).toBeGreaterThan(challenge.wpm);
    expect(heading()).toBe("You win!");
    expect(text()).toContain(`You were ${own - challenge.wpm} WPM faster than Sam.`);
    const cards = [...host.querySelectorAll("[data-side]")].map((card) => card.textContent);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatch(new RegExp(`^You.*${own}.*100%`));
    expect(cards[1]).toMatch(new RegExp(`^Sam.*${challenge.wpm}.*100%`));

    expect(saved).toHaveBeenCalledTimes(1);
    expect(run).toMatchObject({
      kind: "test",
      mode: "words-10",
      learn: true,
      info: { tier: "200", punctuation: false, numbers: false, difficulty: "normal", challenge: true },
    });
    expect(named("Take a test of your own")?.getAttribute("href")).toBe("/");
  });

  it("is kind about a race that was lost", () => {
    open(challengeCode(sams(WORDS_TEN, 100)));
    typeKeys(words().join(" "), 200);
    expect(heading()).toBe("Sam wins this one.");
    expect(text()).toContain("You know the text now, so try it again.");
  });

  it("tells of a personal best once the run is saved", async () => {
    saved.mockResolvedValue({ isBest: true, previousBest: undefined } as Completed);
    open(challengeCode(sams(WORDS_TEN, 200)));
    typeKeys(words().join(" "), 100);
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    expect(text()).toContain("Personal best");
  });

  it("starts over with the same text: Try again, the button after the text, and the palette's Restart", () => {
    open(challengeCode(sams(WORDS_TEN, 200)));
    const target = words();
    typeKeys(target.join(" "), 100);
    act(() => named("Try again")!.click());
    expect(words()).toEqual(target);
    expect(host.querySelectorAll(".ty-correct")).toHaveLength(0);
    expect(bar("Sam")).toBe("0");

    typeKeys(target[0], 100);
    act(() => named("Start again")!.click());
    expect(host.querySelectorAll(".ty-correct")).toHaveLength(0);

    typeKeys(target[0], 100);
    act(() => void window.dispatchEvent(new Event(RESTART_EVENT)));
    expect(host.querySelectorAll(".ty-correct")).toHaveLength(0);
    expect(words()).toEqual(target);
  });

  it("sends back the learner's own run on the same text", () => {
    const dialog = HTMLDialogElement.prototype as unknown as { showModal?: () => void };
    dialog.showModal = function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    const challenge = sams(WORDS_TEN, 200);
    open(challengeCode(challenge));
    typeKeys(words().join(" "), 100);
    act(() => named("Send it back")!.click());
    delete dialog.showModal;

    const back = readChallenge(new URL(host.querySelector<HTMLInputElement>("dialog input[readonly]")!.value).hash);
    expect(back).toMatchObject({
      ok: true,
      challenge: { config: challenge.config, seed: challenge.seed, text: challenge.text, wpm: Math.round(saved.mock.calls[0][0].run.stats.wpm), name: "" },
    });
  });

  it("goes by the challenger's difficulty: a run its rule ends is no result", () => {
    open(challengeCode(sams(WORDS_TEN, 200, { difficulty: "master" })));
    expect(useSettings.getState().difficulty).toBe("normal");
    typeKeys("#", 100);
    expect(heading()).toBe("This run ended early.");
    expect(text()).toContain("This run ends at the first wrong key.");
    expect(named("Try again")).toBeDefined();
    expect(named("Send it back")).toBeUndefined();
    expect(saved.mock.calls[0][0]).toMatchObject({ run: { failed: true }, info: { difficulty: "master", challenge: true } });
  });

  it("says when the text has changed since, and lets them race", () => {
    open(challengeCode({ ...sams(WORDS_TEN, 200), text: "1.abc" }));
    expect(text()).toContain("The text has changed a little since Sam typed it. You can still race.");
    expect(words()).toHaveLength(10);
  });

  it("ends a timed race on the clock, against how far the challenger got", () => {
    const challenge = sams({ ...DEFAULT_SETTINGS.test, mode: "time", seconds: 15 }, 200);
    open(challengeCode(challenge));
    typeKeys(words().join(" ").slice(0, 30), 100);
    wait(15_000);
    expect(heading()).toBe("Sam wins this one.");
    expect(saved.mock.calls[0][0]).toMatchObject({ mode: "time-15" });
  });
});

describe("a race on a quote", () => {
  const quote = (quotes as Quote[]).find((q) => q.length === "short")!;
  const config: TestConfig = { ...DEFAULT_SETTINGS.test, mode: "quote" };

  /** Lets the file of quotes arrive. */
  const arrive = async () => {
    expect(text()).toContain("Finding the passage");
    await act(async () => {
      await import("@/content/quotes.json");
      await vi.advanceTimersByTimeAsync(0);
    });
  };

  it("types the same passage and saves it under the passage's length", async () => {
    open(challengeCode(sams(config, 200, { quote })));
    await arrive();
    expect(words().join(" ")).toBe(quote.text.replace(/\s+/g, " "));
    typeKeys(words().join(" "), 100);
    expect(heading()).toBe("You win!");
    expect(saved.mock.calls[0][0]).toMatchObject({
      mode: "quote-short",
      info: { quoteId: quote.id, quoteLength: "short", difficulty: "normal", challenge: true },
    });
  });

  it("says so when the passage is no longer there", async () => {
    open(challengeCode({ ...sams(config, 200, { quote }), quoteId: "a-lost-book-000000" }));
    const before = [...host.querySelectorAll("[role=status]")];
    await arrive();
    // In a region that was there before the message, so that it is read out.
    const region = before.find((el) => host.contains(el) && el.textContent !== "");
    expect(region?.textContent).toContain("This passage is no longer on Typid. Ask your friend for a new challenge.");
    expect(named("Take a test")).toBeDefined();
  });
});
