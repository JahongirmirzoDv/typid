import { describe, expect, it } from "vitest";
import { paletteShortcut, type KeyPress, type PageState } from "./shortcut";

const key = (k: Partial<KeyPress>): KeyPress => ({
  key: "Escape",
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  repeat: false,
  ...k,
});
const page = (p: Partial<PageState> = {}): PageState => ({ paletteOpen: false, dialogOpen: false, inTextField: false, ...p });

describe("paletteShortcut", () => {
  it("opens on Escape when nothing else is using the key", () => {
    expect(paletteShortcut(key({}), page())).toBe("open");
  });

  it("leaves Escape alone while a dialog is open", () => {
    expect(paletteShortcut(key({}), page({ dialogOpen: true }))).toBeNull();
  });

  it("leaves Escape alone inside a text field", () => {
    expect(paletteShortcut(key({}), page({ inTextField: true }))).toBeNull();
  });

  it("leaves Escape to the palette itself once it is open", () => {
    expect(paletteShortcut(key({}), page({ paletteOpen: true }))).toBeNull();
  });

  it("ignores a held Escape and Escape with a modifier", () => {
    expect(paletteShortcut(key({ repeat: true }), page())).toBeNull();
    expect(paletteShortcut(key({ shiftKey: true }), page())).toBeNull();
    expect(paletteShortcut(key({ ctrlKey: true }), page())).toBeNull();
    expect(paletteShortcut(key({ altKey: true }), page())).toBeNull();
    expect(paletteShortcut(key({ metaKey: true }), page())).toBeNull();
  });

  it("opens on Ctrl+Shift+P and on Cmd+Shift+P, even from a text field", () => {
    expect(paletteShortcut(key({ key: "P", ctrlKey: true, shiftKey: true }), page())).toBe("open");
    expect(paletteShortcut(key({ key: "p", metaKey: true, shiftKey: true }), page())).toBe("open");
    expect(paletteShortcut(key({ key: "P", ctrlKey: true, shiftKey: true }), page({ inTextField: true }))).toBe("open");
  });

  it("closes on the same shortcut when the palette is open", () => {
    expect(paletteShortcut(key({ key: "P", ctrlKey: true, shiftKey: true }), page({ paletteOpen: true }))).toBe("close");
  });

  it("does not open over another dialog", () => {
    expect(paletteShortcut(key({ key: "P", ctrlKey: true, shiftKey: true }), page({ dialogOpen: true }))).toBeNull();
  });

  it("needs both Shift and Ctrl or Cmd, without Alt", () => {
    expect(paletteShortcut(key({ key: "p", ctrlKey: true }), page())).toBeNull();
    expect(paletteShortcut(key({ key: "P", shiftKey: true }), page())).toBeNull();
    expect(paletteShortcut(key({ key: "P", ctrlKey: true, shiftKey: true, altKey: true }), page())).toBeNull();
  });

  it("ignores every other key", () => {
    expect(paletteShortcut(key({ key: "a" }), page())).toBeNull();
    expect(paletteShortcut(key({ key: "Enter" }), page())).toBeNull();
  });
});
