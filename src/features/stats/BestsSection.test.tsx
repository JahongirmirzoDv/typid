// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ResultRow } from "@/store/db";
import { BestsSection } from "./BestsSection";
import type { StatsData } from "./useStatsData";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let seq = 0;
function test(mode: string, wpm: number, info: ResultRow["info"]): ResultRow {
  seq++;
  return {
    id: `r${seq}`,
    at: Date.UTC(2026, 11, 26, 12) + seq,
    kind: "test",
    mode,
    wpm,
    raw: wpm + 2,
    accuracy: 96,
    consistency: 70,
    durationMs: 30_000,
    chars: [100, 4, 0, 0],
    info,
    updatedAt: seq,
  };
}

const EASY = { tier: "200", punctuation: false, numbers: false, difficulty: "normal" };
const HARD = { tier: "10k", punctuation: true, numbers: true, difficulty: "normal" };

let host: HTMLDivElement;
let root: Root;

function show(results: ResultRow[]) {
  act(() => root.render(<BestsSection data={{ results } as StatsData} />));
}

const said = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The table as text: for each row the test, its settings, then the other cells, single spaces. */
function rows(): string[][] {
  return [...host.querySelectorAll("tbody tr")].map((tr) => {
    const [first, ...others] = [...tr.children];
    const [name, settings] = [...first.children];
    return [said(name), said(settings), ...others.map(said)];
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the Personal bests section", () => {
  it("puts the speed right after the test, so a phone shows both without scrolling", () => {
    show([test("time-30", 70, EASY)]);
    const headings = [...host.querySelectorAll("thead th")].map(said);
    expect(headings).toEqual(["Test and settings", "Best speed", "Accuracy", "Tests", "Date"]);
  });

  it("can be scrolled sideways from the keyboard", () => {
    show([test("time-30", 70, EASY)]);
    const box = host.querySelector("table")!.parentElement!;
    expect(box.tabIndex).toBe(0);
    expect(box.getAttribute("role")).toBe("region");
    expect(box.getAttribute("aria-label")).toBe("Personal bests table");
  });

  it("shows one best for each set of settings of a mode, each with its settings in words", () => {
    show([test("time-30", 70, EASY), test("time-30", 64, EASY), test("time-30", 41, HARD)]);
    const time30 = rows().filter((cells) => cells[0] === "time 30");
    expect(time30.map((cells) => cells.slice(0, 5))).toEqual([
      ["time 30", "top 200", "Fastest of all: 70 wpm", "96%", "2"],
      ["time 30", "top 10,000 · punctuation · numbers", "41 wpm", "96%", "1"],
    ]);
  });

  it("names a quote's best by the length of the quote", () => {
    show([
      test("quote-all", 50, { difficulty: "normal", quoteLength: "short" }),
      test("quote-long", 44, { difficulty: "normal", quoteLength: "long" }),
    ]);
    const quotes = rows().filter((cells) => cells[0] === "quotes");
    expect(quotes.map((cells) => cells.slice(0, 3))).toEqual([
      ["quotes", "short", "Fastest of all: 50 wpm"],
      ["quotes", "long", "44 wpm"],
    ]);
  });

  it("still lists the modes not taken yet", () => {
    show([test("time-30", 70, EASY)]);
    expect(rows().filter((cells) => cells[2] === "Not taken yet").map((cells) => cells[0])).toEqual([
      "time 15",
      "time 60",
      "time 120",
      "words 10",
      "words 25",
      "words 50",
      "words 100",
      "quotes",
    ]);
  });

  it("says in plain words that a best is only compared with tests taken the same way", () => {
    show([test("time-30", 70, EASY)]);
    expect(host.textContent).toContain("Each set of settings has a best of its own");
  });

  it("asks for a first test while there are none", () => {
    show([]);
    expect(host.querySelector("table")).toBeNull();
    expect(host.textContent).toContain("No bests yet");
  });
});
