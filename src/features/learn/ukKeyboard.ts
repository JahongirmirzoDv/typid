/** Whether the learner has a UK keyboard. A browser cannot say so: it shows in what a few keys type. */
import { useEffect, useState } from "react";
import { codeToChar } from "@/content/keyboard";
import { qwertyUk } from "@/content/layouts";
import { useSettings } from "@/store/settings";
import { safeStorage } from "@/store/storage";
import { changeLayout } from "./changeLayout";
import { isApple } from "./steps/shared";

const storage = safeStorage();

/**
 * Set once the question was answered with No. It is about the keyboard on this
 * desk and not about what was learned, so it is in no backup and never synced.
 * A Yes needs no note: the layout in the settings says it, until somebody else
 * starts clean on this device and has to be asked in their turn.
 */
const NO_KEY = "typid.no-uk-keys";

/** The parts of a `KeyboardEvent` that matter. */
export type KeyPress = Pick<KeyboardEvent, "code" | "key" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey">;

/** The presses that tell a UK keyboard from a US one, by key and character. */
const UK_SIGNS: ReadonlySet<string> = new Set(['Digit2 "', "Quote @", "Digit3 £", "IntlBackslash \\"]);

/**
 * What one press says about the keyboard: a UK one, one that is certainly
 * another (what it typed is on no such key there), or nothing. Apple's UK
 * keyboard has £ on the 3 as well, but " and @ where a US one has them, so on
 * a Mac £ says nothing.
 */
export function signOf(e: KeyPress, apple: boolean): "uk" | "other" | null {
  if (e.ctrlKey || e.altKey || e.metaKey || [...e.key].length !== 1 || e.code === "Space") return null;
  const there = codeToChar(qwertyUk, e.code, e.shiftKey);
  if (there === null) return null;
  // Caps Lock turns a letter round; the key is the same.
  if (e.key.toLowerCase() !== there.toLowerCase()) return "other";
  if (!UK_SIGNS.has(`${e.code} ${e.key}`)) return null;
  return apple && e.key === "£" ? null : "uk";
}

/** A key has shown that the keyboard is another one. German, Spanish and many more have " on the 2 as well. */
let another = false;

/**
 * Whether to ask "Do you have a UK keyboard?": once, and only a learner with
 * US keys in the settings whose own keys have shown a sign of it. `calm` is
 * false while they are typing a text, when the question waits.
 */
export function useUkQuestion(calm: boolean): { open: boolean; answer(yes: boolean): void } {
  const usKeys = useSettings((s) => s.layout === "qwerty" && !s.emulateLayout);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!usKeys) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const sign = signOf(e, isApple());
      if (sign === "other") another = true;
      if (sign !== null) setSeen(!another && storage.getItem(NO_KEY) === null);
    };
    // First in line, because the step may keep the key to itself.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [usKeys]);

  return {
    open: seen && usKeys && calm,
    answer: (yes) => {
      setSeen(false);
      if (yes) void changeLayout("qwerty-uk", Date.now());
      else storage.setItem(NO_KEY, "1");
    },
  };
}

/** For tests. */
export function forgetKeyboard(): void {
  another = false;
  storage.removeItem(NO_KEY);
}
