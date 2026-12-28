// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qwerty } from "@/content/layouts";
import { useToday } from "@/features/motivation";
import { db, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { Recap } from "./RecapPart";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/features/learn/MasteryMap", () => ({ MasteryMap: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 30))));
const minutes = (day: string, n: number) => db().days.put({ day, activeMs: n * 60_000, runs: 1, xp: 0, updatedAt: 1 } as never);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await wipeData();
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  useSettings.setState({ ...DEFAULT_SETTINGS, dailyGoalMinutes: 10 });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const show = async () => {
  act(() =>
    root.render(
      <Recap day="2026-12-29" review={null} reviewSkipped={false} list={[]} layout={qwerty} taught={new Set()} knownKeys={[]} nextUnit={null} finished={false} onDone={() => {}} />,
    ),
  );
  await settle();
};

describe("the minutes in the recap", () => {
  it("are those of the day", async () => {
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    await minutes("2026-12-29", 8);
    await show();
    expect(host.textContent).toContain("8 of 10 minutes today");
  });

  it("stay when midnight passes with the recap on the screen", async () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 59));
    await minutes("2026-12-29", 8);
    await show();
    vi.setSystemTime(new Date(2026, 11, 30, 0, 1));
    act(() => useToday.getState().set("2026-12-30", 0));
    await settle();
    expect(host.textContent).toContain("8 of 10 minutes today");
  });

  it("are those of both days for a session that went past midnight", async () => {
    vi.setSystemTime(new Date(2026, 11, 30, 0, 10));
    await minutes("2026-12-29", 5);
    await minutes("2026-12-30", 3);
    await show();
    expect(host.textContent).toContain("8 of 10 minutes today");
  });
});
