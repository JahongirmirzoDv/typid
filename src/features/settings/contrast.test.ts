import { describe, expect, it } from "vitest";
import { THEMES, type ThemeColors } from "@/content/themes";
import { contrastChecks, contrastWarnings, editableColors, formatRatio } from "./contrast";

const paper: ThemeColors = {
  bg: "#ffffff",
  surface: "#f2f2f2",
  surface2: "#e6e6e6",
  line: "#cccccc",
  text: "#000000",
  sub: "#767676",
  main: "#000000",
  onMain: "#ffffff",
  caret: "#000000",
  error: "#b00020",
  errorExtra: "#7a0016",
  success: "#006b2d",
};
const check = (colors: ThemeColors, id: string) => contrastChecks(colors).find((c) => c.id === id)!;

describe("contrastChecks", () => {
  it("measures quiet text, text and accent text, in that order", () => {
    expect(contrastChecks(paper).map((c) => [c.id, c.min])).toEqual([
      ["sub", 4.5],
      ["text", 7],
      ["onMain", 4.5],
    ]);
  });

  it("passes quiet text at 4.5 and warns just under it", () => {
    // #767676 on white: L = 0.1812, (1.05) / (0.1812 + 0.05) = 4.54
    expect(check(paper, "sub").ratio).toBeCloseTo(4.54, 2);
    expect(check(paper, "sub").ok).toBe(true);
    // #777777 on white: L = 0.1845, 1.05 / 0.2345 = 4.48
    const grey = { ...paper, sub: "#777777" };
    expect(check(grey, "sub").ratio).toBeCloseTo(4.48, 2);
    expect(check(grey, "sub").ok).toBe(false);
  });

  it("passes text at 7 and warns just under it", () => {
    // black on white is the most contrast there is: 1.05 / 0.05 = 21
    expect(check(paper, "text").ratio).toBeCloseTo(21, 5);
    // #595959 on white: L = 0.0999, 1.05 / 0.1499 = 7.00
    expect(check({ ...paper, text: "#595959" }, "text").ok).toBe(true);
    // #5a5a5a on white: L = 0.1022, 1.05 / 0.1522 = 6.90
    const soft = check({ ...paper, text: "#5a5a5a" }, "text");
    expect(soft.ratio).toBeCloseTo(6.9, 2);
    expect(soft.ok).toBe(false);
  });

  it("measures the text drawn on the accent against the accent", () => {
    expect(check(paper, "onMain").ratio).toBeCloseTo(21, 5);
    expect(check({ ...paper, main: "#777777" }, "onMain").ok).toBe(false);
  });

  it("fails a colour that is not a hex colour instead of guessing", () => {
    const broken = check({ ...paper, sub: "grey" }, "sub");
    expect(broken.ratio).toBeNull();
    expect(broken.ok).toBe(false);
  });
});

describe("contrastWarnings", () => {
  it("says nothing when everything is readable", () => {
    expect(contrastWarnings(paper)).toEqual([]);
  });

  it("names each thing that is hard to read and the number to aim for", () => {
    const warnings = contrastWarnings({ ...paper, sub: "#999999", text: "#777777" });
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain("Quiet text");
    expect(warnings[0]).toContain("4.5");
    expect(warnings[1]).toContain("7");
  });

  it("finds nothing to warn about in the built-in themes' quiet text", () => {
    for (const theme of THEMES) {
      expect(check(theme.colors, "sub").ok, theme.id).toBe(true);
    }
  });
});

describe("formatRatio", () => {
  it("cuts to one decimal and never rounds up past a limit", () => {
    expect(formatRatio(4.478)).toBe("4.4");
    expect(formatRatio(4.5)).toBe("4.5");
    expect(formatRatio(6.999)).toBe("6.9");
    expect(formatRatio(21)).toBe("21.0");
  });

  it("shows a dash when there is no number", () => {
    expect(formatRatio(null)).toBe("–");
  });
});

describe("editableColors", () => {
  const base = THEMES[0].colors;

  it("starts from the base theme when nothing was made yet", () => {
    expect(editableColors(null, base)).toEqual(base);
  });

  it("keeps the learner's valid colours and fills the rest from the base", () => {
    const out = editableColors({ bg: "#101010", main: "#FF8800" }, base);
    expect(out.bg).toBe("#101010");
    // Colour inputs want lower-case hex.
    expect(out.main).toBe("#ff8800");
    expect(out.text).toBe(base.text);
  });

  it("drops values that are not hex colours, and keys that are not colours", () => {
    const out = editableColors({ bg: "red", sub: 12, extra: "#000000" }, base);
    expect(out).toEqual(base);
    expect(Object.keys(out).sort()).toEqual(Object.keys(base).sort());
  });
});
