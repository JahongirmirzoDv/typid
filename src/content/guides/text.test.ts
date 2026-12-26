import { describe, expect, it } from "vitest";
import { countWords, guideWordCount, plainText, readingMinutes, sectionId } from "./text";
import type { Guide } from "./types";

describe("plainText", () => {
  it("drops the backticks that mark a key or typed text", () => {
    expect(plainText("Press `Tab`, then `Enter`.")).toBe("Press Tab, then Enter.");
  });

  it("leaves text without marks alone", () => {
    expect(plainText("Rest your fingers on the home row.")).toBe("Rest your fingers on the home row.");
  });
});

describe("countWords", () => {
  it("counts runs of characters between spaces", () => {
    // Rest(1) your(2) left(3) index(4) finger(5) on(6) F(7)
    expect(countWords("Rest your left index finger on F.")).toBe(7);
  });

  it("ignores extra spaces and marks", () => {
    // Press(1) Tab(2) then(3) Enter(4)
    expect(countWords("  Press  `Tab`  then `Enter` ")).toBe(4);
  });

  it("does not count punctuation that stands alone", () => {
    // 130(1) 5(2) 0.5(3) 52(4): the division signs and the equals sign are not words
    expect(countWords("130 / 5 / 0.5 = 52")).toBe(4);
  });

  it("is zero for an empty string", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
  });
});

describe("guideWordCount", () => {
  it("adds up headings, paragraphs, list items and tips, but not the title or summary", () => {
    const guide: Guide = {
      slug: "sample",
      title: "A title that is not counted",
      summary: "Nor is this summary.",
      minutes: 1,
      tryIt: { href: "/", label: "Go" },
      sections: [
        {
          heading: "Two words", // 2
          blocks: [
            { type: "p", text: "Three more words." }, // 3
            { type: "list", items: ["One", "Two `three`"] }, // 1 + 2
            { type: "tip", text: "A tip." }, // 2
          ],
        },
        { heading: "Last", blocks: [{ type: "p", text: "The end." }] }, // 1 + 2
      ],
    };
    // 2 + 3 + 3 + 2 + 1 + 2 = 13
    expect(guideWordCount(guide)).toBe(13);
  });
});

describe("readingMinutes", () => {
  it("assumes about 200 words a minute, rounded to the nearest minute", () => {
    expect(readingMinutes(350)).toBe(2); // 1.75 -> 2
    expect(readingMinutes(500)).toBe(3); // 2.5 -> 3
    expect(readingMinutes(700)).toBe(4); // 3.5 -> 4
    expect(readingMinutes(420)).toBe(2); // 2.1 -> 2
  });

  it("is never less than one minute", () => {
    expect(readingMinutes(0)).toBe(1);
    expect(readingMinutes(40)).toBe(1);
  });
});

describe("sectionId", () => {
  it("turns a heading into a link target", () => {
    expect(sectionId("Why accuracy comes first")).toBe("why-accuracy-comes-first");
  });

  it("drops punctuation and joins what is left with single hyphens", () => {
    expect(sectionId("Around 40 WPM: letter by letter")).toBe("around-40-wpm-letter-by-letter");
    expect(sectionId("What's next?")).toBe("whats-next");
    expect(sectionId("  Colemak-DH  ")).toBe("colemak-dh");
  });
});
