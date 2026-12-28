import { describe, expect, it } from "vitest";
import { parseMarked } from "@/engine/vim/marked";
import { FREE_TEXTS, OWN_CHARS, OWN_LINES, ownText } from "./freeTexts";

describe("FREE_TEXTS", () => {
  it("each begins with the cursor in the text, and has no line too wide for the box", () => {
    expect(new Set(FREE_TEXTS.map((t) => t.id)).size).toBe(FREE_TEXTS.length);
    for (const { id, text } of FREE_TEXTS) {
      const { marked, lines } = parseMarked(text);
      expect(marked, id).toBe(true);
      expect(Math.max(...lines.map((l) => l.length)), id).toBeLessThanOrEqual(70);
    }
  });
});

describe("ownText", () => {
  it("puts the cursor at the start and takes Windows line ends", () => {
    expect(ownText("one\r\ntwo\r\n")).toEqual({ text: "▮one\ntwo", cut: false });
  });

  it("leaves nothing in the text that would be read as a mark", () => {
    expect(ownText("a▮b▯c")?.text).toBe("▮abc");
  });

  it("wants some text", () => {
    expect(ownText(" \n ")).toBeNull();
  });

  it("takes only the beginning of a very long one, and says so", () => {
    const lines = ownText(Array(OWN_LINES + 5).fill("x").join("\n"))!;
    expect(lines.cut).toBe(true);
    expect(lines.text.split("\n")).toHaveLength(OWN_LINES);
    const long = ownText("x".repeat(OWN_CHARS + 1))!;
    expect(long.cut).toBe(true);
    expect(long.text).toHaveLength(OWN_CHARS + 1);
  });
});
