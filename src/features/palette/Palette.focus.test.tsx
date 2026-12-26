// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Palette } from "./Palette";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {} }),
  usePathname: () => "/",
}));
vi.mock("@/store/backup", () => ({ downloadBackup: () => Promise.resolve() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ------------------------------------------------------------ a browser's modal dialog

/** What the stand-in dialog saw each time it was closed. */
interface Closing {
  searchBoxOnPage: boolean;
  searchBoxHadFocus: boolean;
}
let closings: Closing[] = [];

type DialogMethods = { showModal?: () => void; close?: () => void };
const proto = HTMLDialogElement.prototype as unknown as DialogMethods;

/**
 * jsdom has no modal dialogs. This stand-in does what Chromium does, including
 * the part that goes wrong: when the dialog closes, focus goes back to the
 * field that had it, but the text cursor is not put back in that field. In the
 * browser the field then has focus and keys type nothing.
 */
function installDialog() {
  let before: Element | null = null;
  proto.showModal = function (this: HTMLDialogElement) {
    before = document.activeElement;
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    const box = this.querySelector("input");
    closings.push({ searchBoxOnPage: box !== null, searchBoxHadFocus: box !== null && document.activeElement === box });
    this.removeAttribute("open");
    if (before instanceof HTMLElement && before.isConnected) {
      before.focus();
      if (before instanceof HTMLTextAreaElement || before instanceof HTMLInputElement) before.setSelectionRange(0, 0);
    }
    before = null;
  };
}

function removeDialog() {
  delete proto.showModal;
  delete proto.close;
}

// ------------------------------------------------------------ the page

let host: HTMLDivElement;
let root: Root;
let onClose: ReturnType<typeof vi.fn<() => void>>;
/** The typing area's field: one space in it, the text cursor after the space. */
let field: HTMLTextAreaElement;

const dialog = () => host.querySelector("dialog")!;
const box = () => host.querySelector("input");
const caret = (el: HTMLTextAreaElement | HTMLInputElement) => [el.selectionStart, el.selectionEnd];

function mount(open: boolean) {
  act(() => root.render(<Palette open={open} onClose={onClose} />));
}

function keyInBox(key: string) {
  act(() => {
    box()!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

function typeInBox(text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(box(), text);
    box()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Every way the palette can be closed. */
const WAYS: [string, () => void][] = [
  ["Esc in the search box", () => keyInBox("Escape")],
  [
    "choosing a command",
    () => {
      typeInBox("blind");
      keyInBox("Enter");
    },
  ],
  ["a click outside it", () => act(() => dialog().click())],
  ["whoever opened it closing it (Ctrl+Shift+P)", () => mount(false)],
];

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS });
  closings = [];
  installDialog();
  onClose = vi.fn<() => void>(() => mount(false));

  field = document.createElement("textarea");
  field.value = " ";
  document.body.append(field);
  field.focus();
  field.setSelectionRange(1, 1);

  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  field.remove();
  removeDialog();
  document.documentElement.removeAttribute("style");
});

describe("Palette: where the keyboard goes", () => {
  it("opens as a modal dialog with the keyboard in the search box", () => {
    mount(true);
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(document.activeElement).toBe(box());
  });

  it.each(WAYS)("closes the dialog while the search box is still on the page: %s", (_name, closeIt) => {
    mount(true);
    closeIt();
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(box()).toBeNull();
    // Closed once, and at that moment the search box was still there and still had the keyboard.
    expect(closings).toEqual([{ searchBoxOnPage: true, searchBoxHadFocus: true }]);
  });

  it.each(WAYS)("hands the keyboard back to the typing field, with its text cursor where it was: %s", (_name, closeIt) => {
    mount(true);
    closeIt();
    expect(document.activeElement).toBe(field);
    expect(caret(field)).toEqual([1, 1]);
  });

  it("puts back a selection, not only a cursor", () => {
    const name = document.createElement("input");
    name.value = "hello world";
    document.body.append(name);
    name.focus();
    name.setSelectionRange(2, 5, "backward");

    mount(true);
    keyInBox("Escape");
    expect(document.activeElement).toBe(name);
    expect(caret(name)).toEqual([2, 5]);
    expect(name.selectionDirection).toBe("backward");
    name.remove();
  });

  it("puts the text cursor back when the browser closed the dialog by itself", () => {
    mount(true);
    // The browser's own way out (the Back gesture on a phone): the dialog closes first and says so afterwards.
    act(() => {
      dialog().close();
      dialog().dispatchEvent(new Event("close"));
    });
    expect(onClose).toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    expect(caret(field)).toEqual([1, 1]);
  });

  it("stays open when word of an earlier closing arrives late", () => {
    // A dialog says it has closed a moment after it did. Closed and opened again at once (as React's
    // strict mode does to every new part of the page while developing), that word arrives with the
    // palette open again, and must not close it.
    mount(true);
    act(() => void dialog().dispatchEvent(new Event("close")));
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(box()).not.toBeNull();
  });

  it("hands focus back to a button", () => {
    const button = document.createElement("button");
    document.body.append(button);
    button.focus();
    mount(true);
    keyInBox("Escape");
    expect(document.activeElement).toBe(button);
    button.remove();
  });

  it("leaves focus alone when what had it has left the page", () => {
    mount(true);
    field.remove();
    expect(() => keyInBox("Escape")).not.toThrow();
    expect(document.activeElement).not.toBe(field);
    expect(dialog().hasAttribute("open")).toBe(false);
  });

  it("opens again after it was closed, and hands the keyboard back again", () => {
    mount(true);
    keyInBox("Escape");
    field.setSelectionRange(0, 0);
    mount(true);
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(document.activeElement).toBe(box());
    keyInBox("Escape");
    expect(document.activeElement).toBe(field);
    expect(caret(field)).toEqual([0, 0]);
    expect(closings).toHaveLength(2);
  });

  it("hands the keyboard back in a browser without modal dialogs too", () => {
    removeDialog();
    mount(true);
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(document.activeElement).toBe(box());
    keyInBox("Escape");
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(field);
    expect(caret(field)).toEqual([1, 1]);
  });
});
