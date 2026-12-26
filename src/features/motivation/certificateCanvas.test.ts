import { describe, expect, it } from "vitest";
import { fitFontSize, wrapText } from "./certificateCanvas";

/** A stand-in for the canvas: every character is 10 units wide. */
const measure = (s: string) => s.length * 10;

describe("wrapText", () => {
  it("keeps a short line whole", () => {
    expect(wrapText("has completed", 200, measure)).toEqual(["has completed"]);
  });

  it("breaks between words when a line gets too wide", () => {
    // "the core path" is 13 characters = 130; adding " of" would make 160 > 150
    expect(wrapText("the core path of the course", 150, measure)).toEqual(["the core path", "of the course"]);
  });

  it("makes as many lines as it needs", () => {
    expect(wrapText("one two three four", 50, measure)).toEqual(["one", "two", "three", "four"]);
  });

  it("leaves a single word that is too wide on a line of its own", () => {
    expect(wrapText("a supercalifragilistic b", 60, measure)).toEqual(["a", "supercalifragilistic", "b"]);
  });

  it("ignores extra spaces and returns nothing for an empty text", () => {
    expect(wrapText("  one   two ", 200, measure)).toEqual(["one two"]);
    expect(wrapText("   ", 200, measure)).toEqual([]);
  });
});

describe("fitFontSize", () => {
  /** Width grows with the font size: 5 characters at size 100 are 500 wide. */
  const widthAt = (text: string) => (size: number) => text.length * size;

  it("keeps the largest size when the text fits", () => {
    expect(fitFontSize(widthAt("Ada"), 400, 100, 40)).toBe(100);
  });

  it("shrinks a long name until it fits", () => {
    // 10 characters: 100 → 1000 wide; the first size at or under 640 is 64
    expect(fitFontSize(widthAt("Ada Lovela"), 640, 100, 40)).toBe(64);
  });

  it("stops at the smallest size even if the text still does not fit", () => {
    expect(fitFontSize(widthAt("A very, very, very long name indeed"), 300, 100, 40)).toBe(40);
  });
});
