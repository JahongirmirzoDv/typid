#!/usr/bin/env node
// Draws Typid's pictures: the one a chat or a social network shows beside a
// link to the site, and the icons Android asks for before it offers to
// install the site.
//
//   node scripts/make-brand-images.mjs [folder]
//
// Run it again after a change to the default theme's colours, to
// src/app/icon.svg, or to the words in this file, and commit what it writes.
// (Name a folder to write there instead, to look before replacing anything.)
//
//   src/app/opengraph-image.png       1200 x 630, the link preview
//   src/app/opengraph-image.alt.txt   the words read out in place of it
//   public/icon-192.png               the icon, 192 x 192
//   public/icon-512.png               the icon, 512 x 512
//   public/icon-maskable-512.png      the icon for a mask: background to every
//                                     edge, the mark inside the safe zone
//
// How: each picture is a small HTML page, opened in Playwright's Chromium and
// saved as a screenshot. The pages are built from the site's own data, so no
// colour or key is typed here a second time: the colours of the default theme
// (src/content/themes.ts), the home row and its fingers (src/content/keys.ts,
// src/content/layouts/qwerty.ts) and the icon (src/app/icon.svg).
//
// Fonts: Geist for words and Geist Mono for keys, from the files that come
// inside the `next` package (FONT_FILES below). The site's own fonts, Lexend
// Deca and Roboto Mono, are fetched by next/font while the site is built and
// are in no fixed place on disk, so a script cannot count on them. The Geist
// files are there after every `npm install`, the same on every machine, and
// are put inside the page, so the browser asks no other site for anything.
// A test checks they are still where this script looks.
//
// Needs Node 22.18 or newer, which reads the TypeScript data files as they
// are (it prints one harmless warning about their module type), and Chromium
// for Playwright: `npx playwright install chromium`.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { HOME_CODES, rowKeys } from "../src/content/keys.ts";
import { qwerty } from "../src/content/layouts/qwerty.ts";
import { DEFAULT_THEME_ID, themeById } from "../src/content/themes.ts";

const ROOT = resolve(import.meta.dirname, "..");

/** The site's icon. The install icons are this drawing; the link preview carries it in the wordmark. */
export const ICON_SOURCE = "src/app/icon.svg";

/** Every picture this script writes, with its size in pixels. */
export const IMAGES = [
  { file: "src/app/opengraph-image.png", width: 1200, height: 630 },
  { file: "public/icon-192.png", width: 192, height: 192 },
  { file: "public/icon-512.png", width: 512, height: 512 },
  { file: "public/icon-maskable-512.png", width: 512, height: 512 },
];

/** The one line in the link preview that says what the site is. */
export const OG_TAGLINE = "Free touch-typing lessons";

/** Where Next looks for the words that stand in for the link preview picture. */
export const OG_ALT_FILE = "src/app/opengraph-image.alt.txt";

/** What the link preview shows, for someone who cannot see it. */
export const OG_ALT = `Typid. ${OG_TAGLINE}. A row of keys, A to semicolon, each in the colour of the finger that presses it.`;

/** The fonts the pictures are drawn with: variable fonts, Latin letters, every weight from 100 to 900. */
export const FONT_FILES = {
  sans: "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  mono: "node_modules/next/dist/next-devtools/server/font/geist-mono-latin.woff2",
};

/**
 * A maskable icon may be cut to any shape, but never inside a circle around
 * its middle whose radius is this share of its width (the Web App Manifest
 * specification's "safe zone").
 */
export const MASK_SAFE_RADIUS = 0.4;

/**
 * How large the mark is drawn in the maskable icon, next to the plain icon.
 * At full size it already fits the safe zone, but only just: its furthest
 * point is 36% of the width from the middle. At 0.8 that is 29%, which leaves
 * clear space around the mark when a phone cuts the icon to a circle.
 */
export const MASK_MARK_SCALE = 0.8;

/** The eight bytes every PNG file starts with. */
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * The width and height a PNG file says it has, in pixels. They are in its
 * first chunk, "IHDR", as two four-byte numbers that start at byte 16.
 * @param {Uint8Array} bytes the file, or at least its first 24 bytes
 * @returns {{ width: number, height: number }}
 */
export function pngSize(bytes) {
  const named = (at, text) => [...text].every((letter, i) => bytes[at + i] === letter.charCodeAt(0));
  if (bytes.length < 24 || !PNG_START.every((byte, i) => bytes[i] === byte) || !named(12, "IHDR")) {
    throw new Error("This file is not a PNG.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/**
 * The keys of the home row from the left little finger's key to the right
 * one's: A S D F G H J K L ; on the keyboard most learners have.
 * @returns {{ legend: string, finger: "pinky" | "ring" | "middle" | "index" | "thumb", bump: boolean }[]}
 *   `finger` names the colour in a theme's `fingers`.
 */
export function homeRowKeys() {
  const row = rowKeys("home");
  const first = row.findIndex((key) => key.code === HOME_CODES[0]);
  const last = row.findIndex((key) => key.code === HOME_CODES[HOME_CODES.length - 1]);
  return row.slice(first, last + 1).map((key) => {
    const [plain, shifted] = qwerty.chars[key.code];
    return {
      // A letter key is printed with its capital, as on a real keyboard.
      legend: /[a-z]/.test(plain) ? shifted : plain,
      // "left-index" and "right-index" share one colour: "index".
      finger: key.finger.slice(key.finger.indexOf("-") + 1),
      bump: key.bump === true,
    };
  });
}

/** An SVG drawing, ready to sit in a page: `size` pixels wide and high, and without its <title>. */
function sizedSvg(svg, size) {
  return svg
    .replace(/<title>[^<]*<\/title>\s*/, "")
    .replace(/<svg\b/, `<svg width="${size}" height="${size}"`)
    .trim();
}

/**
 * The page that is the link preview: the wordmark, the line that says what
 * the site is, and the home row with each key in its finger's colour, as the
 * site's own keyboard draws it. Everything is centred, because some previews
 * show only the middle of the picture, and large, because most show it small.
 * @param {object} parts
 * @param {import("../src/content/themes.ts").Theme} parts.theme where every colour comes from
 * @param {string} parts.iconSvg the source of the site's icon
 * @param {ReturnType<typeof homeRowKeys>} parts.keys
 * @param {{ sans: string, mono: string }} parts.fonts the two font files, as base64
 * @returns {string} HTML for a window of 1200 x 630
 */
export function ogPage({ theme, iconSvg, keys, fonts }) {
  const { bg, text } = theme.colors;
  // The site tints a key with 40% of its finger's colour (FINGER_LOOK in src/features/learn/KeyboardVisual.tsx).
  const caps = keys
    .map(
      (key) =>
        `<span class="key" data-part="key" style="background:color-mix(in oklab, ${theme.fingers[key.finger]} 40%, transparent)">` +
        `${key.legend}${key.bump ? '<i data-bump=""></i>' : ""}</span>`,
    )
    .join("\n    ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  @font-face { font-family: "Geist"; font-weight: 100 900; src: url(data:font/woff2;base64,${fonts.sans}) format("woff2"); }
  @font-face { font-family: "Geist Mono"; font-weight: 100 900; src: url(data:font/woff2;base64,${fonts.mono}) format("woff2"); }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  body {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    background: ${bg}; color: ${text};
    font-family: "Geist"; -webkit-font-smoothing: antialiased;
  }
  .wordmark { display: flex; align-items: center; gap: 30px; font-size: 132px; font-weight: 600; line-height: 1; letter-spacing: -0.03em; }
  .wordmark svg { display: block; }
  .wordmark span { padding-bottom: 0.08em; }
  .tagline { margin-top: 34px; font-size: 66px; font-weight: 500; line-height: 1.1; letter-spacing: -0.01em; }
  .keys { margin-top: 70px; display: flex; gap: 12px; font-family: "Geist Mono"; font-size: 48px; font-weight: 500; line-height: 1; }
  .key { position: relative; display: grid; place-items: center; width: 96px; height: 96px; border-radius: 16px; }
  .key i { position: absolute; left: 36%; bottom: 11%; width: 28%; height: 5px; border-radius: 3px; background: currentColor; opacity: 0.6; }
</style>
</head>
<body>
  <div class="wordmark" data-part="wordmark">${sizedSvg(iconSvg, 136)}<span>typid</span></div>
  <p class="tagline" data-part="tagline">${OG_TAGLINE}</p>
  <div class="keys">
    ${caps}
  </div>
</body>
</html>
`;
}

/**
 * The icon redrawn for a mask: its background reaches every edge, and its
 * mark is drawn at `MASK_MARK_SCALE` around the middle so that it stays in the
 * safe zone. The icon must be a background <rect> the size of the viewBox
 * followed by the mark.
 * @param {string} iconSvg the source of the site's icon
 * @returns {string} SVG
 */
export function maskableSvg(iconSvg) {
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(iconSvg);
  if (!box) throw new Error(`${ICON_SOURCE} needs a viewBox that starts at 0 0.`);
  const [width, height] = [Number(box[1]), Number(box[2])];

  const background = /<rect\b[^>]*\/>/.exec(iconSvg);
  const covers = background?.[0].includes(` width="${width}"`) && background[0].includes(` height="${height}"`);
  const end = iconSvg.lastIndexOf("</svg>");
  if (!background || !covers || end < 0) {
    throw new Error(`${ICON_SOURCE} needs a background first: a <rect> ${width} wide and ${height} high, before the mark.`);
  }

  const start = iconSvg.slice(0, background.index);
  const square = background[0].replace(/\s+r[xy]="[^"]*"/g, "");
  const mark = iconSvg.slice(background.index + background[0].length, end).trim();
  const [cx, cy] = [width / 2, height / 2];
  return `${start}${square}
  <g transform="translate(${cx} ${cy}) scale(${MASK_MARK_SCALE}) translate(${-cx} ${-cy})">
  ${mark}
  </g>
</svg>
`;
}

/**
 * A page that is one drawing and nothing else, with no background of its own.
 * @param {string} svg
 * @param {number} size width and height of the drawing, in pixels
 * @returns {string} HTML for a window of `size` x `size`
 */
export function iconPage(svg, size) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>html, body { margin: 0; background: transparent; } svg { display: block; }</style>
</head>
<body>${sizedSvg(svg, size)}</body>
</html>
`;
}

/** @param {string} outRoot the folder the files are written under: the project, unless another is named */
async function main(outRoot) {
  const { chromium } = await import("@playwright/test");
  const iconSvg = readFileSync(join(ROOT, ICON_SOURCE), "utf8");
  const base64 = (file) => readFileSync(join(ROOT, file)).toString("base64");
  const pages = {
    "src/app/opengraph-image.png": ogPage({
      theme: themeById(DEFAULT_THEME_ID),
      iconSvg,
      keys: homeRowKeys(),
      fonts: { sans: base64(FONT_FILES.sans), mono: base64(FONT_FILES.mono) },
    }),
    "public/icon-192.png": iconPage(iconSvg, 192),
    "public/icon-512.png": iconPage(iconSvg, 512),
    "public/icon-maskable-512.png": iconPage(maskableSvg(iconSvg), 512),
  };

  // sRGB, so a colour in the file is the colour in the theme whatever screen this machine has.
  const browser = await chromium.launch({ args: ["--force-color-profile=srgb"] });
  try {
    // Offline: the pages carry all they need, and this makes sure of it.
    const context = await browser.newContext({ offline: true, deviceScaleFactor: 1 });
    for (const { file, width, height } of IMAGES) {
      const page = await context.newPage();
      await page.setViewportSize({ width, height });
      await page.setContent(pages[file]);
      // A font that failed to load would be swapped for another without a word.
      const failed = await page.evaluate(async () => {
        const faces = [...document.fonts];
        await Promise.allSettled(faces.map((face) => face.load()));
        await document.fonts.ready;
        return faces.filter((face) => face.status !== "loaded").map((face) => face.family);
      });
      if (failed.length > 0) throw new Error(`${file}: could not load the font ${failed.join(", ")}.`);

      const png = await page.screenshot({ type: "png", omitBackground: true });
      await page.close();
      const size = pngSize(png);
      if (size.width !== width || size.height !== height) {
        throw new Error(`${file} came out ${size.width} x ${size.height}, not ${width} x ${height}.`);
      }
      mkdirSync(dirname(join(outRoot, file)), { recursive: true });
      writeFileSync(join(outRoot, file), png);
      console.log(`make-brand-images: wrote ${file} (${width} x ${height}, ${Math.round(png.length / 1024)} kB).`);
    }
  } finally {
    await browser.close();
  }

  // No line break at the end: Next puts the whole file into the page's alt text.
  writeFileSync(join(outRoot, OG_ALT_FILE), OG_ALT);
  console.log(`make-brand-images: wrote ${OG_ALT_FILE}.`);
}

// Only when run as a script; the tests import the functions above.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main(resolve(process.argv[2] ?? ROOT));
