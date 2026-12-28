/** Whether the learner has a keyboard with real keys. A browser cannot say so: it can only be seen in use. */
import { useSyncExternalStore } from "react";
import { isTouchOnly, watchPointers } from "@/features/editor-sim/dom";
import { safeStorage } from "@/store/storage";

const storage = safeStorage();

/**
 * Set once a real key was pressed on this phone or tablet. It is about the
 * device and not about what was learned, so it is in no backup and never synced.
 */
const SEEN_KEY = "typid.keyboard-seen";

/** True for a key with a place on a keyboard. The keyboard on a screen names none: "" on Android, "Unidentified" on an iPhone. */
export function isRealKey(e: KeyboardEvent): boolean {
  return e.code !== "" && e.code !== "Unidentified" && e.key !== "Unidentified";
}

const hasTouch = () => window.matchMedia?.("(any-pointer: coarse)").matches ?? false;
const keyboardSeen = () => storage.getItem(SEEN_KEY) !== null;

/** True on a phone or tablet with only a touch screen, where no real key has been pressed yet. */
export function noKeyboard(): boolean {
  return isTouchOnly() && !keyboardSeen();
}

const listeners = new Set<() => void>();

function onKeyDown(e: KeyboardEvent): void {
  if (!isRealKey(e) || !hasTouch() || keyboardSeen()) return;
  storage.setItem(SEEN_KEY, "1");
  for (const listener of [...listeners]) listener();
}

/** Listens for the first real key, and for a mouse or trackpad that comes or goes. Returns a function that stops. */
export function watchKeyboard(onChange: () => void): () => void {
  // First in line, because another listener may keep a key to itself. Adding it twice is adding it once.
  window.addEventListener("keydown", onKeyDown, true);
  listeners.add(onChange);
  const stop = watchPointers(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) window.removeEventListener("keydown", onKeyDown, true);
    stop();
  };
}

/** `noKeyboard`, kept up to date. False in the prerendered page. */
export function useNoKeyboard(): boolean {
  return useSyncExternalStore(watchKeyboard, noKeyboard, () => false);
}
