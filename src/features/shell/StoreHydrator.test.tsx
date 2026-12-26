// @vitest-environment jsdom
import { act, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The notice, as the learner reads it. */
const NOTICE =
  "Your progress cannot be saved in this browser right now. Private windows often block this. Open Typid in a normal window to keep it.";

/** A browser that keeps what it is given. */
function working(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  } as Storage;
}

/** A private window, or a full disk: reading works, nothing can be written. */
function blocked(): Storage {
  return {
    getItem: () => null,
    setItem: () => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    },
    removeItem: () => {},
  } as unknown as Storage;
}

interface Page {
  StoreHydrator: ComponentType;
  Toaster: ComponentType;
  /** Changes a setting, as the learner would: the change is written to the browser. */
  changeSetting(): void;
  /** Saves a finished lesson. */
  finishLesson(): void;
}

/** A newly opened page: whether storage has failed is remembered for the whole visit, so each test loads its own. */
async function openPage(): Promise<Page> {
  vi.resetModules();
  const [{ StoreHydrator }, { Toaster }, { useSettings }, { useProgress }] = await Promise.all([
    import("./StoreHydrator"),
    import("@/ui/toast"),
    import("@/store/settings"),
    import("@/store/progress"),
  ]);
  let target = 40;
  return {
    StoreHydrator,
    Toaster,
    changeSetting: () => act(() => useSettings.getState().set("targetWpm", (target += 5))),
    finishLesson: () => act(() => useProgress.getState().recordLesson("home-fj.1", { accuracy: 98, wpm: 20, at: 1 })),
  };
}

let host: HTMLDivElement;
let root: Root;

async function mount({ StoreHydrator, Toaster }: Page) {
  root = createRoot(host);
  await act(async () => {
    root.render(
      <>
        <StoreHydrator />
        <Toaster />
      </>,
    );
  });
}

const messages = () => [...host.querySelectorAll('[aria-live="polite"] > div')].map((el) => el.textContent);

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("StoreHydrator: when the browser does not keep progress", () => {
  it("says nothing while the browser keeps what is saved", async () => {
    vi.stubGlobal("localStorage", working());
    const page = await openPage();
    await mount(page);
    page.changeSetting();
    page.finishLesson();
    expect(messages()).toEqual([]);
  });

  it("tells the learner, the first time something could not be written", async () => {
    vi.stubGlobal("localStorage", blocked());
    const page = await openPage();
    await mount(page);
    // Nothing has been written yet, so there is nothing to say.
    expect(messages()).toEqual([]);
    page.finishLesson();
    expect(messages()).toEqual([NOTICE]);
  });

  it("says it once, however many writes fail after that", async () => {
    vi.stubGlobal("localStorage", blocked());
    const page = await openPage();
    await mount(page);
    page.finishLesson();
    page.changeSetting();
    page.changeSetting();
    page.finishLesson();
    expect(messages()).toEqual([NOTICE]);
  });

  it("tells a learner whose storage had already failed before the page was ready", async () => {
    vi.stubGlobal("localStorage", blocked());
    const page = await openPage();
    page.changeSetting();
    await mount(page);
    expect(messages()).toEqual([NOTICE]);
  });

  it("does not say it again when the page shell is set up a second time", async () => {
    vi.stubGlobal("localStorage", blocked());
    const page = await openPage();
    await mount(page);
    page.changeSetting();
    expect(messages()).toEqual([NOTICE]);

    // React sets a component up twice while developing; the notice still comes once.
    act(() => root.unmount());
    await mount(page);
    page.changeSetting();
    expect(messages()).toEqual([NOTICE]);
  });

  it("stops listening when it is taken off the page", async () => {
    vi.stubGlobal("localStorage", working());
    const page = await openPage();
    await mount(page);
    act(() => root.unmount());

    vi.stubGlobal("localStorage", blocked());
    page.changeSetting();
    root = createRoot(host);
    await act(async () => root.render(<page.Toaster />));
    expect(messages()).toEqual([]);
  });
});
