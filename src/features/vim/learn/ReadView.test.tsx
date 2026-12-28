// @vitest-environment jsdom
import type { ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VimBlock } from "@/content/vim/types";
import { ReadView } from "./ReadView";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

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
  vi.unstubAllGlobals();
});

const show = (...blocks: VimBlock[]) => act(() => root.render(<ReadView step={{ id: "vim-x.1", kind: "read", title: "", instruction: "", blocks }} />));
const button = () => host.querySelector("button")!;
const press = () => act(async () => button().click());
const said = () => host.querySelector('[role="status"]')!.textContent;

describe("lines to copy", () => {
  const lines = ["set number", "set hlsearch"];

  it("copies the lines and nothing else, and says so", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    show({ type: "p", text: "Copy them." }, { type: "copy", label: "Two lines for Vim", lines });
    expect(button().textContent).toBe("Copy Two lines for Vim");
    expect(host.querySelector("pre")!.textContent).toBe("set number\nset hlsearch\n");
    await press();
    expect(writeText).toHaveBeenCalledExactlyOnceWith("set number\nset hlsearch\n");
    expect(said()).toBe("Copied.");
  });

  it("marks them where the browser will not copy, and says what to press", async () => {
    for (const clipboard of [undefined, { writeText: () => Promise.reject(new Error("no")) }]) {
      vi.stubGlobal("navigator", { clipboard });
      show({ type: "copy", label: "Two lines for Vim", lines });
      await press();
      expect(window.getSelection()!.toString()).toBe("set number\nset hlsearch\n");
      expect(said()).toBe("The lines are selected. Press Ctrl and C to copy them, or Cmd and C on a Mac.");
    }
  });
});

describe("what a card of the Vim course can show besides", () => {
  it("leads to another page with one line", () => {
    show({ type: "link", href: "/vim/exit/", text: "Stuck in Vim right now?" });
    expect(host.querySelector("a")!.getAttribute("href")).toBe("/vim/exit/");
    expect(host.querySelector("a")!.textContent).toBe("Stuck in Vim right now?");
  });

  it("says where a command does not work, and when that was checked", () => {
    show({ type: "elsewhere", skill: "many-files" });
    expect([...host.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      expect.stringMatching(/^In VS Code, as of December 2026: There is no :cdo there/),
      expect.stringMatching(/^In JetBrains editors, as of December 2026: There is no :vimgrep/),
    ]);
  });
});
