import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_ID, themeById } from "@/content/themes";
import { pngSize } from "../../scripts/make-brand-images.mjs";
import manifest from "./manifest";

const ROOT = new URL("../../", import.meta.url);

/**
 * The file on disk behind an address on the site, or null when there is none.
 * A file in public/ is served from the root as it is. So are the icon files
 * Next finds in src/app/ (icon.svg, apple-icon.png).
 */
function fileBehind(src: string): string | null {
  for (const folder of ["public", "src/app"]) {
    const file = fileURLToPath(new URL(`${folder}${src}`, ROOT));
    if (existsSync(file)) return file;
  }
  return null;
}

const icons = manifest().icons ?? [];
const pngs = icons.filter((icon) => icon.type === "image/png");

/** The PNG icons of one size, for one purpose. */
const pngIcons = (sizes: string, purpose: string) => pngs.filter((icon) => icon.sizes === sizes && icon.purpose === purpose);

describe("the web app manifest", () => {
  it("names only icons that are files of the site", () => {
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.src.startsWith("/"), icon.src).toBe(true);
      expect(fileBehind(icon.src), icon.src).not.toBeNull();
    }
  });

  it("says the true size of every PNG icon", () => {
    expect(pngs.length).toBeGreaterThan(0);
    for (const icon of pngs) {
      const { width, height } = pngSize(readFileSync(fileBehind(icon.src)!));
      expect(icon.sizes, icon.src).toBe(`${width}x${height}`);
    }
  });

  it("says the true kind of every icon", () => {
    for (const icon of icons) {
      const start = readFileSync(fileBehind(icon.src)!).subarray(0, 8);
      // Every PNG starts with the byte 0x89 and the letters "PNG"; the drawing starts with its <svg> tag.
      if (icon.type === "image/png") expect(start.toString("latin1", 1, 4), icon.src).toBe("PNG");
      else if (icon.type === "image/svg+xml") expect(start.toString("utf8", 0, 4), icon.src).toBe("<svg");
      else expect.fail(`${icon.src} has a kind this test does not know: ${icon.type}`);
    }
  });

  it("has the two PNG icons Android asks for before it offers to install the site", () => {
    expect(pngIcons("192x192", "any").map((icon) => icon.src)).toEqual(["/icon-192.png"]);
    expect(pngIcons("512x512", "any").map((icon) => icon.src)).toEqual(["/icon-512.png"]);
  });

  it("has one icon drawn for a mask, and offers it for nothing else", () => {
    // "maskable" and nothing more: shown without a mask it would have a wide empty border.
    // And no plain icon says "maskable": a mask would cut into its rounded corners.
    expect(icons.filter((icon) => icon.purpose?.includes("maskable"))).toEqual([
      { src: "/icon-maskable-512.png", type: "image/png", sizes: "512x512", purpose: "maskable" },
    ]);
  });

  it("still offers the drawing, for a browser that can show it at any size", () => {
    expect(icons).toContainEqual({ src: "/icon.svg", type: "image/svg+xml", sizes: "any", purpose: "any" });
  });

  it("opens the installed site in the default theme's background", () => {
    const { bg } = themeById(DEFAULT_THEME_ID).colors;
    expect(manifest().background_color).toBe(bg);
    expect(manifest().theme_color).toBe(bg);
  });
});
