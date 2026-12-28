// @vitest-environment jsdom
import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { TestPage } from "../practice/testPage";
import { markMet } from "../store";
import { CommandsPage } from "./CommandsPage";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
  window.history.replaceState(null, "", "/vim/commands/");
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => page.close());

const rows = () => [...page.host.querySelectorAll('li[id^="command-"]')].map((li) => li.id.slice("command-".length));
const search = (text: string) => {
  const input = page.host.querySelector<HTMLInputElement>('input[aria-label="Search commands"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return input;
};

describe("the page of all commands", () => {
  it("lists all of them, and those of the search while something is typed", async () => {
    page.show(<CommandsPage />);
    expect(rows()).toHaveLength(VIM_SKILLS.length);
    search("delete to the end");
    await page.until(() => rows().length < VIM_SKILLS.length);
    expect(rows()[0]).toBe("delete-to-end");
    search("no such thing at all");
    await page.until(() => page.text.includes("No command found"));
  });

  it("opens the first result with Enter, ready to be tried", async () => {
    page.show(<CommandsPage />);
    const input = search("ciw");
    act(() => input.form!.requestSubmit());
    await page.until(() => page.field);
    expect(window.location.hash).toBe("#command-change-word");
    expect(page.host.querySelector("#command-change-word button")!.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(page.field);
  });

  it("says at a command what is different with it in other editors", async () => {
    window.history.replaceState(null, "", "/vim/commands/#command-global");
    page.show(<CommandsPage />);
    await page.until(() => page.field);
    expect(page.host.querySelector("#command-global")!.textContent).toContain("In VS Code, as of December 2026: Its Vim extension does not know :g and :v.");
    // A command that is the same everywhere has no such line.
    expect(page.host.querySelector("#command-dot")!.textContent).not.toContain("VS Code");
  });

  it("prints which commands other editors do not have", () => {
    page.show(<CommandsPage />);
    const sheet = page.host.querySelector('[data-testid="cheat-sheet"]')!;
    const lines = [...sheet.querySelectorAll("dd")].map((dd) => dd.textContent!);
    expect(lines.filter((line) => line.endsWith(" Not in VS Code."))).toHaveLength(3);
    expect(lines.filter((line) => line.endsWith(" Not in VS Code or JetBrains editors."))).toHaveLength(1);
    expect(sheet.textContent).toContain("What this sheet says about VS Code and JetBrains editors is as of December 2026.");
  });

  it("opens the command a link names", async () => {
    window.history.replaceState(null, "", "/vim/commands/#command-a-word");
    page.show(<CommandsPage />);
    await page.until(() => page.field);
    expect(page.host.querySelector('[aria-expanded="true"]')!.closest("li")!.id).toBe("command-a-word");
  });

  it("never lets the learner press the keys that close the page", async () => {
    window.history.replaceState(null, "", "/vim/commands/#command-insert-delete-word");
    page.show(<CommandsPage />);
    await page.until(() => page.field);
    act(() => page.field!.focus());
    page.type("ione two");
    expect(page.text).not.toContain("then press w");
    expect(page.text).toContain("Ctrl-Backspace");
    page.type("<C-w>"); // What the box makes of Ctrl-Backspace.
    expect(page.text).toContain("That is it");
  });

  it("shows and prints only the commands met, once there are any and it is asked to", async () => {
    page.show(<CommandsPage />);
    expect(page.button("Only the ones I met")).toBeUndefined();
    await act(() => markMet(["change-word", "dot"], 1000));
    await page.until(() => page.text.includes("2 met"));
    expect(page.text).toContain("on two or three different days");
    page.click("Only the ones I met");
    expect(rows().sort()).toEqual(["change-word", "dot"]);
    expect(page.button("Print the ones I met")).toBeDefined();
  });
});
