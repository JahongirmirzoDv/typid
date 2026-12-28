// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { VimJob } from "@/content/vim/types";
import { TestPage } from "../practice/testPage";
import { JobView } from "./JobView";

const job: VimJob = {
  id: "a-job",
  title: "A job",
  language: "text",
  start: "a re▮d car\nold\nold boat",
  goal: "a blue car\nnew boat",
  notes: [
    { say: "Make it blue.", has: ["blue"], best: "ciwblue<Esc>", skills: ["change-word"] },
    { say: "Take out the second line.", gone: ["old\nold"], best: "jdd", skills: ["delete-line"] },
    { say: "The boat is new.", has: ["new boat"], best: "0ciwnew<Esc>", skills: ["change-word"] },
  ],
};
let page: TestPage;
let told: number[];
const open = (from?: number) => page.show(<JobView job={job} met={new Set()} nextLabel="Next" from={from} onNote={(n) => told.push(n)} onNext={() => {}} />);
beforeEach(async () => {
  told = [];
  page = await TestPage.fresh();
  open();
});
afterEach(() => page.close());

const live = () => page.host.querySelector(".vb [role=status]")!.textContent!.replace("\u00a0", "");
const says = () => page.host.querySelector(".vb-says")!.textContent;
const showKeys = (n: number) => act(() => [...page.host.querySelectorAll("li")][n].querySelector("button")!.click());

it("does not call a mode later that the notes need", () => {
  page.type("ciw");
  expect(says()).toBe("");
  expect(live()).toBe("Insert mode.");
  page.type("blue<Esc>");
  expect(live()).toBe("Normal mode. One note is done. 2 to go. Line 1: a blue car");
  page.type("v");
  expect(live()).toBe("Visual mode. You learn this later. Press Esc.");
});

it("says the keys that were asked for", () => {
  showKeys(0);
  expect(document.activeElement).toBe(page.field);
  expect(live()).toBe("The keys: c, i, w, type “blue”, Esc.");
});

describe("a job that was left", () => {
  /** The page is loaded again. */
  const reload = (from?: number) => {
    page.leave();
    page = new TestPage();
    told = [];
    open(from);
  };

  it("has its text, ticks, help and count of keys after a reload", async () => {
    showKeys(1);
    page.type("jdd");
    page.type("0ciwn");
    reload(1);
    // What was half typed is not there. The rest is.
    expect(page.lines).toEqual(["a red car", "old boat"]);
    expect(page.text).toContain("2 of 3 to go");
    page.type("0ciwnew<Esc>ggwciwblue<Esc>");
    expect(told).toEqual([1, 2]);
    // jdd 3, 0 before the page was left 1, 0ciwnew<Esc> 8, ggwciwblue<Esc> 11.
    expect(page.text).toContain("You took 23 keys.");
    expect(page.text).toContain("You looked at the keys of 1 note");
    // It is done, so it begins with the first note next time.
    reload();
    expect(page.lines).toEqual(["a red car", "old", "old boat"]);
  });

  it("is kept when the page is closed at once", () => {
    page.type("ciwblue<Esc>j");
    window.dispatchEvent(new Event("pagehide"));
    const kept = localStorage.getItem("typid-vim-place")!;
    page.leave();
    localStorage.setItem("typid-vim-place", kept);
    page = new TestPage();
    open();
    expect(page.lines[0]).toBe("a blue car");
    // The cursor is on the second line.
    page.type("x");
    expect(page.lines[1]).toBe("ol");
  });

  it("begins with the first note when the learner asked for that, here or for the whole unit", () => {
    page.type("ciwblue<Esc>");
    reload(0);
    expect(page.lines[0]).toBe("a red car");
    page.type("ciwblue<Esc>");
    page.click("Start again");
    page.click("Yes, all notes from the start");
    reload();
    expect(page.lines[0]).toBe("a red car");
    expect(page.text).toContain("3 of 3 to go");
  });
});
