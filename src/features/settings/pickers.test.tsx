// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, FONTS, useSettings } from "@/store/settings";
import { FontPicker } from "./pickers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const classesOf = (el: Element | null | undefined) => [...(el?.classList ?? [])];

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<FontPicker labelledBy="font-label" />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("FontPicker", () => {
  const group = () => host.querySelector('[role="radiogroup"]');
  const cards = () => [...host.querySelectorAll("label")];
  /** The line of sample text of a card, which is there to be looked at and is not read out. */
  const sampleOf = (card: Element) => card.querySelector("span[aria-hidden]:not(:has(*))");
  /** The font's name: the line above the sample. */
  const nameOf = (card: Element) => sampleOf(card)?.previousElementSibling;

  it("offers the seven fonts, each with a line of sample text", () => {
    expect(cards()).toHaveLength(7);
    expect(cards().map((card) => nameOf(card)?.textContent)).toEqual(FONTS.map((f) => f.name));
    for (const card of cards()) expect(sampleOf(card)?.textContent?.trim()).toBe("the quick brown fox 0123");
  });

  it("marks the font in use and changes it on a click", () => {
    const chosen = () => host.querySelector<HTMLInputElement>("input:checked")?.value;
    expect(chosen()).toBe(DEFAULT_SETTINGS.font);
    act(() => host.querySelector<HTMLInputElement>('input[value="fira"]')?.click());
    expect(useSettings.getState().font).toBe("fira");
    expect(chosen()).toBe("fira");
  });

  // jsdom lays nothing out, so these check the two rules that make a card fit a narrow phone.
  // Measured in Chromium at 320 px before the first rule was there: the one column was as wide as its
  // widest card, 315 px (12 padding + 16 dot + 12 gap + 263 for "the quick brown fox 0123" in Atkinson
  // Hyperlegible Mono + 12 padding) in a 288 px page, so the page scrolled sideways to 331 px.
  it("keeps its one column on a phone to the width of the page, however long the sample is", () => {
    // `grid-cols-1` is minmax(0, 1fr): the column may be narrower than what is in it. With no
    // column rule the column is `auto`, which is never narrower than its widest card.
    expect(classesOf(group())).toContain("grid-cols-1");
    expect(classesOf(group())).toEqual(expect.arrayContaining(["sm:grid-cols-2", "lg:grid-cols-3"]));
  });

  it("cuts a sample that does not fit short, instead of pushing the card wider", () => {
    for (const card of cards()) {
      expect(classesOf(sampleOf(card))).toContain("truncate");
      // The sample can only be cut short if the box that holds it may shrink below its length.
      expect(classesOf(sampleOf(card)?.parentElement)).toContain("min-w-0");
    }
  });

  it("shows the whole name of a font: a long name goes onto a second line", () => {
    // "Atkinson Hyperlegible Mono" is 263 px in its own face and the card has 236 px for it at 320 px.
    // Cut short it read "Atkinson Hyperlegible …", which left out part of the name.
    for (const card of cards()) {
      expect(classesOf(nameOf(card))).not.toContain("truncate");
      expect(classesOf(nameOf(card))).not.toContain("whitespace-nowrap");
    }
  });
});
