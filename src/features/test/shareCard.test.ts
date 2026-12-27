import { describe, expect, it } from "vitest";
import type { CertificateLook } from "@/features/motivation/certificateCanvas";
import type { ShareCardText } from "./share";
import { SHARE_HEIGHT, SHARE_WIDTH, clipText, drawShareCard, shareCardFonts } from "./shareCard";

/** A theme whose every colour is a different word, so a test can tell which one was used. */
const LOOK: CertificateLook = {
  bg: "BG",
  line: "LINE",
  text: "TEXT",
  sub: "SUB",
  main: "MAIN",
  onMain: "ON-MAIN",
  sans: "Sans",
  mono: "Mono",
};

const CARD: ShareCardText = { wpm: "62", accuracy: "97%", typeLabel: "time 30 · top 200", host: "typid.app" };

interface Drawn {
  op: "fillRect" | "fill" | "stroke" | "fillText";
  text?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  font: string;
  colour: string;
  align: string;
}

/** The size in a canvas font string: "400 240px Mono" is 240. */
const sizeOf = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 10);
/** The weight and family of a font string, without its size: "400 Mono". */
const faceOf = (font: string) => font.replace(/\s*\d+(?:\.\d+)?px/, "");
/** The stand-in's ruler: every character is 0.6 of the font size wide, about what a monospace font is. */
const widthOf = (text: string, font: string) => text.length * sizeOf(font) * 0.6;

/** A stand-in for the canvas context that writes down everything it is asked to draw. */
function recorder() {
  const drawn: Drawn[] = [];
  const order: string[] = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    lineWidth: 1,
    save: () => void order.push("save"),
    restore: () => void order.push("restore"),
    beginPath: () => undefined,
    roundRect: () => undefined,
    rect: () => undefined,
    fillRect(x: number, y: number, w: number, h: number) {
      order.push("fillRect");
      drawn.push({ op: "fillRect", x, y, w, h, font: this.font, colour: this.fillStyle, align: this.textAlign });
    },
    fill() {
      order.push("fill");
      drawn.push({ op: "fill", font: this.font, colour: this.fillStyle, align: this.textAlign });
    },
    stroke() {
      order.push("stroke");
      drawn.push({ op: "stroke", font: this.font, colour: this.strokeStyle, align: this.textAlign });
    },
    fillText(text: string, x: number, y: number) {
      order.push("fillText");
      drawn.push({ op: "fillText", text, x, y, font: this.font, colour: this.fillStyle, align: this.textAlign });
    },
    measureText(text: string) {
      return { width: widthOf(text, this.font) };
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, drawn, order };
}

function draw(card: ShareCardText = CARD) {
  const r = recorder();
  drawShareCard(r.ctx, card, LOOK);
  const texts = r.drawn.filter((d) => d.op === "fillText");
  const find = (text: string) => {
    const hit = texts.find((d) => d.text === text);
    if (!hit) throw new Error(`"${text}" was not drawn; drawn: ${texts.map((d) => d.text).join(" | ")}`);
    return hit;
  };
  return { ...r, texts, find };
}

/** Where a piece of text starts and ends from left to right, by the stand-in's ruler. */
function span(d: Drawn): [number, number] {
  const width = widthOf(d.text ?? "", d.font);
  const x = d.x ?? 0;
  if (d.align === "right") return [x - width, x];
  if (d.align === "center") return [x - width / 2, x + width / 2];
  return [x, x + width];
}

describe("the share picture", () => {
  it("is 1200 by 630, the size link previews use", () => {
    expect([SHARE_WIDTH, SHARE_HEIGHT]).toEqual([1200, 630]);
  });

  it("paints the whole picture in the theme's background before anything else", () => {
    const { drawn, order } = draw();
    expect(order[0]).toBe("save");
    expect(order.at(-1)).toBe("restore");
    expect(drawn[0]).toMatchObject({ op: "fillRect", x: 0, y: 0, w: 1200, h: 630, colour: "BG" });
  });

  it("says the speed with wpm, the accuracy, the test, the wordmark and the host, and nothing else", () => {
    const { texts } = draw();
    // "t" is the letter inside the site's mark.
    expect(texts.map((d) => d.text).sort()).toEqual(
      ["62", "wpm", "97%", "accuracy", "time 30 · top 200", "t", "typid", "typid.app"].sort(),
    );
  });

  it("draws the speed larger than everything else, in the theme's main colour and typing font", () => {
    const { texts, find } = draw();
    const speed = find("62");
    expect(speed.colour).toBe("MAIN");
    expect(speed.font).toContain("Mono");
    expect(sizeOf(speed.font)).toBeGreaterThanOrEqual(200);
    for (const other of texts.filter((d) => d !== speed)) {
      // The next largest is the accuracy; the speed is at least twice its size.
      expect(sizeOf(speed.font)).toBeGreaterThanOrEqual(2 * sizeOf(other.font));
    }
  });

  it("puts wpm on the same line as the speed, after it", () => {
    const { find } = draw();
    const speed = find("62");
    const unit = find("wpm");
    expect(unit.y).toBe(speed.y);
    expect(span(unit)[0]).toBeGreaterThan(span(speed)[1]);
  });

  it("uses only the colours of the theme", () => {
    const { drawn } = draw();
    const allowed = new Set(["BG", "LINE", "TEXT", "SUB", "MAIN", "ON-MAIN"]);
    expect(drawn.length).toBeGreaterThan(8);
    for (const d of drawn) expect(allowed.has(d.colour), `${d.op} ${d.text ?? ""} used "${d.colour}"`).toBe(true);
    // The mark: a block of the main colour with the letter in the colour made to sit on it.
    expect(drawn.some((d) => d.op === "fill" && d.colour === "MAIN")).toBe(true);
    expect(drawn.find((d) => d.text === "t")?.colour).toBe("ON-MAIN");
  });

  it("uses only the theme's two fonts, and lists each face it draws with for loading", () => {
    const { texts } = draw();
    const listed = new Set(shareCardFonts(LOOK).map(faceOf));
    for (const d of texts) {
      expect(/ (Sans|Mono)$/.test(d.font), `"${d.text}" used ${d.font}`).toBe(true);
      expect(listed.has(faceOf(d.font)), `"${d.text}" used ${d.font}, which shareCardFonts does not list`).toBe(true);
    }
  });

  it("leaves accuracy out for zen", () => {
    const { texts } = draw({ ...CARD, accuracy: null, typeLabel: "zen" });
    expect(texts.map((d) => d.text).sort()).toEqual(["62", "wpm", "zen", "t", "typid", "typid.app"].sort());
  });

  it("keeps every word inside the picture, with room at the edges", () => {
    for (const card of [CARD, { ...CARD, wpm: "7" }, { ...CARD, wpm: "248", accuracy: "100%" }]) {
      const { texts } = draw(card);
      for (const d of texts) {
        const [left, right] = span(d);
        expect(left, `"${d.text}" starts at ${left}`).toBeGreaterThanOrEqual(48);
        expect(right, `"${d.text}" ends at ${right}`).toBeLessThanOrEqual(1200 - 48);
        expect(d.y).toBeGreaterThan(48);
        expect(d.y).toBeLessThan(630 - 48);
      }
    }
  });

  it("makes a speed with many figures smaller, so it and wpm still fit", () => {
    // Zen will take pasted text, so a speed can be very large. Eight figures at the usual size
    // would be 8 × 248 × 0.6 = 1190 wide: wider than the 1056 between the edges before "wpm" is added.
    const { find } = draw({ ...CARD, wpm: "12345678", accuracy: null });
    const speed = find("12345678");
    const unit = find("wpm");
    expect(sizeOf(speed.font)).toBeLessThan(sizeOf(draw().find("62").font));
    expect(span(unit)[1]).toBeLessThanOrEqual(1200 - 48);
  });

  it("makes a long test label smaller until it fits", () => {
    // 62 characters: at the usual 30px they are 62 × 30 × 0.6 = 1116 wide, more than the 1056 between the edges.
    const label = "key drill · a s d f g h j k l ; q w e r t y u i o p · 1 minute";
    const normal = sizeOf(draw().find(CARD.typeLabel).font);
    const { find } = draw({ ...CARD, typeLabel: label });
    const drawnLabel = find(label);
    expect(sizeOf(drawnLabel.font)).toBeLessThan(normal);
    expect(span(drawnLabel)[1]).toBeLessThanOrEqual(1200 - 48);
  });

  it("cuts a label short with … when even the smallest size is too wide", () => {
    const label = "x".repeat(400);
    const { texts } = draw({ ...CARD, typeLabel: label });
    const drawnLabel = texts.find((d) => d.text?.startsWith("xxx"));
    expect(drawnLabel?.text?.endsWith("…")).toBe(true);
    expect(span(drawnLabel as Drawn)[1]).toBeLessThanOrEqual(1200 - 48);
  });
});

describe("clipText", () => {
  /** Every character is 10 units wide. */
  const measure = (s: string) => s.length * 10;

  it("leaves a text that fits alone", () => {
    expect(clipText("time 30", 70, measure)).toBe("time 30");
  });

  it("cuts a text that is too wide and ends it with …", () => {
    // 60 wide holds six characters: five of the text and the "…".
    expect(clipText("abcdefghij", 60, measure)).toBe("abcde…");
  });

  it("does not leave a space before the …", () => {
    // Six characters would be "time " and "…": the space goes.
    expect(clipText("time 30", 60, measure)).toBe("time…");
  });
});

describe("shareCardFonts", () => {
  it("names fonts from the theme's two families only", () => {
    const fonts = shareCardFonts(LOOK);
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) expect(font).toMatch(/^\d{3} \d+px (Sans|Mono)$/);
  });
});
