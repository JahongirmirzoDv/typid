// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster, toast, toastMs } from "./toast";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The longest message the site shows: 24 words, said once when the browser will not store progress. */
const NOT_SAVED =
  "Your progress cannot be saved in this browser right now. Private windows often block this. Open Typid in a normal window to keep it.";

describe("toastMs: how long a message stays", () => {
  it("is four and a half seconds for a short message", () => {
    expect(toastMs("Saved.")).toBe(4500);
    expect(toastMs("Badge earned: Goal met.")).toBe(4500);
    // Ten words: 10 × 450 ms = 4500 ms, the same.
    expect(toastMs("This result could not be saved on this device today.")).toBe(4500);
  });

  it("is 450 ms a word for a longer one, so there is time to read it", () => {
    // Eleven words: 11 × 450 = 4950 ms.
    expect(toastMs("one two three four five six seven eight nine ten eleven")).toBe(4950);
    // 24 words × 450 ms = 10,800 ms.
    expect(NOT_SAVED.split(" ")).toHaveLength(24);
    expect(toastMs(NOT_SAVED)).toBe(10_800);
  });

  it("counts words, not spaces", () => {
    expect(toastMs("")).toBe(4500);
    expect(toastMs(`  ${NOT_SAVED.replaceAll(" ", "  \n ")}  `)).toBe(10_800);
  });
});

describe("Toaster", () => {
  let host: HTMLDivElement;
  let root: Root;
  const shown = () => [...host.querySelectorAll('[aria-live="polite"] > div')].map((message) => message.textContent);
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(<Toaster />));
  });

  afterEach(() => {
    // Let every message still on screen go, so the next test starts with none.
    wait(60_000);
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  it("takes a short message away after four and a half seconds", () => {
    act(() => toast("Badge earned: Goal met.", "success"));
    expect(shown()).toEqual(["Badge earned: Goal met."]);
    wait(4499);
    expect(shown()).toEqual(["Badge earned: Goal met."]);
    wait(1);
    expect(shown()).toEqual([]);
  });

  it("keeps the notice that progress cannot be saved for nearly eleven seconds", () => {
    act(() => toast(NOT_SAVED, "error"));
    // Still there when a short message would be gone, and after ten seconds.
    wait(4500);
    expect(shown()).toEqual([NOT_SAVED]);
    wait(5500);
    expect(shown()).toEqual([NOT_SAVED]);
    // 24 words × 450 ms = 10,800 ms.
    wait(799);
    expect(shown()).toEqual([NOT_SAVED]);
    wait(1);
    expect(shown()).toEqual([]);
  });

  it("times each message by its own length", () => {
    act(() => toast(NOT_SAVED, "error"));
    wait(1000);
    act(() => toast("You reached level 2.", "success"));
    expect(shown()).toEqual([NOT_SAVED, "You reached level 2."]);
    // The short one goes 4.5 s after it came; the long one stays.
    wait(4500);
    expect(shown()).toEqual([NOT_SAVED]);
    wait(5300);
    expect(shown()).toEqual([]);
  });
});
