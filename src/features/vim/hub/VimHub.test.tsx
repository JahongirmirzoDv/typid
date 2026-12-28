// @vitest-environment jsdom
import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { VIM_UNITS, vimUnitsOfStage } from "@/content/vim/units";
import { newVimKnowledge } from "@/engine/vimSkill";
import { setValue } from "@/store/db";
import { useProgress, type UnitProgress } from "@/store/progress";
import { TestPage } from "../practice/testPage";
import { SKILL_NOTE } from "../notes";
import { readVim } from "../read";
import { markMet, noteAnswer, noteHabit } from "../store";
import { PLACEMENT } from "./placementTasks";
import { PlacementView } from "./PlacementView";
import { VimHub } from "./VimHub";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => (
    <a href={href} data-prefetch={prefetch} {...rest}>
      {children}
    </a>
  ),
}));

const learned: UnitProgress = { stars: 3, checkPassed: true, bestAccuracy: 100, bestWpm: 0, attempts: 1, completedAt: 1 };
const DAY = 86_400_000;

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
  window.location.hash = "";
});
afterEach(() => page.close());

const link = (name: string) => [...page.host.querySelectorAll("a")].find((a) => a.textContent?.trim().startsWith(name))?.getAttribute("href");

describe("the Vim hub", () => {
  it("is prerendered for a newcomer: what Vim is, a box, and the way in", () => {
    const html = renderToStaticMarkup(<VimHub />);
    expect(html).toContain("Learn Vim from zero");
    expect(html).toContain('href="/vim/vim-modes/"');
    expect(html).toContain("The door should be blue.");
    expect(html).toContain("Typid is not connected with the Vim project.");
  });

  it("lets a newcomer change a word and repeat it with the dot, and then leads to the first unit", async () => {
    page.show(<VimHub />);
    await page.until(() => document.activeElement === page.field);
    page.type("ciwblue<Esc>");
    expect(page.lines[0]).toBe("Paint the door blue.");
    page.type("j.j.");
    expect(page.lines).toEqual(["Paint the door blue.", "Paint the gate blue.", "Paint the wall blue."]);
    expect(link("Start from zero")).toBe("/vim/vim-modes/");
  });

  it("shows a learner the next unit and how far they are", async () => {
    useProgress.setState({ units: { "vim-modes": learned, "vim-hjkl": learned } });
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Continue"));
    expect(link("Open unit 3")).toBe("/vim/vim-fix/");
    expect(page.text).toContain(`2 of ${VIM_UNITS.length} units learned`);
    expect(page.text).toContain("Nothing to come back to today");
    expect(page.text).not.toContain("Learn Vim from zero");
  });

  it("tells somebody who had finished the course about a new unit, and not that one is missing", async () => {
    const old = VIM_UNITS.filter((u) => u.id !== "vim-at-work").map((u) => [u.id, learned]);
    useProgress.setState({ units: Object.fromEntries(old) });
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Course complete"));
    expect(page.text).toContain("90 of 90 units learned");
    // Seven of the last stage and its new one, which is not counted.
    expect(page.text).toContain("7/7 units learned");
    expect(page.text).toContain("14 stages, 90 short units");
    expect(page.text).toContain("To read when you like: Vim at work.");
    expect(link("Vim at work")).toBe("/vim/vim-at-work/");
    act(() => useProgress.setState({ units: { ...Object.fromEntries(old), "vim-at-work": learned } }));
    await page.until(() => page.text.includes("91 of 91 units learned"));
    expect(page.text).not.toContain("To read when you like");
  });

  it("shows the way out to somebody who is stuck in Vim right now", async () => {
    expect(renderToStaticMarkup(<VimHub />)).toMatch(/Stuck in Vim right now\?[^]*?href="\/vim\/exit\/"[^>]*>Get out in one minute\./);
    useProgress.setState({ units: { "vim-modes": learned } });
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Continue"));
    expect(link("Get out in one minute.")).toBe("/vim/exit/");
  });

  it("begins at the first unit for somebody who only answered questions of the lessons, on a phone say", async () => {
    // All that the first stage teaches, said right. Nothing of it was ever done.
    await noteAnswer(vimUnitsOfStage("start").flatMap((u) => u.teaches), true, Date.now());
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Open unit"));
    expect(link("Open unit 1")).toBe("/vim/vim-modes/");
  });

  it("offers the reviews that are due, and the slow habit", async () => {
    const now = Date.now();
    await markMet(["change-word", "a-word", "delete-line"], now - 3 * DAY);
    await noteAnswer(["delete-line"], true, now - 3 * DAY);
    for (let i = 0; i < 4; i++) await noteHabit("delete-one-by-one", "seen", now);
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Start the reviews"));
    expect(link("Start the reviews")).toBe("/vim/practice/review/");
    expect(page.text).toContain("Your commands");
    expect(page.text).toContain(`0 of ${VIM_SKILLS.length} learned, 3 met`);
    expect(page.text).toContain("on two or three different days");
    expect(page.text).toContain("Deleting letter by letter");
    expect(link("Practise it")).toBe("/vim/practice/slow/");
  });

  it("does not say that all is fresh when the ten of today are done and more is due", async () => {
    const now = Date.now();
    // Ten were asked today and come back in two days. Four are due and have to wait.
    for (const [i, { id }] of VIM_SKILLS.slice(0, 14).entries())
      await setValue(SKILL_NOTE + id, { ...newVimKnowledge(id, now - 3 * DAY), review: i < 10 ? { box: 1, due: now + 2 * DAY, last: now } : { box: 0, due: now - DAY, last: null } }, now);
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Today's reviews"));
    expect(page.text).toContain("That is enough for today. The rest can wait.");
    expect(page.text).not.toContain("It is all still fresh");
  });

  it("says how long the course is, and from where on it can be used", () => {
    const html = renderToStaticMarkup(<VimHub />);
    expect(html).toMatch(/about \d+ hours/);
    expect(html).toContain(`unit ${VIM_UNITS.find((u) => u.id === "vim-your-editor")!.number}`);
  });

  it("opens the placement by its address, so that Back leaves it", async () => {
    window.location.hash = "#placement";
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Find your place"));
    window.location.hash = "";
    await page.until(() => page.text.includes("Learn Vim from zero"));
  });
});

describe("the placement", () => {
  it("marks what was shown as met, gives no stars, and names the unit where the course is new", async () => {
    page.show(<PlacementView />);
    page.click("Begin");
    // The first two tasks solved, the next two skipped: it stops there by itself.
    for (const { task } of PLACEMENT.slice(0, 2)) {
      await page.until(() => page.field);
      act(() => page.field!.focus());
      page.type(task.best);
      page.goOn();
    }
    page.click("Skip this one");
    page.click("Skip this one");
    await page.until(() => page.text.includes("Your place"));
    expect(page.text).toMatch(/Start at unit \d+/);
    await vi.waitFor(async () => expect(Object.keys((await readVim()).skills).length).toBeGreaterThan(0));
    expect(useProgress.getState().units).toEqual({});
  });

  it("counts the task that was just solved when it is stopped there, and the hub goes on from that place", async () => {
    page.show(<PlacementView />);
    page.click("Begin");
    await page.until(() => page.field);
    act(() => page.field!.focus());
    page.type(PLACEMENT[0].task.best);
    page.click("Stop here");
    await page.until(() => page.text.includes("Your place"));
    const unit = /Start at unit (\d+)/.exec(page.text)![1];
    expect(unit).not.toBe("1");
    await vi.waitFor(async () => expect((await readVim()).placed).toEqual([...PLACEMENT[0].stages]));
    page.show(<VimHub />);
    await page.until(() => page.text.includes("Open unit"));
    expect(link(`Open unit ${unit}`)).toBeDefined();
  });

  it("brings each task into a low window", async () => {
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.stubGlobal("innerHeight", 360);
    // The task begins 200 px from the top, and its box ends 90 px under the window: 90 px and 16 of room.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return (this.classList.contains("vb") ? { top: 250, bottom: 450 } : { top: 200, bottom: 220 }) as DOMRect;
    });
    page.show(<PlacementView />);
    page.click("Begin");
    expect(scrollBy.mock.calls).toEqual([[0, 106]]);
    page.click("Skip this one");
    page.goOn();
    await page.until(() => page.text.includes(PLACEMENT[1].task.say));
    expect(scrollBy.mock.calls.length).toBe(2);
    vi.unstubAllGlobals();
  });

  it("sends somebody who can do none of it to the first unit", async () => {
    page.show(<PlacementView />);
    page.click("Begin");
    page.click("Skip this one");
    page.click("Skip this one");
    await page.until(() => page.text.includes("A fresh start"));
    expect(page.text).toContain("Start at unit 1");
  });
});
