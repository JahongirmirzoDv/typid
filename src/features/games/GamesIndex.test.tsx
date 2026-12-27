// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useSyncStatus } from "@/features/sync/status";
import type { ScoreRow } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { GamesIndex } from "./GamesIndex";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let saved: ScoreRow[] = [];
vi.mock("@/store/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/store/db")>()),
  topScores: (game: string) => Promise.resolve(saved.filter((r) => r.game === game)),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("shows a best score that arrived from another device", async () => {
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  const host = document.createElement("div");
  const root = createRoot(host);
  const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
  act(() => root.render(<GamesIndex />));
  await settle();
  const card = () => host.querySelector('a[href="/games/climber/"]')?.textContent;
  expect(card()).toContain("Not played yet");
  saved = [{ id: "phone", game: "climber", score: 77, at: 1 }];
  act(() => useSyncStatus.setState((s) => ({ arrived: s.arrived + 1 })));
  await settle();
  expect(card()).toMatch(/Best\s*77/);
  act(() => root.unmount());
});
