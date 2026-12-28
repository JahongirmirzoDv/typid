// @vitest-environment jsdom
import "fake-indexeddb/auto";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { VimJob } from "@/content/vim/types";
import { JobView } from "../learn/JobView";
import { FreeView } from "./FreeView";
import { HopView } from "./HopView";
import { SayView } from "./SayView";
import { TaskView } from "./TaskView";
import { TestPage } from "./testPage";

const nothing = () => {};
const met = new Set<string>();
const VIEWS: Record<string, ReactNode> = {
  task: <TaskView mode="edit" task={{ say: "Change red to blue.", start: "a re▮d car", goal: "a blue car", best: "ciwblue<Esc>", skills: ["change-word"] }} hint="unaided" met={met} onDone={nothing} onNote={nothing} onNext={nothing} />,
  hop: <HopView round={{ start: "▮red car", targets: [{ line: 0, col: 4 }] }} usable={met} onHop={nothing} onNote={nothing} onEnd={nothing} />,
  "say it": <SayView item={{ say: "Delete the word.", start: "a re▮d car", best: "diw", skills: ["delete-word"] }} onDone={nothing} onNote={nothing} onNext={nothing} />,
  free: <FreeView met={met} />,
};

let page: TestPage;
const scrollBy = vi.fn();
beforeEach(async () => {
  page = await TestPage.fresh();
  scrollBy.mockClear();
  vi.stubGlobal("scrollBy", scrollBy);
  vi.stubGlobal("innerHeight", 360);
  // The task begins 200 px from the top, and its box ends 90 px under the window.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return (this.classList.contains("vb") ? { top: 250, bottom: 450 } : { top: 200, bottom: 220 }) as DOMRect;
  });
});
afterEach(() => {
  page.close();
  vi.unstubAllGlobals();
});

it.each(Object.keys(VIEWS))("moves the page once so that the mode line can be seen: %s", (name) => {
  page.show(VIEWS[name]);
  // 90 px and 16 of room.
  expect(scrollBy.mock.calls).toEqual([[0, 106]]);
});

it("keeps the height of a task when it is done, so that the page is not pulled back", () => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(620);
  page.show(VIEWS.task);
  page.type("ciwblue<Esc>");
  expect(page.text).toContain("Next");
  const area = [...page.host.querySelectorAll<HTMLElement>("*")].find((el) => el.style.minHeight !== "");
  expect(area?.style.minHeight).toBe("620px");
  expect(area?.querySelector(".vb")).not.toBeNull();
});

const JOB: VimJob = {
  id: "one-word",
  title: "One word",
  language: "text",
  start: "a re▮d car",
  notes: [{ say: "Red is blue.", has: ["blue"], gone: ["red"], best: "ciwblue<Esc>", skills: ["change-word"] }],
  goal: "a blue car",
};
/** What is far down in the text, in views that draw it themselves. */
const DEEP: Record<string, [mark: string, view: ReactNode]> = {
  "the ring of a hop": [".vb-ring", VIEWS.hop],
  "the cursor of a sentence": [".vb-block", VIEWS["say it"]],
  "the cursor of a job": [".vb-block", <JobView key="job" job={JOB} nextLabel="Next" met={met} onNote={nothing} onNext={nothing} />],
};
it.each(Object.keys(DEEP))("moves a low window as far as it must at the start for %s", (name) => {
  const [mark, view] = DEEP[name];
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [top, bottom] = this.matches(mark) ? [620, 640] : this.classList.contains("vb") ? [250, 750] : [200, 220];
    return { top, bottom, height: this.classList.contains("vb-status") ? 80 : bottom - top } as DOMRect;
  });
  page.show(view);
  // The task alone would move by 184. The mark ends at 640, and the status line begins at 360 - 80 = 280: 640 + 16 - 280.
  expect(scrollBy.mock.calls[0]).toEqual([0, 376]);
});
