// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isRealKey, noKeyboard, watchKeyboard } from "./device";

/** The pointers of the device under test. */
let pointers: { coarse: boolean; fine: boolean };

function press(key: string, code: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, code }));
}

beforeEach(() => {
  localStorage.clear();
  pointers = { coarse: true, fine: false };
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("coarse") ? pointers.coarse : pointers.fine,
    addEventListener() {},
    removeEventListener() {},
  }));
});

describe("a real key", () => {
  it("has a place on a keyboard", () => {
    expect(isRealKey(new KeyboardEvent("keydown", { key: "f", code: "KeyF" }))).toBe(true);
    expect(isRealKey(new KeyboardEvent("keydown", { key: "Shift", code: "ShiftLeft" }))).toBe(true);
  });

  it("is not one of the keyboard on the screen, which names no place", () => {
    // Chrome on Android, then Safari on an iPhone, then a word that is still being put together.
    expect(isRealKey(new KeyboardEvent("keydown", { key: "Unidentified", code: "" }))).toBe(false);
    expect(isRealKey(new KeyboardEvent("keydown", { key: "f", code: "Unidentified" }))).toBe(false);
    expect(isRealKey(new KeyboardEvent("keydown", { key: "Process", code: "" }))).toBe(false);
  });
});

describe("a device with no keyboard", () => {
  it("has a touch screen and neither a mouse nor a trackpad", () => {
    expect(noKeyboard()).toBe(true);
    pointers = { coarse: true, fine: true };
    expect(noKeyboard()).toBe(false);
    pointers = { coarse: false, fine: true };
    expect(noKeyboard()).toBe(false);
  });

  it("is one no longer once a real key is pressed, on this visit and on the next", () => {
    const heard = vi.fn();
    const stop = watchKeyboard(heard);
    press("Unidentified", "");
    expect(noKeyboard()).toBe(true);
    expect(heard).not.toHaveBeenCalled();
    press("f", "KeyF");
    expect(noKeyboard()).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    // The next key changes nothing.
    press("j", "KeyJ");
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    expect(noKeyboard()).toBe(false);
  });

  it("remembers the keyboard of a tablet whose trackpad is taken off later", () => {
    pointers = { coarse: true, fine: true };
    const stop = watchKeyboard(() => {});
    press("f", "KeyF");
    stop();
    pointers = { coarse: true, fine: false };
    expect(noKeyboard()).toBe(false);
  });

  it("tells every part of the page that asked", () => {
    const heard = [vi.fn(), vi.fn()];
    const stops = heard.map((listener) => watchKeyboard(listener));
    press("f", "KeyF");
    expect(heard.map((listener) => listener.mock.calls.length)).toEqual([1, 1]);
    for (const stop of stops) stop();
  });

  it("leaves nothing in the browser of a computer without a touch screen", () => {
    pointers = { coarse: false, fine: true };
    const stop = watchKeyboard(() => {});
    press("f", "KeyF");
    stop();
    expect(localStorage).toHaveLength(0);
  });
});
