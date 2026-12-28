// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { VimJob, VimStep, VimTask, VimUnit } from "@/content/vim/types";
import { vimUnit } from "@/content/vim/units";
import { getProgress } from "@/store/progress";
import { TestPage } from "../practice/testPage";
import { readPlace } from "../store";
import { VimUnitPlayer } from "./VimUnitPlayer";

/** A task that `x` solves. */
const task = (word: string): VimTask => ({ say: `Take the x out of ${word}.`, start: `▮x${word}`, goal: word, best: "x", skills: ["delete-char"] });
const FRUIT = ["apple", "plum", "pear", "fig"].map(task);

/** A unit with these steps in it, and a name that the store knows. */
const unitWith = (...steps: object[]) =>
  ({ ...vimUnit("vim-first-win")!, steps: steps.map((s, i) => ({ title: `Title ${i + 1}`, instruction: "Do it.", ...s, id: `vim-first-win.${i + 1}` })) }) as unknown as VimUnit;
const check = { kind: "check", tasks: FRUIT };

let page: TestPage;
beforeEach(async () => {
  window.matchMedia = (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = () => {};
  page = await TestPage.fresh();
});
afterEach(() => page.close());

const heading = () => page.host.querySelector("h2")?.textContent;
/** For each thing in a step: was it right? As it is kept for the next visit. */
const kept = (unit: VimUnit, step: number) =>
  readPlace(
    unit.id,
    unit.steps.map((s: VimStep) => s.id),
  )?.done[unit.steps[step].id]?.map((d) => d.right);
const solve = async (one: VimTask) => {
  await page.until(() => page.text.includes(one.say) && document.activeElement === page.field);
  page.type(one.best);
  page.goOn();
};

describe("what is counted when two things come in one turn", () => {
  it("is the last task of a check too, when it is skipped", async () => {
    page.show(<VimUnitPlayer unit={unitWith(check)} />);
    for (const one of FRUIT.slice(0, 3)) await solve(one);
    await page.until(() => page.text.includes(FRUIT[3].say));
    page.click("Skip this one");
    await page.until(() => heading() === "Unit learned");
    // 3 of 4 is 75 percent: one star. Without the skipped one it would be 3 of 3, and three stars.
    expect(page.text).toContain("3 of 4 right.");
    expect(getProgress().units["vim-first-win"]).toMatchObject({ stars: 1, bestAccuracy: 75 });
  });

  it("is each note of a job, when one key ticks two", async () => {
    const job: VimJob = {
      id: "list",
      title: "A list",
      language: "text",
      start: "▮draft: old list\nmilk\nbread",
      goal: "milk\nbread",
      notes: [
        { say: "Take out the word draft.", gone: ["draft"], best: "dd", skills: ["delete-line"] },
        { say: "Take out the words old list.", gone: ["old list"], best: "dd", skills: ["delete-line"] },
      ],
    };
    const unit = unitWith({ kind: "job", job }, check);
    page.show(<VimUnitPlayer unit={unit} />);
    await page.until(() => document.activeElement === page.field);
    page.type("dd");
    expect(page.text).toContain("Every note is done");
    expect(kept(unit, 0)).toEqual([true, true]);
  });
});

describe("a step that is done a second time", () => {
  it("keeps what was right when its tasks are skipped now", async () => {
    const trees = ["oak", "elm"].map(task);
    const unit = unitWith({ kind: "do", hint: "prompted", tasks: trees }, check);
    page.show(<VimUnitPlayer unit={unit} />);
    for (const one of trees) await solve(one);
    await page.until(() => heading() === "Title 2");
    // Not the button "Back to the text".
    act(() => [...page.host.querySelectorAll("button")].find((b) => b.textContent === "Back")!.click());
    for (const one of trees) {
      await page.until(() => page.text.includes(one.say));
      page.click("Skip this one");
    }
    await page.until(() => heading() === "Title 2");
    expect(kept(unit, 0)).toEqual([true, true]);
  });
});
