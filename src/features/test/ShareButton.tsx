"use client";

import { Share2 } from "lucide-react";
import { useRef } from "react";
import { readLook } from "@/features/motivation/certificateCanvas";
import { Button, toast } from "@/ui";
import { SHARE_TITLE, shareCardText, shareFileName, shareText, type ResultFigures, type ShareCardText } from "./share";
import { SHARE_HEIGHT, SHARE_WIDTH, drawShareCard, shareCardFonts } from "./shareCard";

const PNG = "image/png";
/** A share sheet opens only soon after a press, so a font that is slow to arrive is not waited for longer than this. */
const FONT_WAIT_MS = 800;

/**
 * Waits for any of the picture's fonts that is still on its way. They are the
 * fonts of the result screen, served by this site, so they are normally there
 * already and nothing is waited for.
 */
async function fontsReady(fonts: readonly string[]): Promise<void> {
  const set = document.fonts;
  if (!set) return;
  try {
    if (fonts.every((font) => set.check(font))) return;
    await Promise.race([
      Promise.all(fonts.map((font) => set.load(font))),
      new Promise((resolve) => window.setTimeout(resolve, FONT_WAIT_MS)),
    ]);
  } catch {
    // A font that will not load is no reason to refuse the picture: the browser draws with the next one in its list.
  }
}

/** Draws the picture in the current theme and returns it as a PNG, or `null` where the browser cannot make one. */
async function makePicture(card: ShareCardText): Promise<Blob | null> {
  const look = readLook();
  await fontsReady(shareCardFonts(look));
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawShareCard(ctx, card, look);
  // Straight from the canvas: no request is made, to this site or any other.
  return new Promise((resolve) => canvas.toBlob(resolve, PNG));
}

/** Saves the picture to the device, the way the certificate page does. */
function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** True where the device's share sheet takes this file. */
function canShareFile(file: File): boolean {
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * True for the errors of a share sheet that are no fault: the learner closed
 * it without sharing, or an earlier one is still open.
 */
function nothingToSay(error: unknown): boolean {
  const name = (error as { name?: unknown } | null)?.name;
  return name === "AbortError" || name === "InvalidStateError";
}

/**
 * Makes a picture of a result and hands it to the device's share sheet, or
 * downloads it where a file cannot be shared. The picture is made only when
 * the button is pressed.
 */
export function ShareButton({ figures, typeLabel }: { figures: ResultFigures; typeLabel: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);

  const share = async () => {
    // One picture at a time, however often the button is pressed.
    if (busy.current) return;
    busy.current = true;
    const button = buttonRef.current;
    const hadFocus = button !== null && document.activeElement === button;
    try {
      const name = shareFileName(figures);
      let blob: Blob | null = null;
      try {
        blob = await makePicture(shareCardText(figures, typeLabel));
      } catch {
        // Told below, like a browser that hands back no picture.
      } finally {
        // Only the drawing is guarded. A share sheet may never say that it was closed, and the
        // button has to work again after that.
        busy.current = false;
      }
      if (!blob) {
        toast("The picture could not be made. Please try again.", "error");
        return;
      }

      const file = new File([blob], name, { type: PNG });
      if (!canShareFile(file)) {
        download(blob, name);
        toast("Your result is saved as a picture. Look in your downloads.");
        return;
      }
      try {
        await navigator.share({ files: [file], title: SHARE_TITLE, text: shareText(figures) });
      } catch (error) {
        if (nothingToSay(error)) return;
        download(blob, name);
        toast("Sharing did not work here. Your result is saved as a picture instead. Look in your downloads.");
      }
    } finally {
      // A share sheet can leave the page with nothing in focus. Someone who pressed the button
      // from the keyboard comes back to it, unless they have already moved on to something else.
      const active = document.activeElement;
      if (hadFocus && button?.isConnected && (!active || active === document.body)) button.focus({ preventScroll: true });
    }
  };

  return (
    <Button ref={buttonRef} onClick={() => void share()} aria-label="Share this result as a picture">
      <Share2 aria-hidden size={16} />
      Share
    </Button>
  );
}
