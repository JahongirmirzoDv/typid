import { describe, expect, it } from "vitest";
import { MODE_IDS, pageOf } from "./catalog";
import { MODE_PAGES } from "./pages";

const sentences = (text: string) => text.match(/[^.?!]+[.?!]+(?=\s|$)/g)?.length ?? 0;

describe("the words on each practice page", () => {
  it("has them for every mode with a page, and for nothing else", () => {
    expect(Object.keys(MODE_PAGES).sort()).toEqual([...MODE_IDS].sort());
  });

  it("says in the title what the page is, and never the same twice", () => {
    const titles = MODE_IDS.map((id) => MODE_PAGES[id].title);
    expect(new Set(titles.map((t) => t.toLowerCase())).size).toBe(titles.length);
    for (const title of titles) {
      expect(title).toMatch(/typ(e|ing)|writing/i);
      // With " · Typid" behind it, a search engine shows about 60 letters.
      expect(title.length, title).toBeLessThanOrEqual(52);
    }
    expect(MODE_PAGES.numpad.title).toBe("Number pad typing practice");
  });

  it("says in two or three sentences who it is for and how to use it", () => {
    const texts = MODE_IDS.map((id) => MODE_PAGES[id].text);
    expect(new Set(texts).size).toBe(texts.length);
    for (const id of MODE_IDS) {
      const { text } = MODE_PAGES[id];
      expect(sentences(text), `${id}: ${text}`).toBeGreaterThanOrEqual(2);
      expect(sentences(text), `${id}: ${text}`).toBeLessThanOrEqual(3);
      expect(text, id).not.toBe(pageOf(id)?.about);
    }
  });
});
