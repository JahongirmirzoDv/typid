// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_THEME_ID, themeById } from "@/content/themes";
import { SITE_URL } from "@/features/guides/site";
import { BOOT_KEY, lookFor } from "@/features/settings/theme";
import { DEFAULT_SETTINGS } from "@/store/settings";
import RootLayout, { metadata, viewport } from "./layout";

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
vi.mock("@/features/sync/SyncMount", async () => {
  const { createElement } = await import("react");
  return { SyncMount: () => createElement("i", { "data-part": "sync" }) };
});
vi.mock("@/features/shell/StoreHydrator", async () => {
  const { createElement } = await import("react");
  return { StoreHydrator: () => createElement("i", { "data-part": "stores" }) };
});
vi.mock("@/features/teacher/CleanStartMount", async () => {
  const { createElement } = await import("react");
  return { CleanStartMount: () => createElement("i", { "data-part": "clean-start" }) };
});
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

  it("syncs on every page, for learners who turned it on", () => {
    expect(html).toContain('data-part="sync"');
  });

  it("ends a clean start that was cut off before anything reads what is stored", () => {
    expect(part("clean-start")?.nextElementSibling).toBe(part("stores"));
  });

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

describe("what a pasted link shows", () => {
  it("gives the preview picture a full address, on the site's own", () => {
    const base = new URL(String(metadata.metadataBase));
    expect(base.protocol).toBe("https:");
    expect(base.href).toBe(`${SITE_URL}/`);
  });

  it("says what the link leads to: a website, Typid, in English", () => {
    // British English: the site writes "colour" and "practise".
    expect(metadata.openGraph).toMatchObject({ type: "website", siteName: "Typid", locale: "en_GB" });
  });

  it("asks for the card with the large picture", () => {
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("lets every page show its own title and description", () => {
    // Next copies a page's title and description into its preview when these are left out.
    // Typed in here, the home page's would show for every page of the site.
    expect(metadata.title).toMatchObject({ default: expect.stringContaining("Typid"), template: "%s · Typid" });
    expect(metadata.description).toEqual(expect.stringContaining("touch-typing"));
    for (const card of [metadata.openGraph, metadata.twitter]) {
      expect(card).not.toHaveProperty("title");
      expect(card).not.toHaveProperty("description");
    }
  });

  it("leaves the picture to the files beside the layout", () => {
    // Next finds opengraph-image.png and its alt text by their names. Naming a picture here would switch that off.
    expect(metadata.openGraph).not.toHaveProperty("images");
    expect(metadata.twitter).not.toHaveProperty("images");
    expect(existsSync(path.join(import.meta.dirname, "opengraph-image.png"))).toBe(true);
    expect(readFileSync(path.join(import.meta.dirname, "opengraph-image.alt.txt"), "utf8").trim()).not.toBe("");
  });
});
