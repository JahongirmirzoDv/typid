// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaletteMount } from "@/features/shell/PaletteMount";
import { useUi } from "@/store/ui";
import { isDialogOpen, isWritingField } from "./shortcut";

// The real palette is loaded on demand by Next; a stand-in shows whether it was asked to open.
vi.mock("next/dynamic", () => ({
  default: () =>
    function PaletteStub({ open }: { open: boolean }) {
      return <div data-testid="palette" data-open={String(open)} />;
    },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const e = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  act(() => {
    target.dispatchEvent(e);
    vi.runAllTimers();
  });
  return e;
}
const isOpen = () => useUi.getState().paletteOpen;
const stub = () => host.querySelector('[data-testid="palette"]');

beforeEach(() => {
  vi.useFakeTimers();
  useUi.setState({ paletteOpen: false });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<PaletteMount />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("PaletteMount", () => {
  it("mounts nothing until the palette is wanted", () => {
    expect(stub()).toBeNull();
  });

  it("opens on Escape", () => {
    press(document.body, { key: "Escape" });
    expect(isOpen()).toBe(true);
    expect(stub()?.getAttribute("data-open")).toBe("true");
  });

  it("stays mounted, closed, after it has been opened once", () => {
    press(document.body, { key: "Escape" });
    act(() => useUi.getState().setPaletteOpen(false));
    expect(stub()?.getAttribute("data-open")).toBe("false");
  });

  it("opens when something else sets the flag", () => {
    act(() => useUi.getState().setPaletteOpen(true));
    expect(stub()?.getAttribute("data-open")).toBe("true");
  });

  it("leaves Escape to a text field", () => {
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    press(field, { key: "Escape" });
    expect(isOpen()).toBe(false);
  });

  it("opens on Escape from the typing area's own field", () => {
    const field = document.createElement("textarea");
    field.className = "ty-input";
    document.body.append(field);
    field.focus();
    press(field, { key: "Escape" });
    expect(isOpen()).toBe(true);
  });

  it("leaves Escape to an open dialog", () => {
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    document.body.append(dialog);
    press(document.body, { key: "Escape" });
    expect(isOpen()).toBe(false);
  });

  it("leaves Escape to a listener that claims it, even one added later", () => {
    const claim = (e: KeyboardEvent) => e.preventDefault();
    window.addEventListener("keydown", claim);
    press(document.body, { key: "Escape" });
    window.removeEventListener("keydown", claim);
    expect(isOpen()).toBe(false);
  });

  it("opens and closes on Ctrl+Shift+P, keeping the key from the browser", () => {
    const first = press(document.body, { key: "P", ctrlKey: true, shiftKey: true });
    expect(first.defaultPrevented).toBe(true);
    expect(isOpen()).toBe(true);
    press(document.body, { key: "P", ctrlKey: true, shiftKey: true });
    expect(isOpen()).toBe(false);
  });

  it("opens on Cmd+Shift+P from inside a text field", () => {
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    press(field, { key: "p", metaKey: true, shiftKey: true });
    expect(isOpen()).toBe(true);
  });

  it("does not take other keys", () => {
    const e = press(document.body, { key: "a" });
    expect(e.defaultPrevented).toBe(false);
    expect(isOpen()).toBe(false);
  });
});

describe("isWritingField", () => {
  const el = (html: string): Element => {
    const box = document.createElement("div");
    box.innerHTML = html;
    document.body.append(box);
    return box.firstElementChild!;
  };

  it("is true for fields the learner writes in", () => {
    expect(isWritingField(el('<input type="text">'))).toBe(true);
    expect(isWritingField(el('<input type="search">'))).toBe(true);
    expect(isWritingField(el("<textarea></textarea>"))).toBe(true);
    expect(isWritingField(el("<select></select>"))).toBe(true);
  });

  it("is false for the typing area, buttons, sliders and nothing at all", () => {
    expect(isWritingField(el('<textarea class="ty-input"></textarea>'))).toBe(false);
    expect(isWritingField(el("<input data-typing-input>"))).toBe(false);
    expect(isWritingField(el('<input type="range">'))).toBe(false);
    expect(isWritingField(el('<input type="checkbox">'))).toBe(false);
    expect(isWritingField(el("<button>go</button>"))).toBe(false);
    expect(isWritingField(document.body)).toBe(false);
    expect(isWritingField(null)).toBe(false);
  });

  it("is false for an invisible one-pixel key-capture field", () => {
    const field = el("<input>") as HTMLInputElement;
    Object.defineProperty(field, "offsetWidth", { value: 1 });
    expect(isWritingField(field)).toBe(false);
  });
});

describe("isDialogOpen", () => {
  it("sees an open dialog and ignores a closed one", () => {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    expect(isDialogOpen(document)).toBe(false);
    dialog.setAttribute("open", "");
    expect(isDialogOpen(document)).toBe(true);
  });
});
