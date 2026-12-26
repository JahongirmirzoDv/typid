// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { Suspense, act, lazy, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLayout } from "@/content/layouts";
import { completeRun } from "@/features/progress/complete";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { nextKeyCodes } from "./nextKeys";

// The keyboard picture, reduced to the keys the page tells it to light.
vi.mock("@/features/learn/visuals", () => ({
  KeyboardVisual: ({ next }: { next: string[] }) => <div data-testid="keyboard" data-next={next.join(" ")} />,
}));

// `next/dynamic` is React.lazy inside a Suspense boundary (see the lazy-loading guide in Next's docs).
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<ComponentType<object>>, options: { loading?: () => ReactNode }) => {
    const Lazy = lazy(() => loader().then((component) => ({ default: component })));
    return function Dynamic(props: object) {
      return (
        <Suspense fallback={options.loading?.() ?? null}>
          <Lazy {...props} />
        </Suspense>
      );
    };
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The saved settings are read by the site's shell, which is not on this page.
vi.mock("./useTestData", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./useTestData")>()),
  useSettingsReady: () => true,
}));

// The result screen is not under test, and nothing is stored: only what the page asks to be recorded.
vi.mock("./Result", () => ({ Result: () => <div data-testid="result" /> }));
vi.mock("@/features/progress/complete", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/progress/complete")>()),
  completeRun: vi.fn(() => new Promise(() => undefined)),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const saved = vi.mocked(completeRun);

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  act(() => useSettings.getState().setTest(DEFAULT_SETTINGS.test));
  saved.mockClear();
});

const lit = () => host.querySelector<HTMLElement>("[data-testid=keyboard]")?.dataset.next;
const field = () => host.querySelector<HTMLTextAreaElement>(".ty textarea")!;

function send(inputType: string, data?: string): void {
  act(() => {
    field().dispatchEvent(new InputEvent("beforeinput", { inputType, data, bubbles: true, cancelable: true }));
  });
}

async function showPage(testKeyboard: "off" | "on" | "next") {
  act(() => useSettings.setState({ testKeyboard }));
  const { TestPage } = await import("./TestPage");
  await act(async () => {
    root.render(<TestPage />);
  });
  // Let the keyboard picture's own file arrive.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

describe("TestPage on-screen keyboard", () => {
  it("lights the erased letter's key again after Backspace", async () => {
    await showPage("next");
    const layout = getLayout(useSettings.getState().layout);
    const codes = (ch: string) => nextKeyCodes(layout, ch).join(" ");
    const word = host.querySelector(".ty-word")!.textContent!;
    expect(lit()).toBe(codes(word[0]));

    // Type up to the first letter that is followed by a different key (a space, at the latest).
    const after = (k: number) => word[k + 1] ?? " ";
    let k = 0;
    while (word[k] === after(k)) k++;
    for (const ch of word.slice(0, k + 1)) send("insertText", ch);
    expect(lit()).toBe(codes(after(k)));

    send("deleteContentBackward");

    // The letter is gone, so its key is the one to press.
    expect(lit()).toBe(codes(word[k]));
    expect(lit()).not.toBe(codes(after(k)));
  });

  it("types and erases as usual with the keyboard off", async () => {
    await showPage("off");
    const word = host.querySelector(".ty-word")!.textContent!;
    send("insertText", word[0]);
    expect(host.querySelectorAll(".ty-correct").length).toBe(1);
    send("deleteContentBackward");
    expect(host.querySelectorAll(".ty-correct").length).toBe(0);
    expect(lit()).toBeUndefined();
  });
});

describe("TestPage: recording a finished test", () => {
  it("keeps numbers out of My missed words and words in", async () => {
    act(() => useSettings.getState().setTest({ mode: "words", words: 10, numbers: true, punctuation: true }));
    await showPage("off");
    const words = [...host.querySelectorAll(".ty-word")].map((word) => word.textContent!);
    expect(words.length).toBe(10);
    for (const ch of words.join(" ")) send("insertText", ch);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(saved).toHaveBeenCalledTimes(1);
    const counted = saved.mock.calls[0][0].missedWords;
    expect(typeof counted).toBe("function");
    const counts = counted as (word: string) => boolean;
    // A number is not a word to practise; a word keeps counting, with a mark on it or a capital.
    expect(["3481", "4", "9"].map(counts)).toEqual([false, false, false]);
    expect(["day", "day.", "Day,", "isn't"].map(counts)).toEqual([true, true, true, true]);
  });
});
