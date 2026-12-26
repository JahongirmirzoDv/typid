/** The few places the practice editor has to ask the browser something. */

/**
 * Types text at the cursor the way a key press would, so the box's own undo
 * still knows about it. Falls back to a plain replacement where the browser
 * refuses the editing command.
 */
export function typeInto(el: HTMLTextAreaElement, text: string): void {
  let typed = false;
  try {
    typed = document.execCommand("insertText", false, text);
  } catch {
    typed = false;
  }
  if (typed) return;
  el.setRangeText(text, el.selectionStart, el.selectionEnd, "end");
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Lets the browser undo a run of keys in one go, as it does in any other text box.
 *
 * After every change to a text box it renders, React writes the box's default
 * text again. The write changes nothing here, but Chromium takes it for an edit
 * from outside and ends its undo group: nine presses of Backspace would need
 * nine presses of undo, and one undo would take back a single typed letter.
 * So the box is made to ignore that write. Its default text can still be read.
 * (React watches `value` on its text boxes with the same kind of property.)
 */
export function keepUndoWhole(el: HTMLTextAreaElement): void {
  const real = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "defaultValue");
  if (!real?.get) return;
  const read = real.get;
  Object.defineProperty(el, "defaultValue", { configurable: true, enumerable: true, get: () => read.call(el), set: () => {} });
}

/** The platform name the browser reports, e.g. "MacIntel", "Win32", "macOS". */
export function devicePlatform(): string {
  if (typeof navigator === "undefined") return "";
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return nav.userAgentData?.platform || nav.platform || "";
}

const COARSE = "(any-pointer: coarse)";
const FINE = "(any-pointer: fine)";

/** True on a phone or tablet with nothing but a touch screen attached. */
export function isTouchOnly(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(COARSE).matches && !window.matchMedia(FINE).matches;
}

/** Calls back when a mouse, trackpad or touch screen is attached or removed. */
export function watchPointers(onChange: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const queries = [window.matchMedia(COARSE), window.matchMedia(FINE)];
  for (const q of queries) q.addEventListener("change", onChange);
  return () => {
    for (const q of queries) q.removeEventListener("change", onChange);
  };
}
