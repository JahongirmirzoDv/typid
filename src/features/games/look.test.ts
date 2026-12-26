// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_THEME_ID, THEMES, themeById, themeVariables } from "@/content/themes";
import { readLook } from "./look";

const root = document.documentElement;

afterEach(() => {
  root.removeAttribute("style");
});

/** The look's colours under the names of the CSS variables they are read from. */
function coloursOf(look: ReturnType<typeof readLook>): Record<string, string> {
  return {
    "--bg": look.bg,
    "--surface": look.surface,
    "--surface-2": look.surface2,
    "--line": look.line,
    "--text": look.text,
    "--sub": look.sub,
    "--main": look.main,
    "--on-main": look.onMain,
    "--error": look.error,
    "--success": look.success,
    ...Object.fromEntries(Object.entries(look.fingers).map(([token, colour]) => [`--${token}`, colour])),
  };
}

describe("readLook when the theme's colours cannot be read", () => {
  it("falls back to the default theme's red for mistakes", () => {
    // Ember's error colour, as src/content/themes.ts has it.
    expect(themeById(DEFAULT_THEME_ID).colors.error).toBe("#f4858e");
    expect(readLook(document.body).error).toBe("#f4858e");
  });

  it("falls back to the default theme for every colour, so a change to that theme is followed here", () => {
    const theme = themeVariables(themeById(DEFAULT_THEME_ID));
    const look = coloursOf(readLook(document.body));
    // Ten colours and five fingers.
    expect(Object.keys(look)).toHaveLength(15);
    for (const [name, colour] of Object.entries(look)) expect(colour, name).toBe(theme[name]);
  });
});

describe("readLook with a theme applied", () => {
  it("reads each colour from the theme's variables on <html>", () => {
    // Any theme but the default one, so a fallback could not pass for it.
    const paper = THEMES.find((t) => t.id !== DEFAULT_THEME_ID)!;
    const variables = themeVariables(paper);
    for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
    const look = coloursOf(readLook(document.body));
    for (const [name, colour] of Object.entries(look)) expect(colour, name).toBe(variables[name]);
    expect(look["--error"]).toBe(paper.colors.error);
  });
});
