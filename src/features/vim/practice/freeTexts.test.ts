import { describe, expect, it } from "vitest";
import { createVim, run } from "@/engine/vim/index";
import { parseMarked } from "@/engine/vim/marked";
import { FREE_TEXTS, OWN_CHARS, OWN_LINES, leftText, ownText } from "./freeTexts";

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
    expect(ownText("one\r\ntwo\r\n")).toEqual({ text: "▮one\ntwo", cut: null });
  });

  it("leaves nothing in the text that would be read as a mark", () => {
    expect(ownText("a▮b▯c")?.text).toBe("▮abc");
  });

  it("wants some text", () => {
    expect(ownText(" \n ")).toBeNull();
  });

  it("takes only the first lines of a text with very many, and says how many", () => {
    const own = ownText(Array(OWN_LINES + 5).fill("x").join("\n"))!;
    expect(own.text.split("\n")).toHaveLength(OWN_LINES);
    expect(own.cut).toBe("Your text is long, so only its first 400 lines are here.");
  });

  it("cuts a text with very many letters at the end of a line, and says how many lines are left", () => {
    // Each line has 100 letters and a line break: 101 * 198 = 19,998 fit into 20,000, and the last break is not needed.
    const line = "word ".repeat(20);
    const own = ownText(Array(300).fill(line).join("\n"))!;
    expect(own.text).toBe(`▮${Array(198).fill(line).join("\n")}`);
    expect(own.cut).toBe("Your text is long, so only its first 198 lines are here.");
  });

  it("cuts inside a line only where a whole one would leave little, and then behind a word", () => {
    const own = ownText(`A title\n${"word ".repeat(5000)}`)!;
    expect(own.text.length).toBeGreaterThan(OWN_CHARS - 10);
    expect(own.text.length).toBeLessThanOrEqual(OWN_CHARS + 1);
    expect(own.text).toMatch(/ word$/);
    expect(own.cut).toBe("Your text is long, so only its beginning is here.");
    // Without a blank there is no better place.
    expect(ownText("x".repeat(OWN_CHARS + 1))!.text).toHaveLength(OWN_CHARS + 1);
  });

  it("is not cut by the empty lines at its end", () => {
    expect(ownText(`one${"\n".repeat(OWN_LINES)}`)).toEqual({ text: "▮one", cut: null });
  });
});

describe("leftText", () => {
  it("is the text as it was left, with the cursor where it stood", () => {
    const { state } = run(createVim("▮one two\nthree"), "jdwiab<Esc>");
    expect(leftText(state)).toBe("one two\na▮b");
    expect(leftText(run(createVim("▮one two\nthree"), "wx").state)).toBe("one ▮wo\nthree");
  });

  it("holds nothing that would be read as a mark, even when it was pasted into the box", () => {
    const { state } = run(createVim("▮one"), "A▮▯b<Esc>");
    expect(createVim(leftText(state)).lines).toEqual(["oneb"]);
  });
});
