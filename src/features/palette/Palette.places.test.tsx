// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The palette while its long lists are on their way, and when they never come. */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/store/backup", () => ({ downloadBackup: () => Promise.resolve() }));

// The file with the lists: it arrives, or fails to, when the test says so.
let arrive: () => void;
let fail: () => void;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const input = () => host.querySelector("input")!;
const options = () => [...host.querySelectorAll<HTMLElement>('[role="option"]')];
const titles = () => options().map((o) => o.querySelector("span span")?.textContent ?? "");
const selected = () => host.querySelector('[aria-selected="true"] span span')?.textContent;
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 50))));

/** Waits for the lists: reading their files takes a moment the first time. */
async function until(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await settle();
}

function type(text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const press = (key: string) => act(() => void input().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

beforeEach(async () => {
  vi.resetModules();
  // Registered anew for each test: what a mocked file gave once, it would give again.
  vi.doMock("./places", async (importOriginal) => {
    await new Promise<void>((resolve, reject) => {
      arrive = resolve;
      fail = () => reject(new Error("offline"));
    });
    return importOriginal();
  });
  const { Palette } = await import("./Palette");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Palette open onClose={() => {}} />));
  await settle();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Palette, before the long lists are here", () => {
  it("is there at once with the menu, and does not say that nothing matches", async () => {
    expect(document.activeElement).toBe(input());
    type("stats");
    expect(titles()[0]).toBe("Stats");
    type("posture");
    expect(options()).toHaveLength(0);
    expect(host.textContent).toContain("Looking…");
    expect(host.textContent).not.toContain("Nothing matches");

    arrive();
    await until(() => options().length > 0);
    expect(titles()[0]).toBe("Sitting and posture");
    expect(host.textContent).not.toContain("Looking…");
  });

  it("leaves the selection where it was when more arrives above it", async () => {
    type("blind");
    expect(titles()).toEqual(["Blind mode"]);
    press("ArrowDown");
    expect(selected()).toBe("Blind mode");
    arrive();
    await until(() => options().length > 1);
    expect(titles()[0]).toBe("Blind");
    expect(selected()).toBe("Blind mode");
  });

  it("says so when they cannot be fetched, and still finds the rest", async () => {
    type("posture");
    fail();
    await settle();
    expect(host.textContent).toContain("Nothing found. Lessons and other single pages could not be loaded just now.");
    type("stats");
    expect(titles()[0]).toBe("Stats");
  });
});
