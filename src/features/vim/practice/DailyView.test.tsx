// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { recentResults } from "@/store/db";
import { NO_NOTES } from "../store";
import { DailyView } from "./DailyView";
import { TestPage } from "./testPage";

const DAY = "2026-12-28";
// ciw, 4 letters and Esc are 8 keys. dw, i, 5 characters and Esc are 9.
const TASK: VimTask = { id: "daily-one", say: "The car is blue.", start: "a ▮red car", goal: "a blue car", best: "ciwblue<Esc>", also: ["dwiblue <Esc>"], skills: ["change-word"] };

let page: TestPage;
beforeEach(async () => {
  page = await TestPage.fresh();
});
afterEach(() => page.close());

const show = (on: TestPage) => on.show(<DailyView day={DAY} late={false} task={TASK} notes={NO_NOTES} met={new Set()} onLeave={() => {}} />);
const rows = () => recentResults({ kind: "vim", mode: "vim-practice-daily" });

it("does not call a way as short as it gets when ours is shorter", () => {
  show(page);
  page.type("dwiblue <Esc>");
  page.goOn();
  expect(page.text).toContain("Done in 9 keys.");
  expect(page.text).toContain("Our way takes 8 keys.");
  expect(page.text).not.toContain("as short as it gets");
});

it("is one result for one day, also when it was open in two tabs", async () => {
  const other = new TestPage();
  show(page);
  show(other);
  for (const tab of [page, other]) {
    act(() => tab.field!.focus());
    tab.type(TASK.best);
    tab.goOn();
    await vi.waitFor(async () => expect(await rows()).toHaveLength(1));
  }
  await act(() => new Promise((done) => setTimeout(done, 60)));
  expect(await rows()).toMatchObject([{ info: { round: "daily", right: 1, total: 1 } }]);
  other.close();
});
