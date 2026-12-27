// @vitest-environment jsdom
/**
 * The row for syncing comes in a file of its own. What the settings page shows
 * and warns about before that file is there, and when it never comes.
 */
import "fake-indexeddb/auto";
import { Component, Suspense, act, lazy, useState, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OFF, useSyncStatus } from "@/features/sync/status";
import { createBackup } from "@/store/backup";
import { ENDED_KEY, SYNC_KEY, startSync, stopSync } from "@/store/syncState";
import { DataRows } from "./DataRows";
import { RowFilter, rowLabelId } from "./rows";
import { visibleRows } from "./schema";

/** The file with the row: when it arrives, and whether it can be fetched at all. */
const chunk = vi.hoisted(() => ({ arrives: Promise.resolve(), missing: false }));

// `next/dynamic` is React.lazy inside a Suspense boundary (see the lazy-loading guide in Next's docs).
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<ComponentType<object>>, options: { loading?: () => ReactNode }) =>
    function Dynamic(props: object) {
      const [Lazy] = useState(() => lazy(() => chunk.arrives.then(loader).then((component) => ({ default: component }))));
      return (
        <Suspense fallback={options.loading?.() ?? null}>
          <Lazy {...props} />
        </Suspense>
      );
    },
}));
vi.mock("@/features/sync/SyncRow", async (importOriginal) => {
  const { SyncRow } = await importOriginal<typeof import("@/features/sync/SyncRow")>();
  return {
    get SyncRow() {
      if (chunk.missing) throw new Error("Failed to load chunk");
      return SyncRow;
    },
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CODE = "0123456789ABCDEFGHJK0000";
const ERASE_WARNING = "Sync is on. It is turned off on this device first";
const RESTORE_WARNING = "Sync is on. What your other devices have is added to the backup again";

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
let arrive: () => void;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
/** Goes on as soon as `done`, however busy the computer is. What never comes true is for the test to notice. */
async function until(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await settle();
}
const words = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The row for syncing: its name, its hint and what is under them. */
const row = () => document.getElementById(rowLabelId("sync"))?.parentElement?.parentElement;
const buttons = () => [...(row()?.querySelectorAll("button") ?? [])].filter((b) => !b.closest("dialog"));
const dialog = () => words(host.querySelector("dialog[open]"));

async function show(search?: string) {
  await act(async () =>
    root.render(
      <Page>
        <RowFilter visible={search === undefined ? null : visibleRows(search)}>
          <DataRows />
        </RowFilter>
      </Page>,
    ),
  );
}
const press = (name: string) =>
  act(async () => [...host.querySelectorAll("button")].find((b) => !b.closest("dialog") && b.textContent?.trim() === name)!.click());
async function chooseBackup() {
  const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
  const file = new File([JSON.stringify(await createBackup(5))], "backup.json");
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  act(() => void input.dispatchEvent(new Event("change", { bubbles: true })));
  await until(() => dialog() !== "");
}

beforeEach(() => {
  // jsdom draws no dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
  localStorage.removeItem(SYNC_KEY);
  localStorage.removeItem(ENDED_KEY);
  useSyncStatus.setState(OFF);
  chunk.missing = false;
  chunk.arrives = new Promise((resolve) => {
    arrive = resolve;
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host, { onCaughtError: () => {} });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the row for syncing before its file has arrived", () => {
  const states: [string, () => void, number][] = [
    ["off", () => {}, 2],
    ["on", () => startSync(CODE), 4],
    ["on and the last round failed", () => (startSync(CODE), useSyncStatus.setState({ on: true, problem: "server", triedAt: 5 })), 4],
    ["ended on another device", () => (startSync(CODE), stopSync("removed")), 2],
  ];
  for (const [state, set, count] of states) {
    it(`takes the room it will need, with the same words and buttons, while sync is ${state}`, async () => {
      set();
      await show();
      expect(words(document.getElementById(rowLabelId("sync")))).toBe("Sync your devices");
      const before = { paragraphs: [...row()!.querySelectorAll("p")].map(words), buttons: buttons().map(words) };
      expect(before.buttons).toHaveLength(count);
      // Nothing happens on a press yet, so none can be pressed.
      expect(buttons().every((b) => b.disabled)).toBe(true);
      expect(words(row())).toContain(state === "off" ? "Sync is off. What you do" : state.startsWith("on") ? "Sync is on." : "turned off on another device");

      arrive();
      await until(() => buttons().every((b) => !b.disabled));
      expect(buttons().some((b) => b.disabled)).toBe(false);
      const after = [...row()!.querySelectorAll("p")].filter((p) => !p.closest("dialog"));
      expect({ paragraphs: after.map(words), buttons: buttons().map(words) }).toEqual(before);
    });
  }

  it("is found by a search for sync, and hidden by another one", async () => {
    await show("sync");
    expect(words(row())).toContain("Sync your devices");
    await show("export");
    expect(row()).toBeUndefined();
  });
});

describe("what the page warns about while sync is on", () => {
  for (const [when, prepare] of [
    ["before the row has arrived", () => {}],
    ["when the row never arrives", () => ((chunk.missing = true), arrive())],
    ["with the row there", () => arrive()],
  ] as const) {
    it(`is said in the erase dialog and in the restore dialog ${when}`, async () => {
      startSync(CODE);
      prepare();
      await show();
      await settle();
      await press("Erase everything");
      expect(dialog()).toContain(ERASE_WARNING);
      await act(async () => host.querySelector<HTMLDialogElement>("dialog[open]")!.close());
      await chooseBackup();
      expect(dialog()).toContain(RESTORE_WARNING);
    });
  }

  it("is not said while sync is off, and is once it is turned on in another tab", async () => {
    await show();
    await press("Erase everything");
    expect(dialog()).toContain("Erase everything?");
    expect(dialog()).not.toContain("Sync is on");
    startSync(CODE);
    const stored = localStorage.getItem(SYNC_KEY);
    await act(async () => void window.dispatchEvent(new StorageEvent("storage", { key: SYNC_KEY, newValue: stored })));
    expect(dialog()).toContain(ERASE_WARNING);
  });
});

describe("the row for syncing when its file cannot be fetched", () => {
  it("leaves the page standing, and says what to do", async () => {
    chunk.missing = true;
    arrive();
    await show();
    await settle();
    expect(words(host)).not.toContain("couldn't load");
    expect(words(host)).toContain("Download a backup");
    expect(words(row())).toContain("Sync your devices");
    expect(words(row())).toContain("Check your connection, then load this page again.");
  });
});
