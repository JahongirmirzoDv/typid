// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncStatus } from "@/features/sync/status";
import { wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { saveBest } from "./best";
import { RecallExercise } from "./RecallExercise";
import type { RoundResult } from "./Round";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// A round that ends on one press, with 8 of 10 right.
vi.mock("./Round", () => ({
  Round: ({ onDone }: { onDone(result: RoundResult): void }) => (
    <button
      onClick={() =>
        onDone({ score: { correct: 8, total: 10, percent: 80, avgMs: 1500, missed: [], slowest: [] }, unreached: [], durationMs: 15_000, at: 9 })
      }
    >
      end the round
    </button>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };

let host: HTMLDivElement;
let root: Root;

const said = () => (host.textContent ?? "").replace(/\s+/g, " ");
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 10))));
/** Waits for something that is read from the database. */
async function until(text: string) {
  for (let i = 0; i < 100 && !said().includes(text); i++) await settle();
  expect(said()).toContain(text);
}
/** Stored on another device, and brought here. */
const arrives = async (correct: number) => {
  await saveBest("qwerty", "find", { correct, total: 10, avgMs: 1500 }, 6);
};

beforeEach(async () => {
  await wipeData();
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile: "new", units: { "home-fj": learned } });
  await saveBest("qwerty", "find", { correct: 7, total: 10, avgMs: 1500 }, 5);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<RecallExercise id="find" />));
  await until("Your best: 7 of 10");
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("a recall exercise, when a better round arrives from another device", () => {
  it("shows it", async () => {
    await arrives(9);
    act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
    await until("Your best: 9 of 10");
  });

  it("does not call a round the new best when a better one is stored by now", async () => {
    act(() => button("Start")!.click());
    await arrives(9);
    act(() => button("end the round")!.click());
    await until("Your best is 9 of 10");
    expect(said()).not.toContain("New best");
  });

  it("calls it the new best when it is", async () => {
    act(() => button("Start")!.click());
    act(() => button("end the round")!.click());
    await settle();
    expect(said()).toContain("New best. Your best before was 7 of 10");
  });
});
