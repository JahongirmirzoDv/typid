// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TypingSession } from "@/engine/session";
import type { Token } from "@/engine/types";
import { TypingSurface, type SurfaceOptions } from "./surface";

/**
 * jsdom lays nothing out, so these tests supply the geometry a browser would:
 * one word per row, rows ROW pixels apart, and the whole-pixel rounding that
 * `offsetTop` and `offsetHeight` apply to it. A word with more letters than fit
 * on a row carries on along the next row, as `.ty-word` does in the browser.
 */
const ROW = 44.75; // 1.6 × a 27.97px font; a default-size row is 44.8px in a browser
const OPTIONS: SurfaceOptions = { lines: 3, blind: false, caret: "line" };

/** How far along its row each letter starts; a font change moves this. */
let letterWidth = 10;
/** How many letters fit on a row; a narrow screen makes this small. */
let perRow = Infinity;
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
const isLetter = (el: Element) => el.parentElement !== null && isWord(el.parentElement);
/** How many rows a word takes. */
const rowsIn = (word: Element) => Math.max(1, Math.ceil(word.children.length / perRow));
/** The row a word starts on: every word before it starts a row of its own. */
const rowOf = (word: Element) => {
  let row = 0;
  for (const w of word.parentElement!.querySelectorAll(".ty-word")) {
    if (w === word) break;
    row += rowsIn(w);
  }
  return row;
};
/** Where a letter comes in its word. */
const placeIn = (letter: Element) => [...letter.parentElement!.children].indexOf(letter);

beforeEach(() => {
  letterWidth = 10;
  perRow = Infinity;
  observed = [];
  resized = null;
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return isWord(this) ? Math.round(rowsIn(this) * ROW) : isLetter(this) ? Math.round(ROW) : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    if (isWord(this)) return Math.round(rowOf(this) * ROW);
    if (isLetter(this)) return Math.round((rowOf(this.parentElement!) + Math.floor(placeIn(this) / perRow)) * ROW);
    return 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
    return isLetter(this) ? (placeIn(this) % perRow) * letterWidth : 0;
  });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return isLetter(this) ? letterWidth : 0;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const height = isWord(this) ? rowsIn(this) * ROW : isLetter(this) ? ROW : 0;
    return { x: 0, y: 0, left: 0, top: 0, right: 0, bottom: height, width: 0, height, toJSON: () => ({}) };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function show(tokens: Token[]) {
  const session = new TypingSession(tokens);
  const mount = document.createElement("div");
  document.body.append(mount);
  const surface = new TypingSurface(mount, session, OPTIONS);
  let t = 0;
  return {
    session,
    surface,
    /** Types the characters one at a time, as keystrokes arrive. */
    type(text: string) {
      for (const ch of text) surface.update(session.input(ch, (t += 100)));
    },
    view: mount.querySelector<HTMLElement>(".ty-view")!,
    wordsEl: mount.querySelector<HTMLElement>(".ty-words")!,
    caret: mount.querySelector<HTMLElement>(".ty-caret")!,
    firstWord: mount.querySelector<HTMLElement>(".ty-word")!,
    wordEls: [...mount.querySelectorAll<HTMLElement>(".ty-word")],
    mount,
  };
}

function build(words: number) {
  return show(Array.from({ length: words }, () => ({ text: "ab", sep: "\n" as const })));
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

  it("watches the first letter too, whose size is the font's even when the word fills its row", () => {
    // A first word too long for a row is as wide as the row in any font, and often as many rows tall.
    // Its first letter still gets wider or narrower with the font.
    const { firstWord } = build(4);
    expect(observed).toContain(firstWord.firstElementChild);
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

describe("TypingSurface with a word too long for one row", () => {
  // 25 letters where 10 fit on a row: rows of 10, 10 and 5 letters.
  const LONG = "abcdefghijklmnopqrstuvwxy";

  it("keeps the view three rows tall when the first word takes three of them", () => {
    perRow = 10;
    const { view } = show([{ text: LONG, sep: " " }, { text: "ab", sep: "" }]);
    // 3 rows × 44.75px = 134.25px. Measured from the word it would be 3 × 3 rows = 402.75px.
    expect(view.style.height).toBe("134.25px");
  });

  it("moves the caret down a row when the letter to type is on the word's next row", () => {
    perRow = 10;
    const { type, caret } = show([{ text: LONG, sep: " " }, { text: "ab", sep: "" }]);
    type(LONG.slice(0, 9));
    // Nine letters typed: the caret is before the tenth, 9 × 10px along the first row.
    expect(caret.style.transform).toContain("translate3d(90px, 0px,");
    type(LONG[9]);
    // The eleventh letter starts the word's second row: 0px along, one row (44.75px, drawn at 45px) down.
    expect(caret.style.transform).toContain("translate3d(0px, 45px,");
    type(LONG.slice(10, 12));
    // Two letters along the second row.
    expect(caret.style.transform).toContain("translate3d(20px, 45px,");
  });

  it("puts the caret after the last letter on the word's last row", () => {
    perRow = 10;
    const { type, caret } = show([{ text: LONG, sep: " " }, { text: "ab", sep: "" }]);
    type(LONG);
    // The last letter is the fifth on the third row: it ends 5 × 10px along, 2 × 44.75 = 89.5px (drawn at 90px) down.
    expect(caret.style.transform).toContain("translate3d(50px, 90px,");
  });

  it("follows letters typed past the end of a word onto a new row", () => {
    perRow = 10;
    const { type, caret } = show([{ text: "abcdefghij", sep: " " }, { text: "ab", sep: "" }]);
    type("abcdefghij");
    expect(caret.style.transform).toContain("translate3d(100px, 0px,");
    type("xxx");
    // Three letters too many fill the start of a second row: 3 × 10px along, one row down.
    expect(caret.style.transform).toContain("translate3d(30px, 45px,");
  });

  it("scrolls row by row through a long word, so the row being typed is never hidden", () => {
    perRow = 10;
    // "ab" is on row 0; the 35-letter word takes rows 1 to 4.
    const long = "abcdefghijklmnopqrstuvwxyzabcdefghi";
    const { type, wordsEl } = show([{ text: "ab", sep: " " }, { text: long, sep: " " }, { text: "ab", sep: "" }]);
    type("ab ");
    // The caret is on row 1, the second visible row: nothing is scrolled away yet.
    expect(wordsEl.style.transform).toBe("");
    type(long.slice(0, 10));
    // The next letter is on row 2. One row scrolled away puts it on the second visible row: 44.75px.
    expect(wordsEl.style.transform).toBe("translateY(-44.75px)");
    type(long.slice(10, 20));
    // Row 3: two rows scrolled away, 2 × 44.75 = 89.5px.
    expect(wordsEl.style.transform).toBe("translateY(-89.5px)");
    type(long.slice(20, 30));
    // Row 4, the word's last: 3 × 44.75 = 134.25px.
    expect(wordsEl.style.transform).toBe("translateY(-134.25px)");
  });

  it("comes back up a row when letters are erased", () => {
    perRow = 10;
    const { session, surface, type, caret } = show([{ text: LONG, sep: " " }, { text: "ab", sep: "" }]);
    type(LONG.slice(0, 11));
    expect(caret.style.transform).toContain("translate3d(10px, 45px,");
    surface.update(session.backspace(2000));
    surface.update(session.backspace(2100));
    // Nine letters left: back before the tenth letter, on the first row.
    expect(caret.style.transform).toContain("translate3d(90px, 0px,");
  });
});

/** A row to lay a line of code out in: its width, the font size and the width of one character, in pixels. */
interface RowSize {
  row: number;
  em: number;
  ch: number;
}

/** The default text size, where one character of the typing font is 0.6 of the font size wide. */
const PHONE: RowSize = { row: 343, em: 28, ch: 16.8 }; // a 375px phone, 16px of padding each side
const TABLET: RowSize = { row: 704, em: 28, ch: 16.8 }; // 768px wide
const SMALL_PHONE_BIG_TEXT: RowSize = { row: 288, em: 40, ch: 24 }; // 320px wide, the largest text

/**
 * What a browser makes of a `margin-left` value, in pixels: jsdom keeps the
 * text and works nothing out. It knows sums and differences of lengths in ch,
 * em and % (of the row), and min() and max() around them, which is all the
 * surface writes.
 */
function pixels(css: string, { row, em, ch }: RowSize): number {
  const tokens = css.match(/min\(|max\(|[\d.]+(?:ch|em|%)|[-+,()]/g) ?? [];
  expect(tokens.join("")).toBe(css.replace(/\s+/g, ""));
  let at = 0;
  const sum = (): number => {
    let total = term();
    while (tokens[at] === "+" || tokens[at] === "-") total += tokens[at++] === "+" ? term() : -term();
    return total;
  };
  const term = (): number => {
    const token = tokens[at++];
    if (token === "min(" || token === "max(") {
      const parts = [sum()];
      while (tokens[at] === ",") {
        at++;
        parts.push(sum());
      }
      expect(tokens[at++]).toBe(")");
      return token === "min(" ? Math.min(...parts) : Math.max(...parts);
    }
    const n = parseFloat(token);
    return token.endsWith("ch") ? n * ch : token.endsWith("em") ? n * em : (n / 100) * row;
  };
  const value = sum();
  expect(at).toBe(tokens.length);
  return value;
}

describe("TypingSurface code indent", () => {
  /** The left margin the surface gives a line that starts with `indent` spaces. */
  const marginOf = (indent: number) =>
    show([
      { text: "if", sep: "\n" },
      { text: "return", sep: "", indent },
    ]).wordEls[1].style.marginLeft;

  it("indents a line of code by the spaces it starts with", () => {
    const { wordEls } = show([
      { text: "if", sep: "\n" },
      { text: "return", sep: "", indent: 4 },
    ]);
    expect(wordEls[0].style.marginLeft).toBe("");
    // Four spaces of indent, each as wide as one character, after the gap every word has.
    expect(wordEls[1].style.marginLeft).toContain("4ch");
    expect(wordEls[1].style.marginLeft).toContain("0.3em");
    // 0.3 × 28 + 4 × 16.8 = 75.6px, on a phone and on a tablet alike.
    expect(pixels(wordEls[1].style.marginLeft, PHONE)).toBeCloseTo(75.6);
    expect(pixels(wordEls[1].style.marginLeft, TABLET)).toBeCloseTo(75.6);
  });

  it("starts a deep line at the middle of a phone's row, where its own indent is wider than the row", () => {
    // 24 spaces: 0.3 × 28 + 24 × 16.8 = 411.6px, past the end of a 343px row.
    // The furthest a line may start there is half the row: 343 ÷ 2 = 171.5px.
    expect(pixels(marginOf(24), PHONE)).toBeCloseTo(171.5);
    // 12 spaces (210px) and up all start there; 8 spaces (0.3 × 28 + 8 × 16.8 = 142.8px) still fit.
    expect(pixels(marginOf(12), PHONE)).toBeCloseTo(171.5);
    expect(pixels(marginOf(8), PHONE)).toBeCloseTo(142.8);
  });

  it("leaves a deep line where its indent puts it on a tablet, where that is well inside the row", () => {
    // A 704px row: 24 spaces start at 411.6px and 20 spaces at 0.3 × 28 + 20 × 16.8 = 344.4px.
    // Under a cap of half the row (352px) they started 7.5px apart and the nesting could not be seen.
    expect(pixels(marginOf(24), TABLET)).toBeCloseTo(411.6);
    expect(pixels(marginOf(20), TABLET)).toBeCloseTo(344.4);
    // Four spaces deeper is four characters further in: 4 × 16.8 = 67.2px.
    expect(pixels(marginOf(24), TABLET) - pixels(marginOf(20), TABLET)).toBeCloseTo(67.2);
  });

  it("holds a line back on a wide row only when it would leave no room for twelve characters", () => {
    // On the 704px row twelve characters need 12 × 16.8 = 201.6px, so no line starts past 704 − 201.6 = 502.4px.
    // 28 spaces (0.3 × 28 + 28 × 16.8 = 478.8px) are left alone; 32 spaces (546px) are held at 502.4px.
    expect(pixels(marginOf(28), TABLET)).toBeCloseTo(478.8);
    expect(pixels(marginOf(32), TABLET)).toBeCloseTo(502.4);
  });

  it("always starts a line in view, with half the row or twelve characters to its right", () => {
    for (const size of [PHONE, TABLET, SMALL_PHONE_BIG_TEXT, { row: 100, em: 28, ch: 16.8 }, { row: 1200, em: 28, ch: 16.8 }]) {
      for (const indent of [2, 4, 8, 12, 16, 20, 24, 40, 80]) {
        const start = pixels(marginOf(indent), size);
        const room = size.row - start;
        const label = `${indent} spaces in a ${size.row}px row`;
        expect(start, label).toBeGreaterThan(0);
        expect(room, label).toBeGreaterThanOrEqual(Math.min(size.row / 2, 12 * size.ch) - 1e-9);
      }
    }
    // The smallest phone at the largest text: 24 spaces would start at 0.3 × 40 + 24 × 24 = 588px
    // in a 288px row. They start at its middle, 144px.
    expect(pixels(marginOf(24), SMALL_PHONE_BIG_TEXT)).toBeCloseTo(144);
  });

  it("never starts a deeper line to the left of a shallower one", () => {
    for (const size of [PHONE, TABLET, SMALL_PHONE_BIG_TEXT]) {
      const starts = [4, 8, 12, 16, 20, 24, 28, 32].map((indent) => pixels(marginOf(indent), size));
      expect(starts, `${size.row}px row`).toEqual([...starts].sort((a, b) => a - b));
    }
  });
});
