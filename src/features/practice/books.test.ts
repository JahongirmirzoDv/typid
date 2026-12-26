import { describe, expect, it } from "vitest";
import { BOOKS, FLAGGED_PAGES } from "@/content/books";
import { isFlagged, pageAfter, pageBefore, pageToType, parseBook } from "./books";

describe("book pages", () => {
  // Alice has pages 60 and 87 flagged.
  const alice = "alice-in-wonderland";

  it("knows which pages are skipped", () => {
    expect(FLAGGED_PAGES[alice]).toEqual([60, 87]);
    expect(isFlagged(alice, 60)).toBe(true);
    expect(isFlagged(alice, 59)).toBe(false);
    expect(isFlagged("pride-and-prejudice", 3)).toBe(false);
  });

  it("opens the bookmarked page, or the next one that is not skipped", () => {
    expect(pageToType(alice, 0, 142)).toBe(0);
    expect(pageToType(alice, 60, 142)).toBe(61);
    expect(pageToType(alice, -5, 142)).toBe(0);
    expect(pageToType(alice, 2.7, 142)).toBe(2);
  });

  it("has no page to open past the end", () => {
    expect(pageToType(alice, 142, 142)).toBeNull();
    expect(pageToType(alice, 0, 0)).toBeNull();
  });

  it("steps forward and back over skipped pages", () => {
    expect(pageAfter(alice, 59, 142)).toBe(61);
    expect(pageAfter(alice, 141, 142)).toBeNull();
    expect(pageBefore(alice, 61)).toBe(59);
    expect(pageBefore(alice, 0)).toBeNull();
  });

  it("skips a run of flagged pages in one go", () => {
    // Frankenstein: 214 and 216 to 221 are flagged, 215 is not.
    expect(pageAfter("frankenstein", 213, 414)).toBe(215);
    expect(pageAfter("frankenstein", 215, 414)).toBe(222);
    expect(pageBefore("frankenstein", 222)).toBe(215);
  });

  it("every flagged page belongs to a book that exists", () => {
    for (const [id, pages] of Object.entries(FLAGGED_PAGES)) {
      const book = BOOKS.find((b) => b.id === id);
      expect(book, id).toBeDefined();
      for (const p of pages) expect(p).toBeLessThan(book!.pages);
    }
  });
});

describe("parseBook", () => {
  it("accepts a book file and nothing else", () => {
    const file = { id: "x", title: "T", author: "A", year: 1900, pages: ["one", "two"] };
    expect(parseBook(file)?.pages).toEqual(["one", "two"]);
    expect(parseBook({ ...file, pages: "one" })).toBeNull();
    expect(parseBook({ ...file, pages: ["one", 2] })).toBeNull();
    expect(parseBook(null)).toBeNull();
    expect(parseBook("<html>")).toBeNull();
  });
});
