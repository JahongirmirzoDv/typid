// @vitest-environment jsdom
import { Component, Suspense, act, lazy, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The keyboard picture is its own file, fetched on demand. Here the fetch fails,
// as it does offline when that file was never stored.
vi.mock("@/features/learn/visuals", () => {
  throw new Error("Failed to load chunk");
});

// `next/dynamic` is React.lazy inside a Suspense boundary (see the lazy-loading guide in Next's docs).
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<ComponentType<object>>, options: { loading?: () => ReactNode }) => {
    const Lazy = lazy(() => loader().then((component) => ({ default: component })));
    return function Dynamic(props: object) {
      return (
        <Suspense fallback={options.loading?.() ?? null}>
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

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  // The boundary above reports what it caught in the page; nothing needs logging as well.
  root = createRoot(host, { onCaughtError: () => {} });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("TestKeyboard", () => {
  it("leaves the page standing when the keyboard picture cannot be fetched", async () => {
    const { TestKeyboard } = await import("./TestKeyboard");
    await act(async () => {
      root.render(
        <Page>
          <p>the text to type</p>
          <TestKeyboard first="t" showNext />
        </Page>,
      );
    });
    // Let the failed fetch settle and React draw what it settled on.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(host.textContent).not.toContain("This page couldn't load");
    expect(host.textContent).toContain("the text to type");
    expect(host.textContent).toContain("The keyboard could not be shown just now.");
  });
});
