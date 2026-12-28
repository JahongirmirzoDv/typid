// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { readVim } from "../store";
import { GolfView } from "./GolfView";
import { TestPage } from "./testPage";

const hole = (id: string, say: string): VimTask => ({ id, say, start: "a re▮d car", goal: "a blue car", best: "ciwblue<Esc>", skills: ["change-word"] });
let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
});
afterEach(() => page.close());

it("comes back from a hole to its place in the list", async () => {
  page.show(<GolfView holes={[hole("golf-one", "The first."), hole("golf-two", "The second.")]} notes={await readVim()} met={new Set()} />);
  // The page has just opened: nothing is taken from the learner.
  expect(document.activeElement).toBe(document.body);
  page.click("Hole 2");
  expect(document.activeElement).toBe(page.field);
  page.click("All holes");
  // Not the button in it: an Enter that is still down would open the hole again.
  expect(document.activeElement?.tagName).toBe("LI");
  expect(document.activeElement?.textContent).toContain("The second.");
});
