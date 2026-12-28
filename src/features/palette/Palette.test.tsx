// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { themeById } from "@/content/themes";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Palette } from "./Palette";
import { RESTART_EVENT } from "./restart";
import { loadPlaces } from "./usePlaces";

const push = vi.fn();
let pathname = "/stats/";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => pathname,
}));
// The real module opens the browser database; the palette only needs to call it.
const downloadBackup = vi.fn((_now: number) => Promise.resolve());
vi.mock("@/store/backup", () => ({ downloadBackup: (now: number) => downloadBackup(now) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let onClose: ReturnType<typeof vi.fn<() => void>>;

const input = () => host.querySelector("input")!;
const options = () => [...host.querySelectorAll<HTMLElement>('[role="option"]')];
const titles = () => options().map((o) => o.querySelector("span span")?.textContent ?? "");
const active = () => document.getElementById(input().getAttribute("aria-activedescendant") ?? "");
const activeTitle = () => active()?.querySelector("span span")?.textContent ?? null;
const rootStyle = () => document.documentElement.style;

function type(text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function key(k: string, init: KeyboardEventInit = {}) {
  act(() => {
    input().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));
  });
}

function mount(open = true) {
  act(() => root.render(<Palette open={open} onClose={onClose} />));
}

// The state before the long lists are here has a test file of its own.
beforeAll(async () => void (await loadPlaces()));

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS });
  push.mockClear();
  pathname = "/stats/";
  downloadBackup.mockClear();
  onClose = vi.fn<() => void>(() => mount(false));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  mount();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.documentElement.removeAttribute("style");
});

describe("Palette", () => {
  it("is a search box that owns a list and points at its first command", () => {
    expect(input().getAttribute("role")).toBe("combobox");
    const list = host.querySelector('[role="listbox"]')!;
    expect(input().getAttribute("aria-controls")).toBe(list.id);
    expect(options().length).toBeGreaterThan(40);
    expect(active()).toBe(options()[0]);
    expect(options()[0].getAttribute("aria-selected")).toBe("true");
    expect(options()[1].getAttribute("aria-selected")).toBe("false");
  });

  it("renders nothing to choose from while it is closed", () => {
    mount(false);
    expect(host.querySelector("input")).toBeNull();
  });

  it("filters as you type, best match first", () => {
    type("credits");
    expect(titles()).toEqual(["Credits"]);
    type("sta");
    expect(titles()[0]).toBe("Stats");
    type("zzzz");
    expect(options()).toHaveLength(0);
    expect(input().hasAttribute("aria-activedescendant")).toBe(false);
    expect(host.textContent).toContain("Nothing matches");
  });

  it("moves with the arrow keys and wraps round", () => {
    key("ArrowDown");
    expect(active()).toBe(options()[1]);
    key("ArrowUp");
    key("ArrowUp");
    expect(active()).toBe(options()[options().length - 1]);
    key("ArrowDown");
    expect(active()).toBe(options()[0]);
  });

  it("goes to a page on Enter and closes", () => {
    type("learn");
    key("Enter");
    expect(push).toHaveBeenCalledWith("/learn/");
    expect(onClose).toHaveBeenCalled();
  });

  it("finds a single lesson, and the place of a setting on its page", () => {
    type("caps lock");
    key("Enter");
    expect(push).toHaveBeenCalledWith("/learn/editing-caps-lock/");
    mount();
    type("sync");
    key("Enter");
    expect(push).toHaveBeenCalledWith("/settings/#setting-sync-label");
  });

  it("goes to a place on the page that is open without loading it again", () => {
    pathname = "/settings/";
    mount();
    type("sync");
    key("Enter");
    expect(push).not.toHaveBeenCalled();
    expect(window.location.hash).toBe("#setting-sync-label");
    window.history.replaceState(null, "", "/");
  });

  it("runs a command on click", () => {
    type("credits");
    act(() => options()[0].click());
    expect(push).toHaveBeenCalledWith("/credits/");
  });

  it("tries a theme on while it is selected and puts the old one back on Escape", () => {
    type("ocean");
    expect(activeTitle()).toBe("Ocean");
    expect(rootStyle().getPropertyValue("--bg")).toBe(themeById("ocean").colors.bg);
    expect(useSettings.getState().theme).toBe(DEFAULT_SETTINGS.theme);

    key("Escape");
    expect(onClose).toHaveBeenCalled();
    expect(rootStyle().getPropertyValue("--bg")).toBe(themeById(DEFAULT_SETTINGS.theme).colors.bg);
    expect(useSettings.getState().theme).toBe(DEFAULT_SETTINGS.theme);
  });

  it("stops trying a theme on when the selection moves off it", () => {
    type("paper");
    expect(rootStyle().getPropertyValue("--bg")).toBe(themeById("paper").colors.bg);
    type("stats");
    expect(rootStyle().getPropertyValue("--bg")).toBe(themeById(DEFAULT_SETTINGS.theme).colors.bg);
  });

  it("keeps a theme on Enter", () => {
    type("ocean");
    key("Enter");
    expect(useSettings.getState().theme).toBe("ocean");
    expect(rootStyle().getPropertyValue("--bg")).toBe(themeById("ocean").colors.bg);
  });

  it("tries a font on and keeps it on Enter", () => {
    type("fira");
    expect(rootStyle().getPropertyValue("--font-typing")).toContain("--font-fira");
    key("Enter");
    expect(useSettings.getState().font).toBe("fira");
  });

  it("flips an on/off setting", () => {
    type("blind mode");
    key("Enter");
    expect(useSettings.getState().blind).toBe(true);
    expect(onClose).toHaveBeenCalled();
  });

  it("opens a second step for a setting with several choices", () => {
    type("caret style");
    key("Enter");
    expect(onClose).not.toHaveBeenCalled();
    expect(titles()).toEqual(["Line", "Block", "Outline", "Underline"]);
    // It starts on the choice in force.
    expect(activeTitle()).toBe("Line");
    expect(input().value).toBe("");

    key("ArrowDown");
    key("Enter");
    expect(useSettings.getState().caret).toBe("block");
    expect(onClose).toHaveBeenCalled();
  });

  it("starts the second step on the choice that was searched for", () => {
    type("dvorak");
    key("Enter");
    expect(activeTitle()).toBe("Dvorak");
    key("Enter");
    expect(useSettings.getState().layout).toBe("dvorak");
  });

  it("goes back from the second step with Backspace in an empty box", () => {
    type("difficulty");
    key("Enter");
    expect(titles()).toEqual(["Normal", "Expert", "Master"]);
    key("Backspace");
    expect(options().length).toBeGreaterThan(40);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("sets the test and goes to it", () => {
    type("60 seconds");
    key("Enter");
    expect(activeTitle()).toBe("60 seconds");
    key("Enter");
    expect(useSettings.getState().test).toMatchObject({ mode: "time", seconds: 60 });
    expect(push).toHaveBeenCalledWith("/");
  });

  it("sends the restart event", () => {
    const heard = vi.fn();
    window.addEventListener(RESTART_EVENT, heard);
    type("restart");
    key("Enter");
    window.removeEventListener(RESTART_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });

  it("downloads a backup", () => {
    type("download a backup");
    key("Enter");
    expect(downloadBackup).toHaveBeenCalledTimes(1);
  });

  it("ignores a held Escape and a held Enter", () => {
    key("Escape", { repeat: true });
    expect(onClose).not.toHaveBeenCalled();
    type("learn");
    key("Enter", { repeat: true });
    expect(push).not.toHaveBeenCalled();
  });
});
