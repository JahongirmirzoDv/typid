// @vitest-environment jsdom
import { Suspense, act, createRef, lazy, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Keystroke } from "@/features/typing";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import type { TestKeyboardHandle } from "./TestKeyboard";

// The keyboard picture, reduced to what the test keyboard tells it: the keys to light and the key just pressed.
vi.mock("@/features/learn/visuals", () => ({
  KeyboardVisual: ({ next, pressed }: { next: string[]; pressed: { code: string; at: number } | null }) => (
    <div data-testid="keyboard" data-next={next.join(" ")} data-pressed={pressed ? `${pressed.code}#${pressed.at}` : ""} />
  ),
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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const picture = () => host.querySelector<HTMLElement>("[data-testid=keyboard]")!;

/** What the typing area reports when `typed` was pressed, was right, and `next` is wanted now. */
function stroke(typed: string, code: string, next: string): Keystroke {
  return { typed, expected: typed, correct: true, blocked: false, next, meta: { code } };
}

async function show(showNext: boolean) {
  const { TestKeyboard } = await import("./TestKeyboard");
  const ref = createRef<TestKeyboardHandle>();
  await act(async () => {
    root.render(<TestKeyboard ref={ref} first="t" showNext={showNext} />);
  });
  // Let the picture's own file arrive.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return ref.current!;
}

describe("TestKeyboard next key", () => {
  it("lights the first key of the text, then the key after each keystroke", async () => {
    const keyboard = await show(true);
    expect(picture().dataset.next).toBe("KeyT");
    act(() => keyboard.key(stroke("t", "KeyT", "h")));
    expect(picture().dataset.next).toBe("KeyH");
  });

  it("lights the erased letter's key again after Backspace", async () => {
    const keyboard = await show(true);
    // "t" is typed, so "h" is wanted. Backspace takes the "t" away: "t" is wanted again.
    act(() => keyboard.key(stroke("t", "KeyT", "h")));
    act(() => keyboard.next("t"));
    expect(picture().dataset.next).toBe("KeyT");
  });

  it("does not flash the last key again when a letter is erased", async () => {
    const keyboard = await show(true);
    act(() => keyboard.key(stroke("t", "KeyT", "h")));
    expect(picture().dataset.pressed).toBe("KeyT#1");
    act(() => keyboard.next("t"));
    // The same press as before: a new one would count on to 2 and replay the flash.
    expect(picture().dataset.pressed).toBe("KeyT#1");
  });

  it("lights both keys of a capital that is wanted again", async () => {
    const keyboard = await show(true);
    act(() => keyboard.key(stroke("T", "KeyT", "h")));
    act(() => keyboard.next("T"));
    // T is a left-hand key, so the right Shift goes with it.
    expect(picture().dataset.next).toBe("KeyT ShiftRight");
  });

  it("lights the left Shift for ^ when the right index finger presses 6", async () => {
    const keyboard = await show(true);
    act(() => keyboard.key(stroke("t", "KeyT", "^")));
    expect(picture().dataset.next).toBe("Digit6 ShiftLeft");
  });

  it("lights the right Shift for ^ when the left index finger presses 6", async () => {
    useSettings.setState({ sixFinger: "left" });
    const keyboard = await show(true);
    act(() => keyboard.key(stroke("t", "KeyT", "^")));
    // 6 is a left-hand key for this learner, so the right Shift goes with it.
    expect(picture().dataset.next).toBe("Digit6 ShiftRight");
    // Every other key is lit as for anyone else: & is above 7, on the right hand.
    act(() => keyboard.key(stroke("^", "Digit6", "&")));
    expect(picture().dataset.next).toBe("Digit7 ShiftLeft");
  });

  it("lights nothing after Backspace when the next key is not shown", async () => {
    const keyboard = await show(false);
    act(() => keyboard.key(stroke("t", "KeyT", "h")));
    act(() => keyboard.next("t"));
    expect(picture().dataset.next).toBe("");
  });
});
