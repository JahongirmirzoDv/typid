// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoBeat } from "@/content/vim/types";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { VimBox, VimFreeBox, VimKeys, VimPlayer, VimStill } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  useSettings.setState({ ...DEFAULT_SETTINGS });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const show = (node: ReactNode) => act(() => root.render(node));
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const click = (name: string) => act(() => button(name)!.click());
const caps = () => [...host.querySelectorAll<HTMLElement>("kbd[data-turn]")].map((k) => `${k.textContent}:${k.dataset.turn}`);

describe("VimKeys", () => {
  it("puts typed text on one wide cap", () => {
    show(<VimKeys keys="ciwFriday<Esc>" />);
    expect(caps()).toEqual(["c:plain", "i:plain", "w:plain", "Friday:plain", "Esc:plain"]);
    expect(host.querySelector(".sr-only")?.textContent).toContain("Friday");
  });
  it("lights the next one, also inside a text", () => {
    show(<VimKeys keys="ciwFriday<Esc>" next={5} />);
    expect(caps()).toEqual(["c:done", "i:done", "w:done", "Friday:next", "Esc:later"]);
    expect(host.querySelector(".underline")?.textContent).toBe("i");
  });
  it("can begin in Insert mode", () => {
    show(<VimKeys keys="old<Esc>" from="insert" />);
    expect(caps()).toEqual(["old:plain", "Esc:plain"]);
  });
});

describe("VimStill", () => {
  it("is in the page before any script runs, and can be read", () => {
    const html = renderToString(<VimStill text={"one ▮two\nthree"} label="The goal" />);
    host.innerHTML = html;
    expect(host.querySelector("figcaption")?.textContent).toBe("The goal");
    expect(host.querySelector(".vb-block")?.textContent).toBe("t");
    expect(host.querySelector(".sr-only")?.textContent).toContain("three");
    expect(host.querySelector(".vb-still")?.getAttribute("aria-hidden")).toBe("true");
    host.replaceChildren();
  });
  it("marks what differs from another text", () => {
    show(<VimStill text={"one six\nthree"} against={"one two\nthree"} />);
    expect([...host.querySelectorAll(".vb-change")].map((el) => el.textContent)).toEqual(["six"]);
    expect(host.querySelectorAll(".vb-right")).toHaveLength(1);
  });
  it("shows a selection", () => {
    show(<VimStill text={"o▯ne tw▮o"} mode="visual" />);
    expect([...host.querySelectorAll(".vb-select")].map((el) => el.textContent).join("")).toBe("ne two");
  });
});

const BEATS: DemoBeat[] = [
  { keys: "x", say: "x takes one letter away." },
  { keys: "ihi<Esc>", say: "Now type." },
];
const text = () => [...host.querySelectorAll(".vb-code")].map((el) => el.textContent);
const caption = () => host.querySelector("p[aria-live]")?.textContent;

describe("VimPlayer", () => {
  it("plays beat after beat and says when it is over, once", () => {
    const onEnd = vi.fn();
    show(<VimPlayer start="▮abc" beats={BEATS} autoPlay onEnd={onEnd} />);
    expect(text()).toEqual(["abc"]);
    act(() => void vi.advanceTimersByTime(1000));
    expect(caption()).toBe(BEATS[0].say);
    for (let i = 0; i < 40; i++) act(() => void vi.advanceTimersByTime(500));
    expect(text()).toEqual(["hibc"]);
    expect(caption()).toBe(BEATS[1].say);
    expect(onEnd).toHaveBeenCalledTimes(1);
    click("Again");
    expect(text()).toEqual(["abc"]);
    for (let i = 0; i < 40; i++) act(() => void vi.advanceTimersByTime(500));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("moves the page once, when its sentence would play out of sight", () => {
    const scrolled = vi.fn();
    vi.stubGlobal("scrollBy", scrolled);
    vi.stubGlobal("innerHeight", 800);
    // The player begins at 300. Its sentence ends at 900, and its buttons at 960.
    const rects = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const [top, bottom] = this.matches("[data-see]") ? [840, 900] : this.matches(".vb") ? [300, 780] : this.matches(".vb-status") ? [700, 780] : this.matches(".vb-block") ? [320, 340] : [300, 960];
      return { top, bottom, height: bottom - top } as DOMRect;
    });
    show(<VimPlayer start="▮abc" beats={BEATS} autoPlay />);
    // 960 + 16 - 800 = 176 shows the buttons too: no title stands over it.
    expect(scrolled.mock.calls).toEqual([[0, 176]]);
    for (let i = 0; i < 40; i++) act(() => void vi.advanceTimersByTime(500));
    expect(scrolled).toHaveBeenCalledTimes(1);
    rects.mockRestore();
  });

  it("draws a long text smaller, as the box does", () => {
    show(<VimPlayer start={Array.from({ length: 14 }, (_, i) => `line ${i}`).join("\n")} beats={BEATS} />);
    expect(host.querySelector<HTMLElement>(".vb")!.dataset.small).toBe("alone");
  });

  it("waits to be asked, and pauses", () => {
    show(<VimPlayer start="▮abc" beats={BEATS} />);
    act(() => void vi.advanceTimersByTime(5000));
    expect(caption()).toContain("before the first key");
    click("Play");
    act(() => void vi.advanceTimersByTime(1000));
    click("Pause");
    act(() => void vi.advanceTimersByTime(9000));
    expect(caption()).toBe(BEATS[0].say);
  });

  it("goes one step on and back", () => {
    show(<VimPlayer start="▮abc" beats={BEATS} />);
    click("One step forward");
    expect(text()).toEqual(["bc"]);
    click("One step forward");
    expect(text()).toEqual(["hibc"]);
    expect(button("One step forward")!.disabled).toBe(true);
    click("One step back");
    expect(text()).toEqual(["bc"]);
  });

  it("only steps when less motion is asked for", () => {
    useSettings.setState({ motion: "reduce" });
    show(<VimPlayer start="▮abc" beats={BEATS} autoPlay />);
    act(() => void vi.advanceTimersByTime(9000));
    expect(text()).toEqual(["abc"]);
    expect(button("Play")).toBeUndefined();
    click("One step forward");
    expect(text()).toEqual(["bc"]);
  });
});

describe("on a touch screen", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("coarse"), addEventListener() {}, removeEventListener() {} }));
  });

  it("has the keys that a phone does not, and says that a real keyboard is better", () => {
    const onKey = vi.fn();
    show(<VimFreeBox start={"▮one"} autoFocus onKey={onKey} />);
    // The keyboard of the phone would cover the page.
    expect(document.activeElement).toBe(document.body);
    expect(host.textContent).toContain("real keyboard");
    click("Colon");
    expect(onKey).toHaveBeenLastCalledWith(":", expect.anything(), expect.anything());
    click("Esc");
    expect(onKey).toHaveBeenLastCalledWith("<Esc>", expect.anything(), expect.anything());
    expect(document.activeElement).toBe(host.querySelector("textarea"));
  });

  it("shows the keys above the text, where the keyboard of the phone does not cover them", () => {
    const task = { say: "Change it.", start: "o▮ne", goal: "two", best: "ciwtwo<Esc>", skills: ["change-word"] };
    show(<VimBox task={task} hint="guided" onTry={() => {}} onNext={() => {}} />);
    const cap = host.querySelector("kbd[data-turn]")!;
    expect(cap.compareDocumentPosition(host.querySelector("textarea")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("holds Ctrl for one letter", () => {
    const onKey = vi.fn();
    show(<VimFreeBox start={"▮one"} onKey={onKey} />);
    click("Ctrl");
    expect(button("Ctrl")!.getAttribute("aria-pressed")).toBe("true");
    const field = host.querySelector("textarea")!;
    const letter = () => new InputEvent("beforeinput", { inputType: "insertText", data: "r", bubbles: true, cancelable: true });
    act(() => void field.dispatchEvent(letter()));
    expect(onKey).toHaveBeenLastCalledWith("<C-r>", expect.anything(), expect.anything());
    expect(button("Ctrl")!.getAttribute("aria-pressed")).toBe("false");
    act(() => void field.dispatchEvent(letter()));
    expect(onKey).toHaveBeenLastCalledWith("r", expect.anything(), expect.anything());
  });
});
