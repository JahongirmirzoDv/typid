// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhoneCard } from "./PhoneCard";
import { openStage, type Stage } from "./steps/testing";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let stage: Stage;
/** The device under test: its pointers, and whether its screen is as large as a tablet's. */
let device: { coarse: boolean; fine: boolean; large: boolean };

const button = (name: string) => [...stage.host.querySelectorAll("button")].find((b) => b.textContent === name);
const links = () => [...stage.host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
const says = () => stage.host.querySelector('[role="status"]')?.textContent;
const press = (name: string) => act(async () => button(name)!.click());

beforeEach(() => {
  localStorage.clear();
  device = { coarse: true, fine: false, large: false };
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("coarse") ? device.coarse : query.includes("fine") ? device.fine : device.large,
    addEventListener() {},
    removeEventListener() {},
  }));
  stage = openStage();
});

afterEach(() => {
  stage.close();
  vi.unstubAllGlobals();
});

describe("the card for a phone", () => {
  it("says what a lesson needs, with two things to do", () => {
    stage.show(<PhoneCard path="/learn/home-fj/" lesson />);
    expect(stage.host.querySelector("p")?.textContent).toBe("This lesson needs a real keyboard. Open it on a computer.");
    expect([...stage.host.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Send me the link",
      "What I can do on this phone",
    ]);
  });

  it("speaks of all the lessons where no single one is open", () => {
    stage.show(<PhoneCard path="/learn/" />);
    expect(stage.host.querySelector("p")?.textContent).toBe("The lessons need a real keyboard. Open them on a computer.");
  });

  it("calls a tablet a tablet", () => {
    device.large = true;
    stage.show(<PhoneCard path="/learn/" />);
    expect(button("What I can do on this tablet")).toBeDefined();
    expect(button("What I can do on this phone")).toBeUndefined();
  });

  it("is not there on a computer, or on a tablet with a trackpad", () => {
    device = { coarse: false, fine: true, large: true };
    stage.show(<PhoneCard path="/learn/" />);
    expect(stage.host.innerHTML).toBe("");
    device = { coarse: true, fine: true, large: true };
    stage.show(<PhoneCard key="tablet" path="/learn/" />);
    expect(stage.host.innerHTML).toBe("");
  });

  it("goes for good with the first real key", () => {
    stage.show(<PhoneCard path="/learn/" />);
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", code: "" })));
    expect(stage.host.innerHTML).not.toBe("");
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", code: "KeyF" })));
    expect(stage.host.innerHTML).toBe("");
    // Another page, another day.
    stage.show(<PhoneCard key="later" path="/learn/home-fj/" lesson />);
    expect(stage.host.innerHTML).toBe("");
  });
});

describe("Send me the link", () => {
  const url = "http://localhost:3000/learn/home-fj/";

  it("opens the share sheet of the phone with the address of the lesson", async () => {
    const share = vi.fn((_data: ShareData) => Promise.resolve());
    vi.stubGlobal("navigator", { share });
    stage.show(<PhoneCard path="/learn/home-fj/" lesson />);
    await press("Send me the link");
    expect(share).toHaveBeenCalledWith({ title: "Typid", url });
    expect(says()).toBe("");
  });

  it("says nothing when the share sheet was closed again", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    const share = () => Promise.reject(new DOMException("closed", "AbortError"));
    vi.stubGlobal("navigator", { share, clipboard: { writeText } });
    stage.show(<PhoneCard path="/learn/home-fj/" lesson />);
    await press("Send me the link");
    expect(writeText).not.toHaveBeenCalled();
    expect(says()).toBe("");
  });

  it("copies the address where there is no share sheet, or where it fails, and says so", async () => {
    for (const share of [undefined, () => Promise.reject(new DOMException("no", "NotAllowedError"))]) {
      const writeText = vi.fn((_text: string) => Promise.resolve());
      vi.stubGlobal("navigator", { share, clipboard: { writeText } });
      stage.show(<PhoneCard key={String(share)} path="/learn/home-fj/" lesson />);
      await press("Send me the link");
      expect(writeText).toHaveBeenCalledWith(url);
      expect(says()).toBe("Link copied. Paste it into a message to yourself.");
    }
  });

  it("shows the address where it cannot be copied either", async () => {
    for (const clipboard of [undefined, { writeText: () => Promise.reject(new Error("no")) }]) {
      vi.stubGlobal("navigator", { clipboard });
      stage.show(<PhoneCard key={String(clipboard)} path="/learn/home-fj/" lesson />);
      await press("Send me the link");
      expect(says()).toBe(`Type this address on the computer: ${url}`);
    }
  });
});

describe("What I can do on this phone", () => {
  it("opens and closes the exercises that are answered by tapping, and the games", async () => {
    stage.show(<PhoneCard path="/learn/" />);
    const more = button("What I can do on this phone")!;
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(links()).toEqual([]);

    await press("What I can do on this phone");
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(more.getAttribute("aria-controls")!)).not.toBeNull();
    expect(links()).toEqual([
      "/recall/place/",
      "/recall/finger/",
      "/recall/fill/",
      "/games/word-rain/",
      "/games/alphabet/",
      "/games/climber/",
      "/games/balloons/",
      "/games/bot-race/",
    ]);

    await press("What I can do on this phone");
    expect(links()).toEqual([]);
  });
});
