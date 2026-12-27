// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUi } from "@/store/ui";
import { ZenArea } from "./ZenArea";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onFinish = vi.fn();
const onRestart = vi.fn();

const box = () => host.querySelector("textarea") as HTMLTextAreaElement;

/** Types into the box the way a browser reports it: the new text, then an input event. */
function typeText(text: string) {
  act(() => {
    box().value = text;
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** What Tab reaches next from the text box: the first control after it that can take focus. */
function afterTab(): HTMLElement {
  const stops = [...host.querySelectorAll<HTMLElement>("textarea, button:not([disabled]), a[href]")];
  return stops[stops.indexOf(box()) + 1];
}

beforeEach(() => {
  onFinish.mockClear();
  onRestart.mockClear();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<ZenArea onFinish={onFinish} onRestart={onRestart} showWpm />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("ZenArea", () => {
  it("restarts on Tab then Enter, like every other mode, once something is typed", () => {
    typeText("abc");
    const next = afterTab();
    expect(next.textContent).toContain("Start again");
    // Enter on the button Tab landed on presses it.
    act(() => next.click());
    expect(onRestart).toHaveBeenCalledTimes(1);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("still finishes on Shift and Enter, and from its own button", () => {
    typeText("abc");
    act(() => {
      box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onRestart).not.toHaveBeenCalled();

    const finish = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Finish"));
    expect(finish).toBeDefined();
  });
});

describe("ZenArea: busy hands", () => {
  const busy = () => useUi.getState().handsOn;

  it("are reported from the first key, and not two seconds after the last", () => {
    vi.useFakeTimers();
    act(() => root.render(<ZenArea onFinish={onFinish} onRestart={onRestart} showWpm />));
    expect(busy()).toBe(false);
    typeText("a");
    expect(busy()).toBe(true);
    act(() => void vi.advanceTimersByTime(1500));
    expect(busy()).toBe(true);
    act(() => void vi.advanceTimersByTime(1000));
    expect(busy()).toBe(false);
    typeText("ab");
    expect(busy()).toBe(true);
    act(() => box().dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    expect(busy()).toBe(false);
    vi.useRealTimers();
  });

  it("are free when the run is finished or left", () => {
    act(() => root.render(<ZenArea onFinish={onFinish} onRestart={onRestart} showWpm />));
    typeText("a");
    act(() => root.render(null));
    expect(busy()).toBe(false);
  });
});
