import { describe, expect, it } from "vitest";
import { FINGERS_BY_SCHEME, themeById } from "@/content/themes";
import { DEFAULT_SETTINGS } from "@/store/settings";
import { lookFor, resolveTheme } from "./theme";

describe("resolveTheme", () => {
  it("returns the named theme", () => {
    expect(resolveTheme({ theme: "paper", customTheme: null }).id).toBe("paper");
  });

  it("falls back to the default theme when custom is chosen but nothing was made", () => {
    expect(resolveTheme({ theme: "custom", customTheme: null }).id).toBe("ember");
  });

  it("treats a custom palette with a light background as a light theme", () => {
    const paper = themeById("paper").colors;
    const t = resolveTheme({ theme: "custom", customTheme: paper });
    expect(t.scheme).toBe("light");
    expect(t.fingers).toEqual(FINGERS_BY_SCHEME.light);
  });

  it("treats a custom palette with a dark background as a dark theme", () => {
    const t = resolveTheme({ theme: "custom", customTheme: themeById("midnight").colors });
    expect(t.scheme).toBe("dark");
    expect(t.fingers).toEqual(FINGERS_BY_SCHEME.dark);
  });
});

describe("lookFor", () => {
  it("includes the typing font, size and caret speed with the theme colours", () => {
    const look = lookFor({ ...DEFAULT_SETTINGS, fontSize: 2, smoothCaret: "fast" });
    expect(look.vars["--bg"]).toBe("#22252a");
    expect(look.vars["--typing-size"]).toBe("2rem");
    expect(look.vars["--caret-ms"]).toBe("70ms");
    expect(look.vars["--font-typing"]).toContain("--font-roboto-mono");
    expect(look.scheme).toBe("dark");
  });
});
