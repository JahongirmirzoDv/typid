// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VIM_SKILLS, vimSkill } from "@/content/vim/skills";
import type { VimQuestion, VimTask, VimUnit } from "@/content/vim/types";
import { vimUnit } from "@/content/vim/units";
import { recentResults } from "@/store/db";
import { getProgress } from "@/store/progress";
import { TestPage } from "../practice/testPage";
import { markMet } from "../store";
import { MissedView } from "./MissedView";
import type { CheckItem } from "./steps";
import { UnitEnd } from "./UnitEnd";
import { VimUnitPlayer } from "./VimUnitPlayer";

const task = (word: string): VimTask => ({ say: `Take the x out of ${word}.`, start: `▮x${word}`, goal: word, best: "x", skills: ["delete-char"] });
const question: VimQuestion = { ask: "How do you stop?", choices: ["Press q once more.", "Press x"], answer: 0, why: "It happens to everybody.", skills: ["record"] };
const unitWith = (...steps: object[]) =>
  ({ ...vimUnit("vim-first-win")!, steps: steps.map((s, i) => ({ title: `Title ${i + 1}`, instruction: "Do it.", ...s, id: `vim-first-win.${i + 1}` })) }) as unknown as VimUnit;

let page: TestPage;
beforeEach(async () => {
  window.matchMedia = (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = () => {};
  page = await TestPage.fresh();
});
afterEach(() => page.close());

const heading = () => page.host.querySelector("h2")?.textContent;
const solve = async (one: VimTask) => {
  await page.until(() => page.text.includes(one.say) && document.activeElement === page.field);
  page.type(one.best);
  page.goOn();
};

describe("the end of a unit", () => {
  const nothing = () => {};
  const end = (unit: string, passed: boolean, missed: readonly CheckItem[] = []) => {
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      <UnitEnd unit={vimUnit(unit)!} stars={passed ? 2 : 0} passed={passed} right={4} total={7} xp={0} missed={missed} next={null} onShow={nothing} onCheck={nothing} onAgain={nothing} />,
    );
    return host;
  };

  it("never asks for all of them twice", () => {
    const words = (right: number, total: number, stars: 1 | 2) => {
      const host = document.createElement("div");
      host.innerHTML = renderToStaticMarkup(
        <UnitEnd unit={vimUnit("vim-record")!} stars={stars} passed right={right} total={total} xp={0} missed={[]} next={null} onShow={nothing} onCheck={nothing} onAgain={nothing} />,
      );
      return host.textContent;
    };
    // 85% of 6 is 5.1, so two stars would need all 6 as well.
    expect(words(5, 6, 1)).toContain("All 6 right give you three stars.");
    expect(words(5, 6, 1)).not.toContain("two stars");
    expect(words(5, 7, 1)).toContain("6 right give you two stars, all 7 give you three.");
    expect(words(6, 7, 2)).toContain("All 7 right give you the third star.");
  });

  it("puts one full stop after a right answer", () => {
    expect(end("vim-record", false, [{ kind: "question", question }]).textContent).toContain("Press q once more. It happens to everybody.");
    const bare = { ...question, choices: ["Press q", "Press x"] };
    expect(end("vim-record", false, [{ kind: "question", question: bare }]).textContent).toContain("Press q. It happens to everybody.");
  });

  it("shows the new commands with all of their keys, also a backtick", () => {
    const caps = (host: Element) => [...host.querySelectorAll("kbd")].map((k) => k.textContent);
    expect(caps(end("vim-marks", true))).toEqual(expect.arrayContaining(["ma", "`a", "'a"]));
    // The check of the stage has them in its list.
    expect(caps(end("vim-travel-check", true))).toEqual(expect.arrayContaining(["ma", "`a", "'a"]));
  });
});

describe("what was missed in a check", () => {
  it("puts the focus on a question that comes after a task", async () => {
    page.show(<MissedView items={[{ kind: "task", task: task("plum") }, { kind: "question", question }]} met={new Set()} leave="Back" onSpent={() => {}} onEnd={() => {}} onBack={() => {}} />);
    await solve(task("plum"));
    expect(page.text).toContain(question.ask);
    expect(document.activeElement?.textContent).toBe(question.ask);
  });
});

describe("the frame of a check", () => {
  const LINE = "A few keys more are fine. About twice as many do not count.";

  it("says before the first task how many keys are too many", async () => {
    page.show(<VimUnitPlayer unit={unitWith({ kind: "check", tasks: [task("plum")] })} />);
    await page.until(() => page.field);
    expect(page.text).toContain(LINE);
  });

  it("does not say it where nothing is typed", async () => {
    page.show(<VimUnitPlayer unit={unitWith({ kind: "check", tasks: [], questions: [question] })} />);
    await page.until(() => page.text.includes(question.ask));
    expect(page.text).not.toContain(LINE);
  });
});

describe("a finished finger drill", () => {
  it("cannot be skipped any more, and can be left while it is done once more", async () => {
    page.show(<VimUnitPlayer unit={unitWith({ kind: "fingers", skills: ["delete-char"], times: 2 }, { kind: "check", tasks: [task("plum")] })} />);
    await page.until(() => document.activeElement === page.field);
    expect(page.button("Skip this step")).toBeDefined();
    const keys = vimSkill("delete-char")!.sample;
    page.type(keys + keys);
    expect(page.button("Next step")).toBeDefined();
    expect(page.button("Skip this step")).toBeUndefined();
    page.click("Once more");
    expect(page.button("Skip this step")).toBeUndefined();
    page.click("Next step");
    await page.until(() => heading() === "Title 2");
  });
});

describe("a unit that is opened out of order", () => {
  // The dot is from the first stage, r{char} from the one about typing.
  const unit = unitWith({ kind: "read", blocks: [] }, { kind: "check", tasks: [{ ...task("plum"), skills: ["delete-char", "dot", "replace-char"] }] });
  const objects = { ...unit, ...vimUnit("vim-word-object")!, steps: unit.steps } as VimUnit;
  const needs = () => [...page.host.querySelectorAll<HTMLAnchorElement>("[data-needs] a")].map((a) => a.getAttribute("href")!.replace(/\/$/, ""));

  it("says on its first step what it needs from before, with the way there", async () => {
    await markMet(["delete-char"], Date.now());
    page.show(<VimUnitPlayer unit={objects} />);
    await page.until(() => page.host.querySelector("[data-needs]"));
    expect(needs()).toEqual(["/vim/vim-first-win", "/vim/vim-replace"]);
    page.goOn();
    expect(page.host.querySelector("[data-needs]")).toBeNull();
  });

  it("offers no keys in a check, where asking for them is a miss", async () => {
    page.show(<VimUnitPlayer unit={{ ...unit, ...vimUnit("vim-objects-check")!, steps: unit.steps } as VimUnit} />);
    await page.until(() => page.host.querySelector("[data-needs]"));
    expect(page.host.querySelector("[data-needs]")!.textContent).toContain("Learn them first, or see how far you get.");
  });

  it("says nothing when they are all met", async () => {
    await markMet(VIM_SKILLS.map((s) => s.id), Date.now());
    page.show(<VimUnitPlayer unit={objects} />);
    await page.until(() => page.button("Next"));
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(needs()).toEqual([]);
  });
});

describe("somebody who has everything right the first time", () => {
  const unit = unitWith(
    { kind: "do", hint: "prompted", tasks: [task("plum")] },
    { kind: "do", hint: "unaided", tasks: [task("pear"), task("fig")] },
    { kind: "check", tasks: [task("lime"), task("kiwi")] },
  );

  it("may go straight to the check from the mixed step, and loses nothing by it", async () => {
    page.show(<VimUnitPlayer unit={unit} />);
    await page.until(() => page.field);
    expect(page.button("Go to the check")).toBeUndefined();
    await solve(task("plum"));
    await page.until(() => heading() === "Title 2");
    // One button that leads on.
    expect(page.button("Skip this step")).toBeUndefined();
    page.click("Go to the check");
    expect(heading()).toBe("Title 3");
    for (const word of ["lime", "kiwi"]) await solve(task(word));
    await page.until(() => heading() === "Unit learned");
    expect(getProgress().units["vim-first-win"]).toMatchObject({ stars: 3, checkPassed: true });
    // 100 percent: what was not needed is not counted as skipped.
    expect((await recentResults({ limit: 1 }))[0].accuracy).toBe(100);
  });

  it("reads nothing untrue after a miss in the mixed tasks", async () => {
    page.show(<VimUnitPlayer unit={unit} />);
    await solve(task("plum"));
    await page.until(() => heading() === "Title 2");
    page.click("Skip this one");
    await page.until(() => page.text.includes(task("fig").say));
    expect(page.text).toContain("Before this step you had everything right the first time.");
  });

  it("is not offered it after something was skipped", async () => {
    page.show(<VimUnitPlayer unit={unit} />);
    await page.until(() => page.field);
    page.click("Skip this one");
    await page.until(() => heading() === "Title 2");
    expect(page.button("Go to the check")).toBeUndefined();
    expect(page.button("Skip this step")).toBeDefined();
  });
});
