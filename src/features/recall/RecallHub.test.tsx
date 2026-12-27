// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncStatus } from "@/features/sync/status";
import { updateKnowledge, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { saveBest } from "./best";
import { RecallHub } from "./RecallHub";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };

let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const said = () => (host.textContent ?? "").replace(/\s+/g, " ");
const card = (id: string) => host.querySelector(`a[href="/recall/${id}/"]`)?.textContent ?? "";
/** How many keys have their Place light on, as the page counts them. */
const placesLit = () => /So far: Place (\d+)/.exec(said())?.[1];

beforeEach(async () => {
  await wipeData();
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile: "new", units: { "home-fj": learned } });
  await saveBest("qwerty", "find", { correct: 7, total: 10, avgMs: 1500 }, 5);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<RecallHub />));
  for (let i = 0; i < 100 && !card("find").includes("7 of 10"); i++) await settle();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the list of recall exercises, when something arrives from another device", () => {
  it("shows the new bests and lights, without taking the old ones away meanwhile", async () => {
    expect(card("find")).toContain("Best 7 of 10");
    expect(card("place")).toContain("Not played yet");
    expect(placesLit()).toBe("0");

    await saveBest("qwerty", "find", { correct: 9, total: 10, avgMs: 1400 }, 6);
    await saveBest("qwerty", "place", { correct: 4, total: 10, avgMs: 1800 }, 6);
    await updateKnowledge("qwerty", "f", 6, (k) => ({ ...k, place: { streak: 3, lastDay: "2026-12-26", lit: true } }));
    const link = host.querySelector<HTMLElement>('a[href="/recall/find/"]')!;
    link.focus();
    act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
    expect(card("find")).toContain("Best 7 of 10");

    for (let i = 0; i < 100 && !card("find").includes("9 of 10"); i++) await settle();
    expect(card("find")).toContain("Best 9 of 10");
    expect(card("place")).toContain("Best 4 of 10");
    expect(placesLit()).toBe("1");
    expect(document.activeElement).toBe(link);
  });
});
