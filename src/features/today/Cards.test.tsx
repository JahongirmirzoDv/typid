// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openedFromToday } from "@/features/learn/UnitResult";
import { NewKeysCard } from "./Cards";
import type { PlanUnit } from "./plan";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const UNIT: PlanUnit = { id: "home-fj", title: "F and J", newKeys: ["f", "j"], minutes: 8 };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("NewKeysCard", () => {
  it("opens the unit on its own page, marked as opened from today's session", () => {
    act(() => root.render(<NewKeysCard unit={UNIT} first={false} onSkip={() => {}} />));
    const start = [...host.querySelectorAll("a")].find((a) => a.textContent?.trim() === "Start");
    const address = new URL(start!.getAttribute("href")!, "http://typid.test");
    expect(address.pathname).toBe("/learn/home-fj/");
    // The unit's result reads this mark to offer "Back to today's session".
    expect(openedFromToday(address.search)).toBe(true);
  });

  it("says which button brings the learner back when the unit is finished", () => {
    act(() => root.render(<NewKeysCard unit={UNIT} first={false} onSkip={() => {}} />));
    const note = [...host.querySelectorAll("p")].find((p) => p.textContent?.startsWith("The unit opens on its own page."));
    // The button on the unit's result is called "Back to today's session" (src/features/learn/UnitResult.tsx).
    expect(note?.textContent).toBe("The unit opens on its own page. When you finish it, press Back to today's session and carry on here.");
    expect(note?.querySelector("strong")?.textContent).toBe("Back to today's session");
  });
});
