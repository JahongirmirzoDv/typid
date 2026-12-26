// @vitest-environment jsdom
import { Component, Suspense, act, lazy, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaletteMount } from "@/features/shell/PaletteMount";
import { useUi } from "@/store/ui";
import { Toaster } from "@/ui";

// The palette is its own file, fetched the first time it is wanted. Here the fetch fails,
// as it does offline when that file was never stored.
vi.mock("@/features/palette/Palette", () => {
  throw new Error("Failed to load chunk");
});

// `next/dynamic` is React.lazy inside a Suspense boundary (see the lazy-loading guide in Next's docs).
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<ComponentType<object>>) => {
    const Lazy = lazy(() => loader().then((component) => ({ default: component })));
    return function Dynamic(props: object) {
      return (
        <Suspense fallback={null}>
          <Lazy {...props} />
        </Suspense>
      );
    };
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Stands in for the site: an error that reaches it replaces the whole page, as Next's own error screen does. */
class Page extends Component<{ children: ReactNode }, { crash: string | null }> {
  state = { crash: null as string | null };

  static getDerivedStateFromError(error: unknown): { crash: string } {
    return { crash: String(error) };
  }

  render() {
    return this.state.crash === null ? this.props.children : <h1>This page couldn&apos;t load: {this.state.crash}</h1>;
  }
}

let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

const NOTE = "The command palette could not be opened just now. Load the page again to use it.";
/** How many times the note is on screen. Notes stay for a few seconds, so one test may still see another's. */
const notes = () => (host.textContent ?? "").split(NOTE).length - 1;

async function pressEscape() {
  await act(async () => {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  // Let the failed fetch settle and React draw what it settled on.
  await settle();
}

beforeEach(async () => {
  useUi.setState({ paletteOpen: false });
  host = document.createElement("div");
  document.body.append(host);
  // The boundary above reports what it caught in the page; nothing needs logging as well.
  root = createRoot(host, { onCaughtError: () => {} });
  await act(async () => {
    root.render(
      <Page>
        <p>the page</p>
        <PaletteMount />
        <Toaster />
      </Page>,
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("PaletteMount, when the palette cannot be fetched", () => {
  it("leaves the page standing and says so in a short note", async () => {
    await pressEscape();
    expect(host.textContent).not.toContain("This page couldn't load");
    expect(host.textContent).toContain("the page");
    expect(notes()).toBeGreaterThan(0);
  });

  it("does not stay open with nothing to show: Esc can ask again, and is answered once each time", async () => {
    const before = notes();
    await pressEscape();
    expect(useUi.getState().paletteOpen).toBe(false);
    expect(notes()).toBe(before + 1);
    await pressEscape();
    expect(useUi.getState().paletteOpen).toBe(false);
    expect(notes()).toBe(before + 2);
  });
});
