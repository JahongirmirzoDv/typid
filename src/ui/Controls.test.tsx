// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog } from "./Controls";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const dialog = () => host.querySelector("dialog")!;
const text = () => host.querySelector("[data-text]")!;

/**
 * A press of the mouse or a finger. The browser sends the click to the
 * innermost element that holds both ends: one that began on the text and ended
 * beside the dialog lands on the dialog itself, just like a click beside it.
 */
function press(from: Element, to: Element = from) {
  act(() => {
    from.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    to.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    (from === to ? from : dialog()).dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

beforeEach(async () => {
  // jsdom draws no dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
  onClose.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Dialog open onClose={onClose} title="A code"><p data-text>ABCD</p></Dialog>));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

// The backdrop belongs to the dialog element: what is pressed there has the dialog itself as its target.
describe("Dialog", () => {
  it("closes on a click beside it", () => {
    press(dialog());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open when text in it is selected and the mouse is let go beside it", () => {
    press(text(), dialog());
    expect(onClose).not.toHaveBeenCalled();
    // The click after that one counts again.
    press(dialog());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open on a click inside it", () => {
    press(text());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes with Esc, which the browser reports as a close", () => {
    act(() => dialog().close());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
