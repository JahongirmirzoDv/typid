// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FinishedRun } from "@/features/typing";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { StartPage } from "./StartPage";
import { WelcomeCard } from "./WelcomeCard";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The real module opens the browser database; the flow only needs to call it.
const completeRun = vi.fn((_input: unknown) => Promise.resolve({}));
vi.mock("@/features/progress/complete", () => ({ completeRun: (input: unknown) => completeRun(input) }));

// The real test needs a laid-out page and a clock. The flow only needs it to end, be skipped or be left.
let finishWith: FinishedRun;
vi.mock("./Placement", () => ({
  Placement: (props: { seconds: number; onFinish(run: FinishedRun): void; onBack(): void; onSkip(): void }) => (
    <div data-testid="placement" data-seconds={props.seconds}>
      <button onClick={() => props.onFinish(finishWith)}>finish</button>
      <button onClick={props.onSkip}>Skip the test</button>
      <button onClick={props.onBack}>Back</button>
    </div>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
/** What `performance.now()` reads, so a test can let time pass. */
let now = 0;

function run(wpm: number, accuracy: number): FinishedRun {
  const perSecond = [
    { burst: wpm, wpm, errors: 0 },
    { burst: wpm, wpm, errors: 1 },
  ];
  return {
    failed: false,
    record: {} as FinishedRun["record"],
    stats: { wpm, accuracy, perSecond } as FinishedRun["stats"],
  };
}

function mount(node: ReactNode) {
  act(() => root.render(node));
}

/** A key press, sent to whatever has focus. */
function key(k: string, code = "") {
  act(() => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: k, code, bubbles: true, cancelable: true }),
    );
  });
}

function click(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  act(() => (el as HTMLElement).click());
}

const h1 = () => host.querySelector("h1")?.textContent;
const text = () => host.textContent ?? "";
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(label));
const link = (label: string) => [...host.querySelectorAll("a")].find((a) => a.textContent?.includes(label));
const choices = () => [...host.querySelectorAll<HTMLButtonElement>("ol button")];
const placement = () => host.querySelector<HTMLElement>('[data-testid="placement"]');
const saved = () => useProgress.getState();

/** Answers the question and ends the placement test with the given result. */
function takeTest(choice: 1 | 2, wpm: number, accuracy: number) {
  click(choices()[choice]);
  finishWith = run(wpm, accuracy);
  click(button("finish"));
}

beforeEach(() => {
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  push.mockClear();
  completeRun.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Makes the device a phone: a touch screen, and no mouse or trackpad. */
function onPhone() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("coarse"),
    addEventListener() {},
    removeEventListener() {},
  }));
}

describe("the question", () => {
  it("has three answers, each a button with a title and a line", () => {
    mount(<StartPage />);
    expect(h1()).toBe("Where are you starting from?");
    expect(choices().map((b) => b.querySelector("span span")?.textContent)).toEqual([
      "I am new to touch typing",
      "I type, but I look at the keys or use a few fingers",
      "I already touch type",
    ]);
  });

  it("is on the page but out of sight until saved progress has loaded, and keys do nothing", () => {
    useProgress.setState({ hydrated: false });
    mount(<StartPage />);
    expect(h1()).toBe("Where are you starting from?");
    expect(host.firstElementChild?.className).toContain("invisible");
    key("1");
    expect(choices()).not.toContain(document.activeElement);

    act(() => useProgress.setState({ hydrated: true }));
    expect(host.firstElementChild?.className).not.toContain("invisible");
  });

  it("moves to an answer on 1, 2 and 3", () => {
    mount(<StartPage />);
    key("2");
    expect(document.activeElement).toBe(choices()[1]);
    key("3");
    expect(document.activeElement).toBe(choices()[2]);
    key("1");
    expect(document.activeElement).toBe(choices()[0]);
    expect(saved().profile).toBeNull();
  });

  it("goes by the key's place on layouts whose number row types something else", () => {
    mount(<StartPage />);
    key("é", "Digit2");
    expect(document.activeElement).toBe(choices()[1]);
  });

  it("leaves the number keys alone while a modifier is held", () => {
    mount(<StartPage />);
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "2", ctrlKey: true, bubbles: true }));
    });
    expect(choices()).not.toContain(document.activeElement);
  });

  it("confirms the chosen answer on Enter, wherever focus is", () => {
    mount(<StartPage />);
    key("2");
    act(() => (document.activeElement as HTMLElement).blur());
    key("Enter");
    expect(placement()?.dataset.seconds).toBe("30");
  });

  it("does nothing on Enter before an answer is chosen", () => {
    mount(<StartPage />);
    key("Enter");
    expect(h1()).toBe("Where are you starting from?");
    expect(placement()).toBeNull();
  });
});

describe("new to touch typing", () => {
  it("saves the answer and a 20 WPM target, with no test", () => {
    mount(<StartPage />);
    key("1");
    click(document.activeElement);

    expect(saved().profile).toBe("new");
    expect(saved().placementWpm).toBeNull();
    expect(typeof saved().onboardedAt).toBe("number");
    expect(useSettings.getState().targetWpm).toBe(20);
    expect(completeRun).not.toHaveBeenCalled();
  });

  it("welcomes them and offers lesson 1", () => {
    mount(<StartPage />);
    click(choices()[0]);

    expect(h1()).toBe("Welcome to Typid");
    expect(document.activeElement).toBe(host.querySelector("h1"));
    for (const fact of ["A course, step by step", "10 to 15 minutes a day", "Nothing is locked", "Saved in this browser"]) {
      expect(text()).toContain(fact);
    }
    expect(link("Start lesson 1")?.getAttribute("href")).toBe("/learn/keyboard-tour/");
  });

  it("starts lesson 1 on Enter, once the screen has been up for a moment", () => {
    mount(<StartPage />);
    click(choices()[0]);
    key("Enter");
    expect(push).not.toHaveBeenCalled();

    now += 1000;
    key("Enter");
    expect(push).toHaveBeenCalledWith("/learn/keyboard-tour/");
  });
});

describe("typing already, but not by touch", () => {
  it("takes a 30-second test and saves nothing until it is done", () => {
    mount(<StartPage />);
    click(choices()[1]);
    expect(placement()?.dataset.seconds).toBe("30");
    expect(saved().profile).toBeNull();
  });

  it("saves the baseline, sets the target and records the run once", () => {
    mount(<StartPage />);
    takeTest(1, 41.6, 93.2);

    expect(saved().profile).toBe("relearner");
    expect(saved().placementWpm).toBe(42); // 41.6 rounded
    expect(useSettings.getState().targetWpm).toBe(25); // 60% of 42 = 25.2 -> 25
    expect(completeRun).toHaveBeenCalledTimes(1);
    expect(completeRun.mock.calls[0][0]).toMatchObject({ kind: "test", mode: "placement-30", run: finishWith });
  });

  it("shows the baseline and the honest note, then a button that names the unit it opens", () => {
    mount(<StartPage />);
    takeTest(1, 41.6, 93.2);

    expect(h1()).toBe("Your baseline is saved");
    expect(text()).toContain("93%");
    expect(text()).toContain("slower for a week or two");
    expect(text()).toContain("Your baseline of 42 wpm is saved, so you can watch yourself pass it.");
    expect(text()).toContain("Aim for 25 wpm");
    // The page it opens is headed "Unit 2 · Home position and bumps", so "lesson 1" would be the wrong name.
    expect(text()).not.toContain("lesson 1");
    expect(link("Start with Home position and bumps")?.getAttribute("href")).toBe("/learn/keyboard-home-position/");
  });

  it("offers the test again, and a new result replaces the baseline", () => {
    mount(<StartPage />);
    takeTest(1, 40, 95);
    click(button("Take the test again"));
    expect(placement()?.dataset.seconds).toBe("30");

    finishWith = run(50, 95);
    click(button("finish"));
    expect(saved().placementWpm).toBe(50);
    expect(useSettings.getState().targetWpm).toBe(30); // 60% of 50
    expect(completeRun).toHaveBeenCalledTimes(2);
  });

  it("can skip the test and still start", () => {
    mount(<StartPage />);
    click(choices()[1]);
    click(button("Skip the test"));

    expect(saved().profile).toBe("relearner");
    expect(saved().placementWpm).toBeNull();
    expect(useSettings.getState().targetWpm).toBe(20);
    expect(completeRun).not.toHaveBeenCalled();
    expect(text()).toContain("You skipped the test");
    expect(text()).not.toContain("lesson 1");
    expect(link("Start with Home position and bumps")?.getAttribute("href")).toBe("/learn/keyboard-home-position/");
  });

  it("goes back to the question from the test", () => {
    mount(<StartPage />);
    click(choices()[1]);
    click(button("Back"));
    expect(h1()).toBe("Where are you starting from?");
    expect(saved().profile).toBeNull();
  });
});

describe("already touch typing", () => {
  it("takes a 60-second test, stored apart from the 30-second one", () => {
    mount(<StartPage />);
    click(choices()[2]);
    expect(placement()?.dataset.seconds).toBe("60");

    finishWith = run(52, 96);
    click(button("finish"));
    expect(saved().profile).toBe("experienced");
    expect(saved().placementWpm).toBe(52);
    expect(useSettings.getState().targetWpm).toBe(65); // 52 + 10 = 62 -> 65
    expect(completeRun.mock.calls[0][0]).toMatchObject({ kind: "test", mode: "placement-60" });
  });

  it("recommends the fluency stage above 45 WPM, with a target and the other places to go", () => {
    mount(<StartPage />);
    takeTest(2, 52, 96);

    expect(h1()).toBe("Here is where to start");
    expect(text()).toContain("Start at Fluency");
    expect(text()).toContain("Aim for 65 wpm next.");
    expect(link("Start Fluency")?.getAttribute("href")).toBe("/learn/fluency-top-100/");
    expect(link("Smart trainer")?.getAttribute("href")).toBe("/trainer/");
    expect(link("Practice hub")?.getAttribute("href")).toBe("/practice/");
    expect(link("Tests")?.getAttribute("href")).toBe("/");
  });

  it("recommends the capitals stage from 25 to 45 WPM", () => {
    mount(<StartPage />);
    takeTest(2, 30, 95);
    expect(text()).toContain("Start at Capitals and punctuation");
    expect(link("Start Capitals and punctuation")?.getAttribute("href")).toBe("/learn/caps-left-shift/");
  });

  it("recommends the letters when the test was slow or untidy", () => {
    mount(<StartPage />);
    takeTest(2, 70, 85);
    expect(text()).toContain("Start with the home row");
    expect(link("Start with F and J")?.getAttribute("href")).toBe("/learn/home-fj/");
  });

  it("sends a fast, clean typist straight to the trainer, listed once", () => {
    mount(<StartPage />);
    takeTest(2, 84, 97.5);
    expect(text()).toContain("Go straight to the trainer and tests");
    expect(link("Open the smart trainer")?.getAttribute("href")).toBe("/trainer/");
    expect(host.querySelectorAll('a[href="/trainer/"]')).toHaveLength(1);
    expect(link("Practice hub")).toBeTruthy();
    expect(link("Tests")).toBeTruthy();

    now += 1000;
    key("Enter");
    expect(push).toHaveBeenCalledWith("/trainer/");
  });
});

describe("someone who has already answered", () => {
  const unit: UnitProgress = { stars: 2, checkPassed: true, bestAccuracy: 97, bestWpm: 31, attempts: 3, completedAt: 5 };
  const earlier = {
    profile: "relearner" as const,
    placementWpm: 38,
    onboardedAt: new Date(2026, 2, 5, 12).getTime(),
    units: { "home-fj": unit },
    lessons: { "home-fj.1": { done: true, accuracy: 97, wpm: 31, at: 5 } },
    xp: 420,
    badges: { "first-steps": 5 },
    streak: { current: 4, best: 9, lastDay: "2026-03-05", freezes: 1 },
  };

  it("sees their choice with their baseline, and no question", () => {
    useProgress.setState(earlier);
    mount(<StartPage />);

    expect(h1()).toBe("Your starting point");
    expect(text()).toContain("I type, but I look at the keys or use a few fingers");
    expect(text()).toContain("38wpm");
    expect(text()).toContain("5 March 2026");
    expect(choices()).toHaveLength(0);
    expect(button("Change")).toBeTruthy();
  });

  it("says so when no baseline was measured", () => {
    useProgress.setState({ profile: "new", onboardedAt: 5 });
    mount(<StartPage />);
    expect(text()).toContain("Not measured");
  });

  it("can open the question again, marked with the current answer, and back out", () => {
    useProgress.setState(earlier);
    mount(<StartPage />);
    click(button("Change"));

    expect(h1()).toBe("Where are you starting from?");
    expect(host.querySelector('[aria-current="true"]')).toBe(choices()[1]);
    expect(choices()[1].textContent).toContain("Your choice now");

    click(button("Keep my choice"));
    expect(h1()).toBe("Your starting point");
    expect(saved().profile).toBe("relearner");
    expect(saved().onboardedAt).toBe(earlier.onboardedAt);
  });

  it("keeps every bit of progress when the answer changes", () => {
    useProgress.setState(earlier);
    mount(<StartPage />);
    click(button("Change"));
    click(choices()[0]);

    const after = saved();
    expect(after.profile).toBe("new");
    expect(after.units).toEqual(earlier.units);
    expect(after.lessons).toEqual(earlier.lessons);
    expect(after.xp).toBe(420);
    expect(after.badges).toEqual(earlier.badges);
    expect(after.streak).toEqual(earlier.streak);
    // The baseline measured earlier stays too.
    expect(after.placementWpm).toBe(38);
  });

  it("keeps the earlier baseline when the new test is skipped", () => {
    useProgress.setState(earlier);
    mount(<StartPage />);
    click(button("Change"));
    click(choices()[2]);
    click(button("Skip the test"));

    expect(saved().profile).toBe("experienced");
    expect(saved().placementWpm).toBe(38);
    expect(saved().units).toEqual(earlier.units);
    expect(completeRun).not.toHaveBeenCalled();
  });
});

describe("the way back in", () => {
  it("leads someone who was here before to their backup and their sync code", () => {
    mount(<StartPage />);
    const back = link("Bring your progress back");
    expect(back?.parentElement?.textContent).toBe("Been here before? Bring your progress back.");
    expect(back?.getAttribute("href")).toBe("/settings/#settings-data");
  });

  it("is not offered to someone whose progress is here", () => {
    useProgress.setState({ profile: "new" });
    mount(<StartPage />);
    expect(link("Bring your progress back")).toBeUndefined();
    click(button("Change"));
    expect(h1()).toBe("Where are you starting from?");
    expect(link("Bring your progress back")).toBeUndefined();
  });
});

describe("on a phone with no keyboard", () => {
  const NEEDS = "The lessons need a real keyboard. Open them on a computer.";

  it("tells a beginner what the lessons need, and leaves the way in open", () => {
    onPhone();
    mount(<StartPage />);
    expect(text()).not.toContain(NEEDS);
    click(choices()[0]);
    expect(h1()).toBe("Welcome to Typid");
    expect(text()).toContain(NEEDS);
    expect(link("Start")?.getAttribute("href")).toBe("/learn/keyboard-tour/");
  });

  it("sends the first lesson to the computer", async () => {
    onPhone();
    const share = vi.fn((_data: ShareData) => Promise.resolve());
    vi.stubGlobal("navigator", { share });
    mount(<StartPage />);
    click(choices()[0]);
    await act(async () => button("Send me the link")!.click());
    expect(share).toHaveBeenCalledWith({ title: "Typid", url: "http://localhost:3000/learn/keyboard-tour/" });
  });

  it("says nothing of it on a computer", () => {
    mount(<StartPage />);
    click(choices()[0]);
    expect(h1()).toBe("Welcome to Typid");
    expect(text()).not.toContain(NEEDS);
  });
});

describe("WelcomeCard", () => {
  it("invites a visitor with no profile to /start/", () => {
    mount(<WelcomeCard />);
    const a = host.querySelector("a");
    expect(a?.getAttribute("href")).toBe("/start/");
    expect(a?.textContent).toBe("New here? Tell us where you are starting from");
  });

  it("says on a phone what the lessons need", () => {
    onPhone();
    mount(<WelcomeCard />);
    expect(link("New here?")?.getAttribute("href")).toBe("/start/");
    expect(text()).toContain("The lessons need a real keyboard. Open them on a computer.");
  });

  it("shows nothing once a profile is set", () => {
    onPhone();
    useProgress.setState({ profile: "experienced" });
    mount(<WelcomeCard />);
    expect(host.innerHTML).toBe("");
  });

  it("shows nothing until saved progress has loaded", () => {
    useProgress.setState({ hydrated: false });
    mount(<WelcomeCard />);
    expect(host.innerHTML).toBe("");
  });
});
