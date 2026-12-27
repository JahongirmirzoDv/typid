/**
 * Draws the picture of a result that a learner shares, in the colours and
 * fonts of their current theme. The words come from `share.ts`; this file only
 * places them. The picture carries no name and no date.
 */
import { box, fitFontSize, type CertificateLook } from "@/features/motivation/certificateCanvas";
import type { ShareCardText } from "./share";

/** The size most sites and chat apps show a shared picture at. */
export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;

/** Clear space between the picture's edge and everything written on it. */
const EDGE = 72;
/** The speed is drawn this large when it fits, and never smaller than the smallest size. */
const SPEED_SIZE = 248;
const SPEED_MIN_SIZE = 96;

/** `text` cut short and ended with "…" so that it is no wider than `maxWidth`; unchanged when it already fits. */
export function clipText(text: string, maxWidth: number, measure: (s: string) => number): string {
  if (measure(text) <= maxWidth) return text;
  const chars = [...text];
  const cutAt = (n: number) => `${chars.slice(0, n).join("").trimEnd()}…`;
  let keep = chars.length - 1;
  while (keep > 0 && measure(cutAt(keep)) > maxWidth) keep--;
  return cutAt(keep);
}

/**
 * The font strings the picture uses, for `document.fonts.load()`. They are the
 * faces the result screen itself is set in, so they are normally loaded already.
 */
export function shareCardFonts(look: CertificateLook): string[] {
  return [`400 ${SPEED_SIZE}px ${look.mono}`, `400 30px ${look.sans}`, `500 64px ${look.sans}`, `600 40px ${look.sans}`];
}

/** Draws the whole picture, replacing whatever the canvas showed. The canvas must be SHARE_WIDTH × SHARE_HEIGHT. */
export function drawShareCard(ctx: CanvasRenderingContext2D, card: ShareCardText, look: CertificateLook): void {
  const W = SHARE_WIDTH;
  const H = SHARE_HEIGHT;
  const inner = W - 2 * EDGE;
  const measure = (s: string) => ctx.measureText(s).width;
  /** Sets the largest font from `max` down to `min` at which `text` fits in `maxWidth`, and returns the text cut to fit. */
  const fit = (text: string, face: string, family: string, maxWidth: number, max: number, min: number): string => {
    const size = fitFontSize(
      (s) => {
        ctx.font = `${face} ${s}px ${family}`;
        return measure(text);
      },
      maxWidth,
      max,
      min,
    );
    ctx.font = `${face} ${size}px ${family}`;
    return clipText(text, maxWidth, measure);
  };

  ctx.save();
  ctx.fillStyle = look.bg;
  ctx.fillRect(0, 0, W, H);

  // Frame.
  ctx.strokeStyle = look.line;
  ctx.lineWidth = 2;
  box(ctx, 24, 24, W - 48, H - 48, 24);
  ctx.stroke();

  // The site's mark and wordmark, top left; its host name, top right.
  const mark = 56;
  const headerY = EDGE + mark / 2 + 2;
  ctx.fillStyle = look.main;
  box(ctx, EDGE, EDGE, mark, mark, 12);
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = look.onMain;
  ctx.font = `400 34px ${look.mono}`;
  ctx.fillText("t", EDGE + mark / 2, headerY);
  ctx.textAlign = "left";
  ctx.fillStyle = look.text;
  ctx.font = `600 40px ${look.sans}`;
  const wordmarkX = EDGE + mark + 18;
  ctx.fillText("typid", wordmarkX, headerY);
  const hostRoom = W - EDGE - (wordmarkX + measure("typid") + 48);
  ctx.textAlign = "right";
  ctx.fillStyle = look.sub;
  const host = fit(card.host, "400", look.sans, hostRoom, 28, 16);
  ctx.fillText(host, W - EDGE, headerY);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // The speed, as large as fits, with its unit after it on the same line.
  const unitFont = `500 64px ${look.sans}`;
  const unitGap = 28;
  ctx.font = unitFont;
  const unitWidth = measure("wpm");
  // With no accuracy under it, the speed sits lower so the picture stays balanced.
  const speedY = card.accuracy === null ? 446 : 410;
  ctx.fillStyle = look.main;
  const speed = fit(card.wpm, "400", look.mono, inner - unitGap - unitWidth, SPEED_SIZE, SPEED_MIN_SIZE);
  ctx.fillText(speed, EDGE, speedY);
  const speedWidth = measure(speed);
  ctx.fillStyle = look.sub;
  ctx.font = unitFont;
  ctx.fillText("wpm", EDGE + speedWidth + unitGap, speedY);

  if (card.accuracy !== null) {
    const accuracyY = 506;
    ctx.fillStyle = look.text;
    ctx.font = `400 76px ${look.mono}`;
    ctx.fillText(card.accuracy, EDGE, accuracyY);
    const accuracyWidth = measure(card.accuracy);
    ctx.fillStyle = look.sub;
    ctx.font = `400 40px ${look.sans}`;
    ctx.fillText("accuracy", EDGE + accuracyWidth + 20, accuracyY);
  }

  // What was typed, in the words the result screen uses.
  ctx.fillStyle = look.sub;
  const label = fit(card.typeLabel, "400", look.sans, inner, 30, 20);
  ctx.fillText(label, EDGE, H - 64);

  ctx.restore();
}
