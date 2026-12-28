// @vitest-environment jsdom
import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXIT_TASKS } from "@/content/vim/exit";
import { countRows } from "@/store/db";
import { useProgress } from "@/store/progress";
import { TestPage } from "../practice/testPage";
import { ExitPage } from "./ExitPage";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
});
afterEach(() => page.close());

const links = () => [...page.host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
const headings = () => [...page.host.querySelectorAll("h1, h2")].map((h) => h.textContent);

describe("the page for somebody who is stuck in Vim", () => {
  it("says it all without a script, the way out first", () => {
    const html = renderToString(<ExitPage />);
    const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ");
    const places = ["How to get out of Vim", "Press Esc twice", "Save and leave", "Leave without saving", "Did git open Vim?", "No write since last change", "recording @q", "ATTENTION"].map((s) => text.indexOf(s));
    expect(places.every((p) => p >= 0)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
  });

  it("has a way out of each corner that real Vim was seen to hold people in", () => {
    const text = renderToString(<ExitPage />).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
    // A swap file: after r the old copy is still there, and pressing r again another day would undo saved work.
    expect(text).toContain("Vim asks once more the next time you open the file: then press d, which deletes the old copy.");
    // Vim was put to sleep, and there is no other window.
    expect(text).toContain("Press q, type fg in the same terminal, and press Enter");
    // Ex mode, where Esc is not a way to anything.
    expect(text).toContain("Entering Ex mode");
    expect(text).toContain("Type visual and press Enter.");
    expect(text).toContain("^[");
    expect(text).toContain("E32: No file name");
    expect(text).toContain("Do you see a help text? Type :q first");
    expect(text).toContain("git merge --abort");
  });

  it("has a heading for each part, and a line to the course at the end", () => {
    page.show(<ExitPage />);
    expect(headings()).toEqual(["How to get out of Vim", "Did git open Vim?", "What does Vim say?", "Let git open another editor", "Try it here"]);
    expect(links().at(-1)).toBe("/vim/");
  });

  it("lets you try each way out, and writes nothing down about somebody who never chose Vim", async () => {
    const before = { rows: await countRows(), progress: JSON.stringify(useProgress.getState()) };
    page.show(<ExitPage />);
    for (const [i, task] of EXIT_TASKS.entries()) {
      await page.until(() => page.text.includes(task.say));
      expect(page.text).toContain(`${i + 1} of ${EXIT_TASKS.length}`);
      page.field!.focus();
      // The page says to press Esc twice, and the second one is no mistake.
      const [first, last] = task.best.split("<Esc>");
      page.type(`${first}<Esc><Esc>`);
      expect(page.text).not.toMatch(/does nothing|not possible|Vim says/i);
      page.type(last);
      page.goOn();
    }
    expect(page.text).toContain("You can get out of Vim now.");
    expect({ rows: await countRows(), progress: JSON.stringify(useProgress.getState()) }).toEqual(before);
  });
});
