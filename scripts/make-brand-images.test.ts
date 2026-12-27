// @vitest-environment jsdom
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_ID, themeById, type Theme } from "@/content/themes";
import {
  FONT_FILES,
  homeRowKeys,
  ICON_SOURCE,
  iconPage,
  IMAGES,
  MASK_MARK_SCALE,
  MASK_SAFE_RADIUS,
  maskableSvg,
  OG_ALT,
  OG_ALT_FILE,
  OG_TAGLINE,
  ogPage,
  pngSize,
} from "./make-brand-images.mjs";

// The DOM is here to read the pages the script builds. With it on, `new URL(..., import.meta.url)`
// no longer gives a place on disk, so the project folder is found from this file's own folder.
const ROOT = path.resolve(import.meta.dirname, "..");
const pathOf = (file: string) => path.join(ROOT, file);
const bytesOf = (file: string) => readFileSync(pathOf(file));

const EMBER = themeById(DEFAULT_THEME_ID);
const ICON_SVG = readFileSync(pathOf(ICON_SOURCE), "utf8");

type Rgba = [number, number, number, number];

/** "#f5b83d" -> [245, 184, 61, 255]. */
function rgba(hex: string): Rgba {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255, 255];
}

/** The icon's two colours, as its own file has them: the square and the mark drawn on it. */
const ICON_SQUARE = rgba(/<rect[^>]*fill="(#[0-9a-f]{6})"/.exec(ICON_SVG)![1]); // #f5b83d
const ICON_MARK = rgba(/stroke="(#[0-9a-f]{6})"/.exec(ICON_SVG)![1]); // #22252a

/** True when two colours are the same to the eye: every channel within `slack`. */
function near(a: Rgba, b: Rgba, slack = 3): boolean {
  return a.every((channel, i) => Math.abs(channel - b[i]) <= slack);
}

interface Picture {
  width: number;
  height: number;
  at(x: number, y: number): Rgba;
}

/**
 * Reads the pixels of a PNG as Chromium writes one: 8 bits a channel, RGB or
 * RGBA, not interlaced. Each row starts with a filter byte that says how the
 * row was packed (the PNG specification, section 9).
 */
function readPicture(bytes: Buffer): Picture {
  const { width, height } = pngSize(bytes);
  const [depth, colourType, interlace] = [bytes[24], bytes[25], bytes[28]];
  if (depth !== 8 || (colourType !== 2 && colourType !== 6) || interlace !== 0) {
    throw new Error(`A kind of PNG this test cannot read: depth ${depth}, colour type ${colourType}, interlace ${interlace}.`);
  }
  const channels = colourType === 6 ? 4 : 3;

  const packed: Buffer[] = [];
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    if (bytes.toString("latin1", at + 4, at + 8) === "IDAT") packed.push(bytes.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(packed));

  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? pixels[y * stride + i - channels] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + i] : 0;
      const upLeft = y > 0 && i >= channels ? pixels[(y - 1) * stride + i - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const [dl, du, dul] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)];
        guess = dl <= du && dl <= dul ? left : du <= dul ? up : upLeft;
      }
      pixels[y * stride + i] = (raw[y * (stride + 1) + 1 + i] + guess) & 255;
    }
  }
  return {
    width,
    height,
    at(x, y) {
      const i = y * stride + x * channels;
      return [pixels[i], pixels[i + 1], pixels[i + 2], channels === 4 ? pixels[i + 3] : 255];
    },
  };
}

const read = new Map<string, Picture>();

/** The pixels of one of the project's pictures. Read inside a test, so a missing file fails that test and no other. */
function pictureOf(file: string): Picture {
  if (!read.has(file)) read.set(file, readPicture(bytesOf(file)));
  return read.get(file)!;
}

/** True when some pixel of the picture has this colour. */
function shows(picture: Picture, colour: Rgba): boolean {
  for (let y = 0; y < picture.height; y++) {
    for (let x = 0; x < picture.width; x++) if (near(picture.at(x, y), colour)) return true;
  }
  return false;
}

/** The four corners of a picture, clockwise from the top left. */
function corners(picture: Picture): Rgba[] {
  const [right, bottom] = [picture.width - 1, picture.height - 1];
  return [picture.at(0, 0), picture.at(right, 0), picture.at(right, bottom), picture.at(0, bottom)];
}

describe("pngSize", () => {
  it("reads the width and height from the start of a PNG", () => {
    const header = Buffer.from([
      ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], // the eight bytes every PNG starts with
      ...[0, 0, 0, 13], // the first chunk holds 13 bytes
      ...[0x49, 0x48, 0x44, 0x52], // "IHDR"
      ...[0, 0, 0x04, 0xb0], // width: 4 * 256 + 176 = 1200
      ...[0, 0, 0x02, 0x76], // height: 2 * 256 + 118 = 630
    ]);
    expect(pngSize(header)).toEqual({ width: 1200, height: 630 });
  });

  it("refuses a file that is not a PNG", () => {
    expect(() => pngSize(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toThrow(/not a PNG/);
    expect(() => pngSize(Buffer.alloc(0))).toThrow(/not a PNG/);
  });
});

describe("the pictures the script makes", () => {
  it("are the link preview and the three install icons", () => {
    expect(IMAGES).toEqual([
      { file: "src/app/opengraph-image.png", width: 1200, height: 630 },
      { file: "public/icon-192.png", width: 192, height: 192 },
      { file: "public/icon-512.png", width: 512, height: 512 },
      { file: "public/icon-maskable-512.png", width: 512, height: 512 },
    ]);
  });

  it.each(IMAGES)("$file is there, $width by $height", ({ file, width, height }) => {
    expect(existsSync(pathOf(file))).toBe(true);
    expect(pngSize(bytesOf(file))).toEqual({ width, height });
  });

  it("are drawn with fonts that are on this machine", () => {
    // They come with the `next` package. If an upgrade moves them, pick new ones in the script.
    expect(Object.keys(FONT_FILES)).toEqual(["sans", "mono"]);
    for (const file of Object.values(FONT_FILES)) expect(existsSync(pathOf(file)), file).toBe(true);
  });
});

describe("the link preview picture", () => {
  const picture = () => pictureOf("src/app/opengraph-image.png");

  it("is small enough to load at once in a chat", () => {
    // Next stops the build at 8 MB. Flat colour and a few words pack far smaller than that.
    expect(statSync(pathOf("src/app/opengraph-image.png")).size).toBeLessThan(300_000);
  });

  // If one of these two fails after a change to the default theme, run the script again.
  it("has the default theme's background from edge to edge", () => {
    for (const corner of corners(picture())) expect(corner).toEqual(rgba(EMBER.colors.bg));
  });

  it("has its words in the default theme's text colour, beside the site's icon", () => {
    expect(shows(picture(), rgba(EMBER.colors.text))).toBe(true);
    expect(shows(picture(), ICON_SQUARE)).toBe(true);
  });

  it("has alt text that says what is in it", () => {
    expect(OG_ALT_FILE).toBe("src/app/opengraph-image.alt.txt");
    // Next puts the file into the page as it is, so it must not end with a line break.
    expect(readFileSync(pathOf(OG_ALT_FILE), "utf8")).toBe(OG_ALT);
    expect(OG_TAGLINE).toBe("Free touch-typing lessons");
    expect(OG_ALT.startsWith("Typid")).toBe(true);
    expect(OG_ALT).toContain(OG_TAGLINE);
  });
});

describe("homeRowKeys", () => {
  it("gives the ten keys under and between the resting fingers, left to right", () => {
    const keys = homeRowKeys();
    expect(keys.map((k) => k.legend).join(" ")).toBe("A S D F G H J K L ;");
    expect(keys.map((k) => k.finger)).toEqual([
      ...["pinky", "ring", "middle", "index", "index"], // left hand: A S D F G
      ...["index", "index", "middle", "ring", "pinky"], // right hand: H J K L ;
    ]);
  });

  it("marks the two keys with a bump", () => {
    expect(
      homeRowKeys()
        .filter((k) => k.bump)
        .map((k) => k.legend),
    ).toEqual(["F", "J"]);
  });
});

describe("ogPage", () => {
  // A made-up theme, so a colour found in the page can only have come from the theme it was given.
  const theme: Theme = {
    ...EMBER,
    colors: { ...EMBER.colors, bg: "#010203", text: "#040506" },
    fingers: { pinky: "#0a0b0c", ring: "#0d0e0f", middle: "#101112", index: "#131415", thumb: "#161718" },
  };
  const html = ogPage({ theme, iconSvg: ICON_SVG, keys: homeRowKeys(), fonts: { sans: "U0FOUw==", mono: "TU9OTw==" } });
  const page = new DOMParser().parseFromString(html, "text/html");

  it("shows the wordmark, the line that says what the site is, and the home row", () => {
    expect(page.querySelector("[data-part=wordmark]")?.textContent?.trim()).toBe("typid");
    expect(page.querySelector("[data-part=wordmark] svg")).not.toBeNull();
    expect(page.querySelector("[data-part=tagline]")?.textContent?.trim()).toBe(OG_TAGLINE);
    const keys = [...page.querySelectorAll("[data-part=key]")];
    expect(keys.map((k) => k.textContent?.trim()).join(" ")).toBe("A S D F G H J K L ;");
    expect(page.querySelectorAll("[data-part=key] [data-bump]")).toHaveLength(2);
  });

  it("takes its colours from the theme it is given", () => {
    for (const colour of ["#010203", "#040506"]) expect(html).toContain(colour);
    // One colour per finger; the thumbs press no key of the home row.
    for (const colour of ["#0a0b0c", "#0d0e0f", "#101112", "#131415"]) expect(html).toContain(colour);
    expect(html).not.toContain("#161718");
    // Nothing of the real default theme is typed into the page a second time.
    // (Its background and accent are not looked for: the icon's own drawing has them.)
    for (const colour of [EMBER.colors.text, ...Object.values(EMBER.fingers)]) expect(html).not.toContain(colour);
  });

  it("carries its fonts inside the page and asks no other site for anything", () => {
    expect(html).toContain("url(data:font/woff2;base64,U0FOUw==)");
    expect(html).toContain("url(data:font/woff2;base64,TU9OTw==)");
    // The only address in the page is the name every SVG carries; it is never fetched.
    expect(html.replaceAll("http://www.w3.org/2000/svg", "")).not.toMatch(/https?:|\/\//);
  });
});

describe("the install icons", () => {
  /** How far the mark reaches from the middle of the picture, in pixels. */
  function reachOfMark(picture: Picture): number {
    const middle = (picture.width - 1) / 2;
    let reach = 0;
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        if (near(picture.at(x, y), ICON_MARK, 40)) reach = Math.max(reach, Math.hypot(x - middle, y - middle));
      }
    }
    return reach;
  }

  it("iconPage draws the icon at the size asked for, on nothing", () => {
    const page = new DOMParser().parseFromString(iconPage(ICON_SVG, 192), "text/html");
    const svg = page.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("192");
    expect(svg?.getAttribute("height")).toBe("192");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 64 64");
    expect(page.querySelectorAll("path")).toHaveLength(2);
  });

  it.each(["public/icon-192.png", "public/icon-512.png"])("%s is the site's icon: a rounded square with clear corners", (file) => {
    const picture = pictureOf(file);
    for (const corner of corners(picture)) expect(corner[3]).toBe(0);
    // The middle of the top edge is inside the square.
    expect(picture.at(picture.width / 2, 1)).toEqual(ICON_SQUARE);
    expect(reachOfMark(picture)).toBeGreaterThan(0);
  });

  describe("maskableSvg", () => {
    it("fills the whole square, so a mask of any shape cuts only background", () => {
      const svg = new DOMParser().parseFromString(maskableSvg(ICON_SVG), "image/svg+xml");
      const original = new DOMParser().parseFromString(ICON_SVG, "image/svg+xml");
      const background = svg.querySelector("rect");
      // The icon's own square has round corners (rx); this one has none, and is the same colour.
      expect(original.querySelector("rect")?.getAttribute("rx")).toBe("14");
      expect(background?.hasAttribute("rx")).toBe(false);
      expect(background?.getAttribute("width")).toBe("64");
      expect(background?.getAttribute("height")).toBe("64");
      expect(background?.getAttribute("fill")).toBe(original.querySelector("rect")?.getAttribute("fill"));
    });

    it("draws the mark smaller, around the middle, and changes nothing else about it", () => {
      const svg = new DOMParser().parseFromString(maskableSvg(ICON_SVG), "image/svg+xml");
      const original = new DOMParser().parseFromString(ICON_SVG, "image/svg+xml");
      const shrunk = svg.querySelector("svg > g");
      expect(MASK_MARK_SCALE).toBe(0.8);
      // Move the middle (32, 32) to the corner, shrink, move it back.
      expect(shrunk?.getAttribute("transform")).toBe("translate(32 32) scale(0.8) translate(-32 -32)");
      expect([...svg.querySelectorAll("path")].map((p) => p.getAttribute("d"))).toEqual(
        [...original.querySelectorAll("path")].map((p) => p.getAttribute("d")),
      );
      expect(svg.querySelectorAll("path")).toHaveLength(2);
    });

    it("refuses an icon it does not know how to redraw", () => {
      const svg = (inside: string, box = ' viewBox="0 0 64 64"') => `<svg xmlns="http://www.w3.org/2000/svg"${box}>${inside}</svg>`;
      // No background at all, and a first <rect> that is not the whole square.
      expect(() => maskableSvg(svg('<path d="M0 0h64"/>'))).toThrow(/background/);
      expect(() => maskableSvg(svg('<rect width="32" height="64"/><path d="M0 0h64"/>'))).toThrow(/background/);
      expect(() => maskableSvg(svg('<rect x="8" stroke-width="64" width="48" height="64"/>'))).toThrow(/background/);
      // No box to measure the middle and the edges from.
      expect(() => maskableSvg(svg('<rect width="64" height="64"/>', ""))).toThrow(/viewBox/);
    });
  });

  describe("public/icon-maskable-512.png", () => {
    const picture = () => pictureOf("public/icon-maskable-512.png");

    it("is background right up to every edge", () => {
      for (const corner of corners(picture())) expect(corner).toEqual(ICON_SQUARE);
      // The middle of each edge: top, right, bottom, left.
      for (const [x, y] of [
        [256, 0],
        [511, 256],
        [256, 511],
        [0, 256],
      ]) {
        expect(picture().at(x, y)).toEqual(ICON_SQUARE);
      }
    });

    it("keeps the mark inside the safe zone", () => {
      // A mask may cut everything outside a circle around the middle whose radius is 40% of the width.
      expect(MASK_SAFE_RADIUS).toBe(0.4);
      const safe = MASK_SAFE_RADIUS * 512; // 204.8 px
      // In the icon's own 64 units the mark reaches furthest at the end of its foot, (45, 51):
      // 13 right of the middle and 19 below it, so sqrt(13² + 19²) = sqrt(530) = 23.02 units away.
      // Drawn at 0.8 that is 18.42 units, and a unit is 512 / 64 = 8 px: 147.4 px.
      const reach = reachOfMark(picture());
      expect(reach).toBeGreaterThan(145);
      expect(reach).toBeLessThan(150);
      expect(reach).toBeLessThan(safe);
    });
  });
});
