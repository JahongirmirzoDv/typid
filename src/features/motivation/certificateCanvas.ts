/**
 * Draws a certificate on a canvas in the colours and fonts of the learner's
 * current theme. The words come from `certificate.ts`; this file only places
 * them. Call from effects and event handlers: it reads the page's styles.
 */
import type { CertificateText } from "./certificate";

/** A4 landscape at 150 dots per inch. */
export const CERT_WIDTH = 1754;
export const CERT_HEIGHT = 1240;

/** The colours and font families a certificate is drawn with. */
export interface CertificateLook {
  bg: string;
  line: string;
  text: string;
  sub: string;
  main: string;
  onMain: string;
  /** CSS font-family lists, as `font-family` would take them. */
  sans: string;
  mono: string;
}

/** Splits `text` into lines no wider than `maxWidth`, breaking only between words. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The largest whole font size from `max` down to `min` at which the text is
 * no wider than `maxWidth`. `widthAt` measures the text at a given size.
 */
export function fitFontSize(widthAt: (size: number) => number, maxWidth: number, max: number, min: number): number {
  for (let size = max; size > min; size--) {
    if (widthAt(size) <= maxWidth) return size;
  }
  return min;
}

/** A CSS font-family value with its variables resolved, so a canvas can use it. */
function resolveFamily(value: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.style.fontFamily = value;
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  return family || fallback;
}

/** Reads the current theme's colours and fonts from the page. */
export function readLook(): CertificateLook {
  const root = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  const token = (name: string, fallback: string) => root.getPropertyValue(name).trim() || fallback;
  const text = token("--text", body.color);
  const bg = token("--bg", body.backgroundColor);
  return {
    bg,
    line: token("--line", text),
    text,
    sub: token("--sub", text),
    main: token("--main", text),
    onMain: token("--on-main", bg),
    sans: resolveFamily("var(--font-ui)", "sans-serif"),
    mono: resolveFamily("var(--font-typing)", "monospace"),
  };
}

/** The font strings the certificate uses, for `document.fonts.load()`. */
export function certificateFonts(look: CertificateLook): string[] {
  return [`400 34px ${look.sans}`, `500 48px ${look.sans}`, `600 104px ${look.sans}`, `500 32px ${look.mono}`];
}

/** Starts a path of a rectangle with rounded corners, or square ones where the browser cannot round them. */
export function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
}

/** Draws the whole certificate, replacing whatever the canvas showed. The canvas must be CERT_WIDTH × CERT_HEIGHT. */
export function drawCertificate(ctx: CanvasRenderingContext2D, text: CertificateText, look: CertificateLook): void {
  const W = CERT_WIDTH;
  const H = CERT_HEIGHT;
  const centre = W / 2;
  const edge = 112;
  const measure = (s: string) => ctx.measureText(s).width;

  ctx.save();
  ctx.fillStyle = look.bg;
  ctx.fillRect(0, 0, W, H);

  // Frame.
  ctx.strokeStyle = look.line;
  ctx.lineWidth = 3;
  box(ctx, 48, 48, W - 96, H - 96, 28);
  ctx.stroke();

  // The site's mark, top left; the issue date, top right.
  const mark = 64;
  ctx.fillStyle = look.main;
  box(ctx, edge, edge, mark, mark, 12);
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = look.onMain;
  ctx.font = `500 40px ${look.mono}`;
  ctx.fillText("t", edge + mark / 2, edge + mark / 2 + 2);
  ctx.textAlign = "left";
  ctx.fillStyle = look.text;
  ctx.font = `600 44px ${look.sans}`;
  ctx.fillText("typid", edge + mark + 20, edge + mark / 2 + 2);
  ctx.textAlign = "right";
  ctx.fillStyle = look.sub;
  ctx.font = `400 26px ${look.sans}`;
  ctx.fillText(text.issued, W - edge, edge + mark / 2 + 2);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Heading, in spaced capitals where the browser can space letters.
  ctx.fillStyle = look.sub;
  ctx.font = `500 30px ${look.sans}`;
  ctx.letterSpacing = "8px";
  ctx.fillText(text.heading.toUpperCase(), centre, 372);
  ctx.letterSpacing = "0px";

  // The name, as large as fits.
  const nameSize = fitFontSize(
    (size) => {
      ctx.font = `600 ${size}px ${look.sans}`;
      return measure(text.name);
    },
    W - 2 * 180,
    104,
    44,
  );
  ctx.fillStyle = look.text;
  ctx.font = `600 ${nameSize}px ${look.sans}`;
  ctx.fillText(text.name, centre, 520);

  ctx.fillStyle = look.main;
  box(ctx, centre - 60, 566, 120, 6, 3);
  ctx.fill();

  ctx.fillStyle = look.sub;
  ctx.font = `400 34px ${look.sans}`;
  ctx.fillText(text.completed, centre, 662);

  ctx.fillStyle = look.text;
  ctx.font = `500 48px ${look.sans}`;
  const milestone = wrapText(text.milestone, W - 2 * 220, measure);
  let y = 744;
  for (const line of milestone) {
    ctx.fillText(line, centre, y);
    y += 64;
  }

  if (text.result) {
    const resultSize = fitFontSize(
      (size) => {
        ctx.font = `500 ${size}px ${look.mono}`;
        return measure(text.result ?? "");
      },
      W - 2 * 160,
      32,
      20,
    );
    ctx.fillStyle = look.main;
    ctx.font = `500 ${resultSize}px ${look.mono}`;
    ctx.fillText(text.result, centre, y + 48);
  }

  // The notice that this certificate is self-issued, always in full.
  ctx.fillStyle = look.sub;
  ctx.font = `400 23px ${look.sans}`;
  const notice = wrapText(text.disclaimer, W - 2 * 260, measure);
  let noticeY = H - 96 - 34 * notice.length;
  for (const line of notice) {
    ctx.fillText(line, centre, noticeY);
    noticeY += 34;
  }

  ctx.restore();
}
