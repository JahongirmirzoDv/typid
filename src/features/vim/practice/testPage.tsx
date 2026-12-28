/** For the tests of this folder: a page with real key events and a clock that only the test moves. */
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey } from "@/engine/vim/types";
import { wipeData } from "@/store/db";
import { useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { forgetSeen } from "./session";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOM_KEYS: Record<string, string> = { "<Esc>": "Escape", "<CR>": "Enter", "<BS>": "Backspace", "<Tab>": "Tab", "<Down>": "ArrowDown" };

export class TestPage {
  readonly host = document.createElement("div");
  private readonly root: Root;
  private open = true;
  now = 1000;

  constructor() {
    vi.spyOn(performance, "now").mockImplementation(() => this.now);
    window.scrollTo = () => {};
    document.body.append(this.host);
    this.root = createRoot(this.host);
    useSettings.setState({ ...DEFAULT_SETTINGS });
    useUi.setState({ paletteOpen: false });
    forgetSeen();
  }

  static async fresh(): Promise<TestPage> {
    await wipeData();
    localStorage.clear();
    useProgress.getState().reset();
    useProgress.setState({ hydrated: true });
    return new TestPage();
  }

  show(node: ReactNode): void {
    act(() => this.root.render(node));
  }
  leave(): void {
    if (this.open) act(() => this.root.unmount());
    this.open = false;
  }
  close(): void {
    this.leave();
    this.host.remove();
    vi.restoreAllMocks();
  }

  get text(): string {
    return this.host.textContent ?? "";
  }
  get field(): HTMLTextAreaElement | null {
    return this.host.querySelector("textarea.vb-input");
  }
  /** The text in the practice box. */
  get lines(): string[] {
    return [...this.host.querySelectorAll(".vb .vb-code")].map((el) => el.textContent ?? "");
  }
  button(name: string): HTMLButtonElement | undefined {
    return [...this.host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(name));
  }
  click(name: string): void {
    const button = this.button(name);
    if (!button) throw new Error(`No button "${name}" in: ${this.text}`);
    act(() => button.click());
  }

  /** Waits until the page shows something that comes from the store or a chunk. */
  async until(check: () => unknown): Promise<void> {
    await vi.waitFor(
      async () => {
        await act(async () => {
          await new Promise((done) => setTimeout(done, 5));
        });
        if (!check()) throw new Error(`Still waiting. The page says: ${this.text}`);
      },
      { timeout: 30_000, interval: 5 },
    );
  }

  /** One key as a browser sends it: keydown, and beforeinput when nobody took the keydown. */
  press(key: VimKey): void {
    const chord = /^<C-(.)>$/.exec(key)?.[1];
    const target = document.activeElement ?? document.body;
    const down = new KeyboardEvent("keydown", { key: chord ?? DOM_KEYS[key] ?? key, ctrlKey: chord !== undefined, bubbles: true, cancelable: true });
    Object.defineProperty(down, "timeStamp", { value: this.now });
    act(() => void target.dispatchEvent(down));
    if (down.defaultPrevented) return;
    if (target instanceof HTMLButtonElement && key === "<CR>") return act(() => target.click());
    const inputType = key === "<BS>" ? "deleteContentBackward" : key === "<CR>" ? "insertLineBreak" : [...key].length === 1 ? "insertText" : null;
    // A browser types into what has the focus after the keydown, which may have moved it.
    const field = this.field;
    if (!inputType || chord || !field || document.activeElement !== field) return;
    const input = new InputEvent("beforeinput", { inputType, data: inputType === "insertText" ? key : null, bubbles: true, cancelable: true });
    act(() => void field.dispatchEvent(input));
  }
  /** Keys one after the other, 100 ms apart. */
  type(keys: string): void {
    for (const key of parseKeys(keys)) {
      this.now += 100;
      this.press(key);
    }
  }
  /** Enter, after a moment in which an answer can be read. */
  goOn(): void {
    this.now += 1000;
    this.press("<CR>");
  }
}
