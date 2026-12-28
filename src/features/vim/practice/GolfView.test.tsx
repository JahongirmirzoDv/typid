// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { parseKeys } from "@/engine/vim/keys";
import { readVim } from "../store";
import { GolfView } from "./GolfView";
import { loadPools } from "./session";
import { keysUsed } from "./summary";
import { TestPage } from "./testPage";
import { wantedTasks } from "./wants";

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

it("counts our way by the answer that it shows, not by a longer one that is good enough elsewhere", async () => {
  // ciw, 4 letters and Esc are 8 keys. dw, i, 5 characters and Esc are 9.
  const long: VimTask = { ...hole("golf-one", "The first."), start: "a ▮red car", also: ["dwiblue <Esc>"] };
  const notes = { ...(await readVim()), bests: { "golf-one": { keys: 9, ms: 1000, at: 1 } } };
  page.show(<GolfView holes={[long]} notes={notes} met={new Set()} />);
  expect(page.text).toContain("Your best: 9 keys");
  expect(page.text).not.toContain("as ours");
  page.click("Hole 1");
  expect(page.text).toContain("Our way: 8");
  page.type("ciwblue<Esc>");
  await page.until(() => page.text.includes("your new best"));
  page.click("All holes");
});

it("counts the next try after help, when it was done alone", async () => {
  page.show(<GolfView holes={[hole("golf-one", "The first.")]} notes={await readVim()} met={new Set()} />);
  page.click("Hole 1");
  page.click("Show me the keys");
  page.type("ciwblue<Esc>");
  expect(page.text).toContain("does not count");
  page.click("Do it again");
  // The help is closed, and can be asked for again.
  expect(page.text).toContain("Show me the keys");
  page.type("ciwblue<Esc>");
  await page.until(() => page.text.includes("Your best: 8"));
});

it("has no hole where our answer is longer than another one of ours", async () => {
  const holes = wantedTasks("golf", (await loadPools(["master"])).tasks);
  for (const task of holes) for (const other of task.also ?? []) expect(keysUsed(task, parseKeys(other)), `${task.id} ${other}`).toBeGreaterThanOrEqual(keysUsed(task, parseKeys(task.best)));
});
