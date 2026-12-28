// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultRow } from "@/store/db";
import { formatDateTime } from "./format";
import { HistorySection } from "./HistorySection";
import type { StatsData } from "./useStatsData";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no modal dialogs: this stand-in opens and closes one the way a browser does.
type DialogMethods = { showModal?: () => void; close?: () => void };
const proto = HTMLDialogElement.prototype as unknown as DialogMethods;

beforeAll(() => {
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    if (!this.hasAttribute("open")) return;
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

afterAll(() => {
  delete proto.showModal;
  delete proto.close;
});

const AT = Date.UTC(2026, 11, 26, 14, 5);

function result(patch: Partial<ResultRow>): ResultRow {
  return {
    id: "r1",
    at: AT,
    kind: "test",
    mode: "time-30",
    wpm: 40,
    raw: 42,
    accuracy: 96,
    consistency: 70,
    durationMs: 30_000,
    chars: [100, 4, 0, 0],
    updatedAt: AT,
    ...patch,
  };
}

const KEPT = result({ id: "kept", at: AT - 60_000 });
const GONE = result({ id: "gone" });

let host: HTMLDivElement;
let root: Root;
let removeResult: ReturnType<typeof vi.fn<(row: ResultRow) => Promise<void>>>;
let restoreResult: ReturnType<typeof vi.fn<(row: ResultRow) => Promise<void>>>;

function show(results: ResultRow[]) {
  act(() => root.render(<HistorySection data={{ results, removeResult, restoreResult } as unknown as StatsData} />));
}

const dialog = () => host.querySelector("dialog")!;
const words = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
const button = (within: Element, name: string) =>
  [...within.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name || words(b) === name);
const status = () => words(host.querySelector("[role=status]")!);

function press(el: Element | undefined) {
  expect(el).toBeDefined();
  act(() => (el as HTMLElement).click());
}

/** Presses the bin on the row of the result that is to go. */
function askToDelete() {
  press(button(host, `Delete the test from ${formatDateTime(GONE.at)}`));
}

beforeEach(() => {
  removeResult = vi.fn(() => Promise.resolve());
  restoreResult = vi.fn(() => Promise.resolve());
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  show([GONE, KEPT]);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("deleting a result from the history", () => {
  it("asks first, and deletes nothing until the learner says so", () => {
    expect(dialog().hasAttribute("open")).toBe(false);
    askToDelete();
    expect(dialog().hasAttribute("open")).toBe(true);
    expect(words(dialog())).toContain("Delete this result?");
    expect(removeResult).not.toHaveBeenCalled();
  });

  it("says which result it is", () => {
    askToDelete();
    expect(words(dialog())).toContain(`The test from ${formatDateTime(GONE.at)}`);
  });

  it("says plainly what changes: that day's typing time and number of runs", () => {
    askToDelete();
    expect(words(dialog())).toContain("That day's typing time and number of runs go down with it.");
  });

  it("says plainly what stays: the points, the streak and what the keys learned", () => {
    askToDelete();
    const text = words(dialog());
    expect(text).toContain("Your points and your streak stay as they are: you earned them.");
    expect(text).toContain("Your keys keep what they learned from this run.");
    expect(text).toContain("You can undo this for a few seconds.");
  });

  it("keeps the result when the learner says no", () => {
    askToDelete();
    press(button(dialog(), "Cancel"));
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(removeResult).not.toHaveBeenCalled();
    expect(status()).toBe("");
  });

  it("keeps the result when the question is closed with Esc", () => {
    askToDelete();
    // What a browser does on Esc: it closes the dialog and says so.
    act(() => dialog().close());
    expect(removeResult).not.toHaveBeenCalled();
    askToDelete();
    expect(dialog().hasAttribute("open")).toBe(true);
  });

  it("deletes that result when the learner says yes, and offers to undo it", async () => {
    askToDelete();
    await act(async () => {
      button(dialog(), "Delete result")!.click();
    });
    expect(removeResult).toHaveBeenCalledTimes(1);
    expect(removeResult).toHaveBeenCalledWith(GONE);
    expect(dialog().hasAttribute("open")).toBe(false);
    expect(status()).toContain(`Deleted the test from ${formatDateTime(GONE.at)}.`);

    await act(async () => {
      button(host, "Undo")!.click();
    });
    expect(restoreResult).toHaveBeenCalledWith(GONE);
  });
});

describe("free writing in the history", () => {
  const SECONDS = { wpm: [30, 32], burst: [30, 34], errors: [0, 0] };
  const row = (of: ResultRow) => button(host, `Delete the ${of.kind} from ${formatDateTime(of.at)}`)!.closest("tr")!;
  const openChart = (of: ResultRow) => {
    press(button(host, `Show the chart of the ${of.kind} from ${formatDateTime(of.at)}`));
    return host.querySelector("figure")!;
  };

  it("shows a dash for accuracy and says nothing about mistakes, because nobody can know them", () => {
    const zen = result({ id: "zen", mode: "zen", accuracy: 100, seconds: SECONDS });
    const own = result({ id: "own", at: AT - 60_000, kind: "practice", mode: "practice-your-words", accuracy: 100, seconds: SECONDS });
    show([zen, own]);
    for (const r of [zen, own]) {
      expect(row(r).querySelectorAll("td")[5].textContent).toBe("–");
      const chart = words(openChart(r));
      expect(chart).toContain("You finished at 32 wpm.");
      expect(chart).not.toMatch(/mistake/i);
    }
  });

  it("still says so for a test that was typed without one", () => {
    const clean = result({ id: "clean", accuracy: 100, seconds: SECONDS });
    show([clean]);
    expect(row(clean).querySelectorAll("td")[5].textContent).toBe("100%");
    expect(words(openChart(clean))).toContain("You made no mistakes.");
  });
});
