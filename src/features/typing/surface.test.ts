// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TypingSession } from "@/engine/session";
import type { Token } from "@/engine/types";
import { TypingSurface, type SurfaceOptions } from "./surface";

/**
 * jsdom lays nothing out, so these tests supply the geometry a browser would:
 * one word per row, rows ROW pixels apart, and the whole-pixel rounding that
 * `offsetTop` and `offsetHeight` apply to it.
 */
const ROW = 44.75; // 1.6 × a 27.97px font; a default-size row is 44.8px in a browser
const OPTIONS: SurfaceOptions = { lines: 3, blind: false, caret: "line" };

/** How far along its row each letter starts; a font change moves this. */
let letterWidth = 10;
let observed: Element[] = [];
let resized: (() => void) | null = null;

class FakeResizeObserver {
  constructor(callback: () => void) {
    resized = callback;
  }
  observe(el: Element): void {
    observed.push(el);
  }
  unobserve(): void {}
  disconnect(): void {}
}

const isWord = (el: Element) => el.classList.contains("ty-word");
const rowOf = (el: Element) => [...el.parentElement!.querySelectorAll(".ty-word")].indexOf(el);

beforeEach(() => {
  letterWidth = 10;
  observed = [];
  resized = null;
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return isWord(this) ? Math.round(ROW) : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return isWord(this) ? Math.round(rowOf(this) * ROW) : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    const word = this.parentElement;
    return word && isWord(word) ? [...word.children].indexOf(this) * letterWidth : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.parentElement && isWord(this.parentElement) ? letterWidth : 0;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const height = isWord(this) || (this.parentElement && isWord(this.parentElement)) ? ROW : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: height, width: 0, height, toJSON: () => ({}) };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function build(words: number) {
  const tokens: Token[] = Array.from({ length: words }, () => ({ text: "ab", sep: "\n" as const }));
  const session = new TypingSession(tokens);
  const mount = document.createElement("div");
  document.body.append(mount);
  const surface = new TypingSurface(mount, session, OPTIONS);
  return {
    session,
    surface,
    view: mount.querySelector<HTMLElement>(".ty-view")!,
    wordsEl: mount.querySelector<HTMLElement>(".ty-words")!,
    caret: mount.querySelector<HTMLElement>(".ty-caret")!,
    firstWord: mount.querySelector<HTMLElement>(".ty-word")!,
    mount,
  };
}

describe("TypingSurface rows", () => {
  it("makes the view exactly as tall as its rows, fractions of a pixel included", () => {
    const { view } = build(4);
    // 3 rows × 44.75px = 134.25px; a whole-pixel 45px row would give 135px and show a sliver of row four.
    expect(view.style.height).toBe("134.25px");
  });

  it("keeps the row being typed on the second row all the way down a long text", () => {
    const { session, surface, wordsEl } = build(130);
    let t = 0;
    for (let row = 1; row < 130; row++) {
      // Finish the word on the row above; the caret moves to the start of this row.
      for (const ch of "ab\n") surface.update(session.input(ch, (t += 100)));
      expect(session.wordIndex).toBe(row);
      // Row `row` on the second visible row means (row - 1) rows scrolled away:
      // row 2 → -44.75px, row 120 → 119 × 44.75 = -5325.25px.
      const scrolled = row === 1 ? "" : `translateY(${-(row - 1) * ROW}px)`;
      expect(wordsEl.style.transform, `row ${row}`).toBe(scrolled);
    }
  });
});

describe("TypingSurface after a font change", () => {
  it("watches the first word, whose size changes whenever the font does", () => {
    const { mount, firstWord } = build(4);
    expect(observed).toContain(mount);
    expect(observed).toContain(firstWord);
  });

  it("puts the caret back on the next letter when the first word changes size", () => {
    const { session, surface, caret } = build(4);
    surface.update(session.input("a", 100));
    // One letter typed, letters 10px wide: the caret sits at 10px.
    expect(caret.style.transform).toContain("translate3d(10px, 0px,");

    // A wider font arrives: every letter is now 14px wide.
    letterWidth = 14;
    resized!();

    expect(caret.style.transform).toContain("translate3d(14px, 0px,");
  });

  it("does not cut the caret's glide short when a resize leaves it where it was", () => {
    const { session, surface, caret } = build(4);
    surface.update(session.input("a", 100));
    const transitions: string[] = [];
    const style = caret.style;
    const real = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(style), "transition");
    Object.defineProperty(style, "transition", {
      configurable: true,
      get: () => real?.get?.call(style) ?? "",
      set: (value: string) => {
        transitions.push(value);
        real?.set?.call(style, value);
      },
    });

    // Extra letters typed into the first word make it wider; nothing else moved.
    resized!();

    expect(transitions).toEqual([]);
    expect(caret.style.transform).toContain("translate3d(10px, 0px,");
  });
});
