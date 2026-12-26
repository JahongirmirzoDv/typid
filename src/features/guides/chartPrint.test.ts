import { describe, expect, it } from "vitest";
import { themeById } from "@/content/themes";
import { CHART_SHEET_CLASS, chartPrintCss } from "./chartPrint";

describe("chartPrintCss", () => {
  const css = chartPrintCss();

  it("only applies when printing", () => {
    expect(css.trim().startsWith("@media print {")).toBe(true);
    expect(css.trim().endsWith("}")).toBe(true);
    // Every opening brace is closed.
    expect(css.split("{").length).toBe(css.split("}").length);
  });

  it("asks for a landscape page", () => {
    expect(css).toMatch(/@page\s*\{[^}]*size:\s*landscape/);
  });

  it("prints dark ink on white paper whatever the theme", () => {
    expect(css).toMatch(/html,\s*body\s*\{[^}]*background:\s*#fff\s*!important/);
    const sheet = css.match(new RegExp(`\\.${CHART_SHEET_CLASS}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
    expect(sheet).toMatch(/--bg:\s*#fff/);
    expect(sheet).toMatch(/--surface:\s*#fff/);
    expect(sheet).toMatch(/--text:\s*#111/);
  });

  it("uses the finger colours of the light Paper theme, which are made for a light background", () => {
    const fingers = themeById("paper").fingers;
    expect(css).toContain(`--finger-1: ${fingers.pinky}`);
    expect(css).toContain(`--finger-2: ${fingers.ring}`);
    expect(css).toContain(`--finger-3: ${fingers.middle}`);
    expect(css).toContain(`--finger-4: ${fingers.index}`);
    expect(css).toContain(`--finger-thumb: ${fingers.thumb}`);
  });

  it("gives every key an outline, so blank keys show on paper", () => {
    expect(css).toMatch(new RegExp(`\\.${CHART_SHEET_CLASS} \\[data-code\\][^{]*\\{[^}]*outline:`));
  });
});
