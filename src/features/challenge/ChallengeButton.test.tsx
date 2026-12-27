// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readChallenge, type Challenge } from "./challenge";
import { ChallengeButton } from "./ChallengeButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CHALLENGE: Challenge = {
  config: { mode: "words", seconds: 30, words: 10, quoteLength: "all", tier: "200", punctuation: false, numbers: false },
  seed: "a1",
  quoteId: null,
  difficulty: "normal",
  text: "z.1",
  // 26 characters in 2.6 s: 26 / 5 / (2.6 / 60) = 120 wpm.
  wpm: 120,
  accuracy: 97,
  durationMs: 2600,
  progress: [10, 20, 26],
  name: "",
};

let host: HTMLDivElement;
let root: Root;

// jsdom has no modal dialogs: this stand-in opens and closes one the way a browser does.
type DialogMethods = { showModal?: () => void; close?: () => void };
const proto = HTMLDialogElement.prototype as unknown as DialogMethods;

beforeEach(() => {
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<ChallengeButton challenge={CHALLENGE} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete proto.showModal;
  delete proto.close;
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "clipboard");
  Reflect.deleteProperty(navigator, "share");
});

const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
const field = (label: string) => {
  const found = [...host.querySelectorAll("label")].find((l) => l.textContent === label);
  return document.getElementById(found?.htmlFor ?? "") as HTMLInputElement;
};
const link = () => field("The link").value;
const said = () => host.querySelector('dialog [role="status"]')?.textContent;

function define(name: "clipboard" | "share", value: unknown) {
  Object.defineProperty(navigator, name, { configurable: true, value });
}

async function press(name: string) {
  await act(async () => {
    button(name)!.click();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

/** Types into a field the way React hears it. */
function fill(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("Challenge a friend", () => {
  it("opens a dialog with a link that holds the challenge", async () => {
    expect(host.querySelector("dialog")?.open).toBe(false);
    await press("Challenge a friend");
    expect(host.querySelector("dialog")?.open).toBe(true);
    expect(link().startsWith(`${window.location.origin}/challenge/#1.`)).toBe(true);
    expect(readChallenge(new URL(link()).hash)).toEqual({ ok: true, challenge: CHALLENGE });
  });

  it("has a button that closes it, for a phone that has no Esc key", async () => {
    await press("Challenge a friend");
    await press("Close");
    expect(host.querySelector("dialog")?.open).toBe(false);
    // And it opens again.
    await press("Challenge a friend");
    expect(host.querySelector("dialog")?.open).toBe(true);
  });

  it("puts the name in the link, when there is one", async () => {
    await press("Challenge a friend");
    fill(field("Your name, if you like"), "Sam");
    expect(readChallenge(new URL(link()).hash)).toEqual({ ok: true, challenge: { ...CHALLENGE, name: "Sam" } });
    fill(field("Your name, if you like"), "");
    expect(readChallenge(new URL(link()).hash)).toEqual({ ok: true, challenge: CHALLENGE });
  });

  it("says what the link holds", async () => {
    await press("Challenge a friend");
    expect(host.querySelector("dialog")?.textContent).toContain(
      "The link holds the text, your speed from start to finish, your accuracy and your name if you give one. Nothing else.",
    );
  });

  it("copies the link", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    define("clipboard", { writeText });
    await press("Challenge a friend");
    await press("Copy the link");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(link());
    expect(said()).toBe("Copied. Paste it in a message to your friend.");
  });

  it("selects the link where the browser will not copy it, and says what to press", async () => {
    // No clipboard at all (a page that is not on https), and one that refuses.
    for (const clipboard of [undefined, { writeText: () => Promise.reject(new Error("no")) }]) {
      define("clipboard", clipboard);
      await press("Challenge a friend");
      await press("Copy the link");
      const input = field("The link");
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, link().length]);
      expect(document.activeElement).toBe(input);
      expect(said()).toBe("The link is selected. Press Ctrl and C to copy it, or Cmd and C on a Mac.");
      act(() => host.querySelector("dialog")!.close());
    }
  });

  it("has a Send button only where the device can send", async () => {
    await press("Challenge a friend");
    expect(button("Send")).toBeUndefined();
    act(() => host.querySelector("dialog")!.close());

    const share = vi.fn((_data: ShareData) => Promise.resolve());
    define("share", share);
    await press("Challenge a friend");
    await press("Send");
    expect(share).toHaveBeenCalledExactlyOnceWith({
      title: "A typing challenge",
      text: "I typed 120 WPM with 97% accuracy on Typid. Can you beat it?",
      url: link(),
    });
  });

  it("stays quiet when the share sheet is closed, and helps when it fails", async () => {
    define("share", () => Promise.reject(new DOMException("Closed", "AbortError")));
    await press("Challenge a friend");
    await press("Send");
    expect(said()).toBe("");
    define("share", () => Promise.reject(new Error("no")));
    await press("Send");
    expect(said()).toBe("Sending did not work here. Copy the link instead.");
  });
});
