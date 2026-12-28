// @vitest-environment jsdom
import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useProgress, type UnitProgress } from "@/store/progress";
import { TestPage } from "../practice/testPage";
import { VimCertificate } from "./VimCertificate";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const passed: UnitProgress = { stars: 2, checkPassed: true, bestAccuracy: 90, bestWpm: 0, attempts: 1, completedAt: 1 };

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
});
afterEach(() => page.close());

const paper = () => page.host.querySelector("canvas");

describe("the Vim certificate", () => {
  it("opens with the exam and with nothing else", () => {
    useProgress.setState({ units: { "vim-modes": passed, "final-exam": passed } });
    page.show(<VimCertificate />);
    expect(paper()).toBeNull();
    expect(page.text).toContain("It opens when you pass the Vim exam");
    expect(page.text).toContain("1 of 91 units");
    act(() => useProgress.setState({ units: { "vim-exam": { ...passed, checkPassed: false } } }));
    expect(paper()).toBeNull();
    act(() => useProgress.setState({ units: { "vim-exam": passed } }));
    expect(paper()).not.toBeNull();
  });

  it("carries the name that is typed, the size of the course, and no speed", () => {
    useProgress.setState({ units: { "vim-exam": passed } });
    page.show(<VimCertificate />);
    act(() => useProgress.getState().patch({ certificateName: "Noor" }));
    const says = paper()!.getAttribute("aria-label")!;
    expect(says).toContain("Noor");
    expect(says).toContain("Typid Vim course: 91 units, 135 commands");
    expect(says).not.toMatch(/wpm|words per minute|accredited/i);
  });
});
