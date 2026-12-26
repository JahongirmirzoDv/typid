import { readFileSync } from "node:fs";
import path from "node:path";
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

  // Error and success are small text on the same panels, at 12 to 14 px:
  //   error on surface: an error toast, the red "Erase everything" button, the warnings of the theme
  //     editor, a missed word on the result of a test (src/ui/toast.tsx, src/ui/Button.tsx,
  //     src/features/settings/ThemeEditor.tsx, src/features/test/Result.tsx);
  //   error on surface-2: that red button under the pointer (`hover:bg-surface-2`);
  //   success on surface: a figure that passes in the theme editor, and a key's new accuracy in the
  //     trainer's summary (src/features/trainer/Trainer.tsx).
  // Nothing puts success text on surface-2 today, but surface-2 is what a panel turns into under the
  // pointer, so both colours are held to 4.5 on both panels, like the accent.
  // surface-2 is the tight one in every theme. By hand, (lighter + 0.05) / (darker + 0.05), for the
  // nine colours that were moved to pass (the dark themes' reds went lighter, the light themes' darker):
  //   Ember   #363b44 0.0433, error   #f4858e 0.3796 -> 0.4296 / 0.0933 = 4.60
  //   Forest  #2e3d34 0.0417, error   #f3857b 0.3726 -> 0.4226 / 0.0917 = 4.61
  //   Sunset  #453349 0.0411, error   #ff7a8e 0.3713 -> 0.4213 / 0.0911 = 4.62
  //   Paper   #e0dac9 0.7021, error   #ae2e42 0.1135 -> 0.7521 / 0.1635 = 4.60
  //                           success #286b3c 0.1129 -> 0.7521 / 0.1629 = 4.62
  //   Sand    #d9ccb1 0.6111, error   #9f2b2b 0.0927 -> 0.6611 / 0.1427 = 4.63
  //                           success #306030 0.0921 -> 0.6611 / 0.1421 = 4.65
  //   Chalk   #dbe1e7 0.7468, error   #b82c39 0.1229 -> 0.7968 / 0.1729 = 4.61
  //                           success #1f7041 0.1226 -> 0.7968 / 0.1726 = 4.62
  it.each(THEMES.map((t) => [t.id, t] as const))("%s error and success read as small text on panels", (_id, t) => {
    const c = t.colors;
    expect(contrast(c.error, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.error, c.surface2)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.success, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c.success, c.surface2)).toBeGreaterThanOrEqual(4.5);
  });

  it("gives the nine colours that were moved the contrast worked out above", () => {
    const onPanel = (id: string, ink: "error" | "success") => {
      const c = themeById(id).colors;
      return contrast(c[ink], c.surface2);
    };
    expect(onPanel("ember", "error")).toBeCloseTo(4.6, 1);
    expect(onPanel("forest", "error")).toBeCloseTo(4.61, 1);
    expect(onPanel("sunset", "error")).toBeCloseTo(4.62, 1);
    expect(onPanel("paper", "error")).toBeCloseTo(4.6, 1);
    expect(onPanel("paper", "success")).toBeCloseTo(4.62, 1);
    expect(onPanel("sand", "error")).toBeCloseTo(4.63, 1);
    expect(onPanel("sand", "success")).toBeCloseTo(4.65, 1);
    expect(onPanel("chalk", "error")).toBeCloseTo(4.61, 1);
    expect(onPanel("chalk", "success")).toBeCloseTo(4.62, 1);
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

  it("starts the stylesheet from the default theme, colour for colour", () => {
    // src/app/globals.css sets the variables before any script runs, so the first paint is the
    // default theme. A colour changed in one place and not the other would flash on every load.
    const css = readFileSync(path.resolve(import.meta.dirname, "../app/globals.css"), "utf8");
    const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    const declared = Object.fromEntries([...root.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
    expect(declared).toEqual(themeVariables(themeById(DEFAULT_THEME_ID)));
  });
});
