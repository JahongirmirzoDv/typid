import { describe, expect, it } from "vitest";
import { contrast, luminance } from "@/lib/color";
import { DEFAULT_THEME_ID, THEMES, themeById, themeVariables } from "./themes";

describe("contrast", () => {
  it("is 21 for black on white and 1 for a colour on itself", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#336699", "#336699")).toBe(1);
  });

  it("gives white a luminance of 1 and black 0", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBe(0);
  });
});

describe("themes", () => {
  it("offers twelve themes with unique ids and names", () => {
    expect(THEMES).toHaveLength(12);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(12);
    expect(new Set(THEMES.map((t) => t.name)).size).toBe(12);
  });

  it("includes light, dark and high-contrast choices", () => {
    expect(THEMES.some((t) => t.scheme === "light")).toBe(true);
    expect(THEMES.some((t) => t.scheme === "dark")).toBe(true);
    expect(themeById("contrast").colors.bg).toBe("#000000");
  });

  it("falls back to the default theme for an unknown id", () => {
    expect(themeById("nope").id).toBe(DEFAULT_THEME_ID);
  });

  // Untyped text is real content the learner must read, so it has to meet WCAG AA.
  it.each(THEMES.map((t) => [t.id, t] as const))("%s keeps every kind of text readable", (_id, t) => {
    const c = t.colors;
    expect(contrast(c.text, c.bg)).toBeGreaterThanOrEqual(7);
    expect(contrast(c.sub, c.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.sub, c.surface)).toBeGreaterThanOrEqual(3.8);
    expect(contrast(c.main, c.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(c.error, c.bg)).toBeGreaterThanOrEqual(4);
    expect(contrast(c.onMain, c.main)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.text, c.sub)).toBeGreaterThanOrEqual(1.8);
  });

  // The accent is small text too: the chosen option of a segmented control sits on
  // surface-2, and links and labels sit on cards (surface), at 12 to 14 px. Small
  // text needs WCAG AA (4.5); the 3 above is only enough for the caret and big marks.
  // The light themes are the tight ones. By hand, (lighter + 0.05) / (darker + 0.05)
  // with the luminance of surface-2 over the luminance of the accent:
  //   Paper  #e0dac9 0.7021, #8f4a0c 0.1076 -> 0.7521 / 0.1576 = 4.77
  //   Sand   #d9ccb1 0.6111, #854312 0.0904 -> 0.6611 / 0.1404 = 4.71
  //   Chalk  #dbe1e7 0.7468, #235dbc 0.1182 -> 0.7968 / 0.1682 = 4.74
  it.each(THEMES.map((t) => [t.id, t] as const))("%s accent reads as small text on panels", (_id, t) => {
    const c = t.colors;
    expect(contrast(c.main, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.main, c.surface2)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEMES.map((t) => [t.id, t] as const))("%s finger colours stand out from the background", (_id, t) => {
    for (const f of Object.values(t.fingers)) expect(contrast(f, t.colors.bg)).toBeGreaterThanOrEqual(3);
  });

  it("turns a theme into the CSS variables the stylesheet reads", () => {
    const vars = themeVariables(themeById("ember"));
    expect(vars["--bg"]).toBe("#22252a");
    expect(vars["--surface-2"]).toBeDefined();
    expect(vars["--on-main"]).toBeDefined();
    expect(vars["--finger-thumb"]).toBeDefined();
    expect(Object.keys(vars)).toHaveLength(17);
  });
});
