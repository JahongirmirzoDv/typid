// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";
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
beforeEach(async () => {
  page = await TestPage.fresh();
  page.show(<JobView job={job} met={new Set()} nextLabel="Next" onNote={() => {}} onNext={() => {}} />);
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
