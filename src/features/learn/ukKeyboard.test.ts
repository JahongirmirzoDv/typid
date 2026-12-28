import { describe, expect, it } from "vitest";
import { codeToChar } from "@/content/keyboard";
import { KEYS, keysOf } from "@/content/keys";
import { qwerty, qwertyUk } from "@/content/layouts";
import { signOf, type KeyPress } from "./ukKeyboard";

const press = (code: string, key: string, shiftKey = false, more: Partial<KeyPress> = {}): KeyPress => ({
  code,
  key,
  shiftKey,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...more,
});

describe("what a key press says about the keyboard", () => {
  it("is a UK one when a mark that moved comes from its UK key", () => {
    expect(signOf(press("Digit2", '"', true), false)).toBe("uk");
    expect(signOf(press("Quote", "@", true), false)).toBe("uk");
    expect(signOf(press("Digit3", "£", true), false)).toBe("uk");
    expect(signOf(press("IntlBackslash", "\\"), false)).toBe("uk");
  });

  it("does not go by £ on a Mac, whose UK keyboard has \" and @ where the US one has them", () => {
    expect(signOf(press("Digit3", "£", true), true)).toBeNull();
    expect(signOf(press("Digit2", "@", true), true)).toBe("other");
    // With a PC keyboard and the British PC layout, a Mac types like any other computer.
    expect(signOf(press("Digit2", '"', true), true)).toBe("uk");
  });

  it("is never a UK one for any key of a US keyboard, with Shift or Caps Lock or without", () => {
    for (const { code, kind } of KEYS) {
      if (kind !== "char") continue;
      for (const shift of [false, true]) {
        const key = codeToChar(qwerty, code, shift)!;
        for (const typed of [key, key.toUpperCase(), key.toLowerCase()]) {
          expect(signOf(press(code, typed, shift), false), `${code} ${typed}`).not.toBe("uk");
        }
      }
    }
    // A US layout on a keyboard with the extra key types \ with that key too, but its 2 gives it away.
    expect(signOf(press("Digit2", "@", true), false)).toBe("other");
    expect(signOf(press("Backslash", "\\"), false)).toBe("other");
  });

  it("is never another one for any key of a UK keyboard", () => {
    for (const { code, kind } of keysOf(qwertyUk)) {
      if (kind !== "char") continue;
      for (const shift of [false, true]) {
        const key = codeToChar(qwertyUk, code, shift)!;
        for (const typed of [key, key.toUpperCase(), key.toLowerCase()]) {
          expect(signOf(press(code, typed, shift), false), `${code} ${typed}`).not.toBe("other");
        }
      }
    }
  });

  it("is another one for the letters of another country, which may have \" on the 2 as well", () => {
    // German: ö is where ; is, z where y is, < on the extra key.
    expect(signOf(press("Semicolon", "ö"), false)).toBe("other");
    expect(signOf(press("KeyY", "z"), false)).toBe("other");
    expect(signOf(press("IntlBackslash", "<"), false)).toBe("other");
  });

  it("says nothing with Ctrl, Alt or Cmd, with a key that has a name, or with no place on a keyboard", () => {
    expect(signOf(press("Digit2", '"', true, { ctrlKey: true }), false)).toBeNull();
    expect(signOf(press("Digit2", '"', true, { altKey: true }), false)).toBeNull();
    expect(signOf(press("Digit2", '"', true, { metaKey: true }), false)).toBeNull();
    expect(signOf(press("Quote", "Dead", true), false)).toBeNull();
    expect(signOf(press("Enter", "Enter"), false)).toBeNull();
    expect(signOf(press("Space", " "), false)).toBeNull();
    expect(signOf(press("Numpad2", "2"), false)).toBeNull();
    // The keyboard on a phone's screen.
    expect(signOf(press("", '"'), false)).toBeNull();
  });
});
