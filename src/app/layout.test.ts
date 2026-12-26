// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME_ID, themeById } from "@/content/themes";
import { BOOT_KEY, lookFor } from "@/features/settings/theme";
import { DEFAULT_SETTINGS } from "@/store/settings";
import RootLayout, { viewport } from "./layout";

// Only the document shell is under test: the fonts, the stylesheet and the
// parts of the page that need a running app are left out.
vi.mock("./fonts", () => ({ fontVariables: "" }));
vi.mock("./globals.css", () => ({}));
vi.mock("@/features/shell/Footer", () => ({ Footer: () => null }));
// The header and the backup reminder leave a mark, so their place in the page can be checked.
vi.mock("@/features/shell/Header", async () => {
  const { createElement } = await import("react");
  return { Header: () => createElement("header", { "data-part": "header" }) };
});
vi.mock("@/features/settings/BackupReminder", async () => {
  const { createElement } = await import("react");
  return { BackupReminder: () => createElement("div", { "data-part": "backup-reminder" }) };
});
vi.mock("@/features/shell/Offline", () => ({ OfflineSupport: () => null }));
vi.mock("@/features/shell/PaletteMount", () => ({ PaletteMount: () => null }));
vi.mock("@/features/shell/StoreHydrator", () => ({ StoreHydrator: () => null }));
vi.mock("@/ui/toast", () => ({ Toaster: () => null }));

const EMBER_BG = themeById(DEFAULT_THEME_ID).colors.bg; // #22252a
const PAPER_BG = themeById("paper").colors.bg; // #f6f3ea
const paperLook = lookFor({ ...DEFAULT_SETTINGS, theme: "paper" });

const html = renderToStaticMarkup(RootLayout({ children: null } as Parameters<typeof RootLayout>[0]));
const head = /<head>([\s\S]*)<\/head>/.exec(html)?.[1] ?? "";

/** Opens the page as a browser does: <head> is read and its scripts run in order. */
function open(stored?: unknown): void {
  localStorage.clear();
  if (stored !== undefined) localStorage.setItem(BOOT_KEY, JSON.stringify(stored));
  document.documentElement.removeAttribute("style");
  document.head.innerHTML = head;
  for (const script of document.head.querySelectorAll("script")) window.eval(script.textContent ?? "");
}

const themeColors = (doc: Document = document) =>
  [...doc.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute("content"));

/** Lets the page react to a change, as it does before the next paint. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the browser's theme colour", () => {
  it("is the default background on a first visit", () => {
    expect(EMBER_BG).toBe("#22252a");
    open();
    expect(themeColors()).toEqual([EMBER_BG]);
  });

  it("is the saved theme's background before anything paints", () => {
    expect(PAPER_BG).toBe("#f6f3ea");
    open(paperLook);
    expect(themeColors()).toEqual([PAPER_BG]);
  });

  it("follows the page background when a theme is picked or tried on", async () => {
    open();
    const root = document.documentElement;

    // What applyLook() and previewLook() do: set the theme's variables on <html>.
    for (const [name, value] of Object.entries(paperLook.vars)) root.style.setProperty(name, value);
    await settle();
    expect(themeColors()).toEqual([PAPER_BG]);

    root.style.setProperty("--bg", EMBER_BG);
    await settle();
    expect(themeColors()).toEqual([EMBER_BG]);
  });

  it("is not handed to Next, which writes the default again on every in-app navigation", () => {
    expect(viewport).not.toHaveProperty("themeColor");
  });

  it("is still named once, as the default background, when scripts are off", () => {
    // A parsed document runs no scripts, like a browser with scripts turned off.
    const plain = new DOMParser().parseFromString(`<!doctype html>${html}`, "text/html");
    expect(themeColors(plain)).toEqual([EMBER_BG]);
  });
});

describe("the page shell", () => {
  const page = new DOMParser().parseFromString(`<!doctype html>${html}`, "text/html");
  const part = (name: string) => page.querySelector(`[data-part="${name}"]`);

  it("shows the backup reminder on every page, straight under the header", () => {
    expect(part("header")).not.toBeNull();
    expect(page.querySelectorAll('[data-part="backup-reminder"]')).toHaveLength(1);
    expect(part("header")?.nextElementSibling).toBe(part("backup-reminder"));
  });

  it("puts the page itself right after the reminder", () => {
    const main = part("backup-reminder")?.nextElementSibling;
    expect(main?.tagName).toBe("MAIN");
    expect(main?.id).toBe("main");
  });
});
