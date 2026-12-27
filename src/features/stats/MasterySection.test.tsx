// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSyncStatus } from "@/features/sync/status";
import { updateKnowledge, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { MasterySection } from "./MasterySection";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 12, attempts: 1, completedAt: 5 };
const NOTHING_CHOSEN = "Choose a key on the map";

let host: HTMLDivElement;
let root: Root;

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
const said = () => (host.textContent ?? "").replace(/\s+/g, " ");
const card = () => host.querySelector('[aria-live="polite"]')?.textContent ?? "";
/** The F key on the picture of the keyboard. */
const keyF = () => host.querySelector<HTMLElement>('[data-code="KeyF"]')!;
/** How many characters have their Place light on, as the map counts them. */
const placesLit = () => [...host.querySelectorAll("dt")].find((dt) => dt.textContent === "Place")?.nextElementSibling?.textContent;

/** A round of syncing: another device found out where F is, and that is stored here now. */
async function arrives() {
  await updateKnowledge("qwerty", "f", 5, (k) => ({ ...k, place: { streak: 3, lastDay: "2026-12-26", lit: true } }));
  act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
}

beforeEach(async () => {
  await wipeData();
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true, profile: "new", units: { "home-fj": learned } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<MasterySection />));
  for (let i = 0; i < 100 && !said().includes("characters learned"); i++) await settle();
  await settle();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the mastery map on the stats page", () => {
  it("shows what arrives, and keeps the chosen key, its card, the view and the focus", async () => {
    expect(card()).toContain(NOTHING_CHOSEN);
    expect(placesLit()).toBe("0");
    const key = keyF();
    act(() => {
      key.focus();
      key.click();
    });
    expect(card()).toContain("left index finger");

    await arrives();
    // Not for a moment: the page below would jump up and down again.
    expect(card()).toContain("left index finger");
    for (let i = 0; i < 100 && placesLit() !== "1"; i++) await settle();
    expect(placesLit()).toBe("1");
    expect(card()).toContain("left index finger");
    expect(keyF()).toBe(key);
    expect(document.activeElement).toBe(key);
  });
});
