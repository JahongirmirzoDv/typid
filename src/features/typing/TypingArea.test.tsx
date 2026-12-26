// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TypingSession } from "@/engine/session";
import type { Token } from "@/engine/types";
import { TypingArea } from "./TypingArea";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function tokens(text: string): Token[] {
  return text.split(" ").map((word) => ({ text: word, sep: " " as const }));
}

function show(node: ReactNode): HTMLTextAreaElement {
  act(() => root.render(node));
  return host.querySelector("textarea")!;
}

function fire(target: EventTarget, event: Event): void {
  act(() => {
    target.dispatchEvent(event);
  });
}

/** What a browser sends for one typed character. */
function typeChar(field: HTMLTextAreaElement, ch: string): void {
  fire(field, new InputEvent("beforeinput", { inputType: "insertText", data: ch, bubbles: true, cancelable: true }));
}

function backspace(field: HTMLTextAreaElement, inputType = "deleteContentBackward"): void {
  fire(field, new InputEvent("beforeinput", { inputType, bubbles: true, cancelable: true }));
}

/** One step of a composition: the field's input event carrying everything composed so far. */
function composing(field: HTMLTextAreaElement, data: string, isComposing = true): void {
  fire(field, new InputEvent("input", { inputType: "insertCompositionText", data, isComposing, bubbles: true }));
}

function compositionEvent(field: HTMLTextAreaElement, type: "compositionstart" | "compositionend", data: string): void {
  fire(field, new CompositionEvent(type, { data, bubbles: true }));
}

const typedWords = (session: TypingSession) => session.words.map((w) => w.typed);

describe("Backspace", () => {
  it("reports the key wanted next after a letter is erased", () => {
    const session = new TypingSession(tokens("d d d d"), { onError: "stopLetter" });
    const onErase = vi.fn();
    const field = show(<TypingArea session={session} onFinish={() => {}} onErase={onErase} />);

    typeChar(field, "d");
    expect(session.expected()).toBe(" ");
    backspace(field);

    // The d is gone again, so d is the key to press.
    expect(session.expected()).toBe("d");
    expect(onErase).toHaveBeenCalledTimes(1);
    expect(onErase).toHaveBeenLastCalledWith("d");
  });

  it("reports each step back through a word, and a whole word erased at once", () => {
    const session = new TypingSession(tokens("own up"));
    const onErase = vi.fn();
    const field = show(<TypingArea session={session} onFinish={() => {}} onErase={onErase} />);

    for (const ch of "ow") typeChar(field, ch);
    backspace(field);
    expect(onErase).toHaveBeenLastCalledWith("w");
    backspace(field);
    expect(onErase).toHaveBeenLastCalledWith("o");

    for (const ch of "ow") typeChar(field, ch);
    backspace(field, "deleteWordBackward");
    expect(onErase).toHaveBeenLastCalledWith("o");
    expect(onErase).toHaveBeenCalledTimes(3);
  });

  it("stays quiet when there was nothing to erase", () => {
    const session = new TypingSession(tokens("own up"));
    const onErase = vi.fn();
    const field = show(<TypingArea session={session} onFinish={() => {}} onErase={onErase} />);

    backspace(field);
    typeChar(field, "o");
    backspace(field);
    backspace(field);

    expect(onErase).toHaveBeenCalledTimes(1);
  });
});

describe("composed text (phone keyboards, IMEs)", () => {
  it("types a word once when the last input event comes before compositionend (Chromium)", () => {
    const session = new TypingSession(tokens("came home again"));
    const field = show(<TypingArea session={session} onFinish={() => {}} />);

    compositionEvent(field, "compositionstart", "");
    for (const soFar of ["c", "ca", "cam", "came"]) composing(field, soFar);
    compositionEvent(field, "compositionend", "came");

    expect(typedWords(session)).toEqual(["came", "", ""]);
  });

  it("types a word once when an input event follows compositionend (Firefox)", () => {
    const session = new TypingSession(tokens("came home again"));
    const field = show(<TypingArea session={session} onFinish={() => {}} />);

    compositionEvent(field, "compositionstart", "");
    for (const soFar of ["c", "ca", "cam", "came"]) composing(field, soFar);
    compositionEvent(field, "compositionend", "came");
    // Firefox sends the committed text once more, no longer composing.
    composing(field, "came", false);

    expect(typedWords(session)).toEqual(["came", "", ""]);

    // The next word starts clean: nothing left over from the first one is erased or retyped.
    typeChar(field, " ");
    compositionEvent(field, "compositionstart", "");
    for (const soFar of ["h", "ho", "hom", "home"]) composing(field, soFar);
    compositionEvent(field, "compositionend", "home");
    composing(field, "home", false);

    expect(typedWords(session)).toEqual(["came", "home", ""]);
  });

  it("follows a composition that shrinks and changes before it is committed", () => {
    const session = new TypingSession(tokens("came home again"));
    const field = show(<TypingArea session={session} onFinish={() => {}} />);

    compositionEvent(field, "compositionstart", "");
    for (const soFar of ["c", "co", "c", "ca", "cam"]) composing(field, soFar);
    compositionEvent(field, "compositionend", "came");

    expect(typedWords(session)).toEqual(["came", "", ""]);
  });
});

describe("press any key to continue", () => {
  function withButton(session: TypingSession) {
    const field = show(
      <>
        <TypingArea session={session} onFinish={() => {}} />
        <button type="button">New test</button>
        <a href="#somewhere">Somewhere</a>
        <input type="text" aria-label="Name" />
      </>,
    );
    return {
      field,
      button: host.querySelector("button")!,
      link: host.querySelector("a")!,
      text: host.querySelector("input")!,
    };
  }

  const key = (k: string) => new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });

  it("returns to the text when a letter is pressed on a focused button", () => {
    const { field, button } = withButton(new TypingSession(tokens("came home")));
    act(() => button.focus());
    expect(document.activeElement).toBe(button);

    fire(button, key("a"));

    expect(document.activeElement).toBe(field);
  });

  it("returns to the text when a letter is pressed on a focused link", () => {
    const { field, link } = withButton(new TypingSession(tokens("came home")));
    act(() => link.focus());

    fire(link, key("t"));

    expect(document.activeElement).toBe(field);
  });

  it("leaves Enter and Space to the button or link that has focus", () => {
    const { button, link } = withButton(new TypingSession(tokens("came home")));
    act(() => button.focus());
    for (const k of ["Enter", " "]) {
      const e = key(k);
      fire(button, e);
      expect(document.activeElement).toBe(button);
      expect(e.defaultPrevented).toBe(false);
    }
    act(() => link.focus());
    const e = key("Enter");
    fire(link, e);
    expect(document.activeElement).toBe(link);
    expect(e.defaultPrevented).toBe(false);
  });

  it("leaves every key to a text field that has focus", () => {
    const { text } = withButton(new TypingSession(tokens("came home")));
    act(() => text.focus());

    fire(text, key("a"));

    expect(document.activeElement).toBe(text);
  });
});

describe("Caps Lock", () => {
  const HINT = "Caps Lock is on. Press Caps Lock once to turn it off.";

  function press(field: HTMLTextAreaElement, typed: string, capsLock: boolean): void {
    const code = `Key${typed.toUpperCase()}`;
    fire(field, new KeyboardEvent("keydown", { key: typed, code, modifierCapsLock: capsLock, bubbles: true, cancelable: true }));
    typeChar(field, typed);
    fire(field, new KeyboardEvent("keyup", { key: typed, code, modifierCapsLock: capsLock, bubbles: true }));
  }

  it("says so when Caps Lock turns the wanted letter into a capital", () => {
    const session = new TypingSession(tokens("d d d d"), { onError: "stopLetter" });
    const field = show(<TypingArea session={session} onFinish={() => {}} />);
    expect(host.textContent).not.toContain("Caps Lock");

    press(field, "D", true);

    expect(host.textContent).toContain(HINT);
  });

  it("takes the hint away once Caps Lock is off", () => {
    const session = new TypingSession(tokens("d d d d"), { onError: "stopLetter" });
    const field = show(<TypingArea session={session} onFinish={() => {}} />);

    press(field, "D", true);
    expect(host.textContent).toContain(HINT);
    press(field, "d", false);

    expect(host.textContent).not.toContain("Caps Lock");
  });

  it("says nothing while capitals typed with Caps Lock are the ones wanted", () => {
    const session = new TypingSession(tokens("MAX size"));
    const field = show(<TypingArea session={session} onFinish={() => {}} />);

    for (const ch of "MAX") press(field, ch, true);

    expect(typedWords(session)[0]).toBe("MAX");
    expect(host.textContent).not.toContain("Caps Lock");
  });

  it("says nothing about an ordinary wrong key", () => {
    const session = new TypingSession(tokens("d d d d"), { onError: "stopLetter" });
    const field = show(<TypingArea session={session} onFinish={() => {}} />);

    press(field, "k", false);

    expect(host.textContent).not.toContain("Caps Lock");
  });
});
