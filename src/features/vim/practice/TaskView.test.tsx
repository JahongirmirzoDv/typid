// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { DAY_MS } from "@/engine/review";
import { newVimKnowledge } from "@/engine/vimSkill";
import { setValue } from "@/store/db";
import { CoachedBox } from "../learn/CoachedBox";
import { readVim } from "../store";
import type { VimModeId } from "./catalog";
import type { Outcome } from "./summary";
import { TaskView } from "./TaskView";
import { TestPage } from "./testPage";

const NOON = new Date(2026, 11, 28, 12).getTime();
const task: VimTask = { say: "Somebody came late.", start: "Here: Ana, ▮Ben", goal: "Here: Ana, Ben, Li", best: "A, Li<Esc>", skills: ["append-line"] };
const met = new Set(["append-line", "append", "line-end"]);
/** As short as it gets without A, and no habit that the coach would speak about. */
const OTHER = "ea, Li<Esc>";
/** The coach knows this one, and shows the keys. */
const HABIT = "$a, Li<Esc>";
let page: TestPage;

beforeEach(async () => {
  page = await TestPage.fresh();
  vi.spyOn(Date, "now").mockReturnValue(NOON);
  // Met two days ago, so its first review is due.
  await setValue("vim.skill.append-line", newVimKnowledge("append-line", NOON - 2 * DAY_MS), NOON);
});
afterEach(() => page.close());

const known = async () => (await readVim()).skills["append-line"];
const outcomes: Outcome[] = [];
const notes: Promise<unknown>[] = [];
const written = () => Promise.all(notes);

function practise(mode: VimModeId) {
  outcomes.length = notes.length = 0;
  const onNext = vi.fn();
  page.show(<TaskView mode={mode} task={task} hint="unaided" met={met} onDone={(o) => outcomes.push(o)} onNote={(n) => notes.push(n)} onNext={onNext} />);
  return onNext;
}

describe("a review that was solved without the command that is due", () => {
  it("asks for the command once, and that is what completes the review", async () => {
    const onNext = practise("review");
    page.type(OTHER);
    await written();
    expect(outcomes).toHaveLength(1);
    expect(outcomes[0]).toMatchObject({ finished: true, right: true });
    // Another way is no mistake, but it says nothing about A.
    expect((await known()).do.streak).toBe(0);
    expect((await known()).review.due).toBeLessThanOrEqual(NOON);
    expect(page.text).toContain("Do it once more, now that way.");

    page.goOn();
    expect(onNext).not.toHaveBeenCalled();
    page.type(task.best);
    await written();
    expect((await known()).do.streak).toBe(1);
    expect((await known()).review.due).toBeGreaterThan(NOON);
    // The round counts the first try only.
    expect(outcomes).toHaveLength(1);
    page.goOn();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("stays due when the coach had to show the keys first", async () => {
    practise("review");
    page.type(HABIT);
    expect(page.text).toContain("Do it once more, now that way.");
    page.goOn();
    page.type(task.best);
    await written();
    expect((await known()).review.due).toBeLessThanOrEqual(NOON);
  });

  it("is left alone when the command was used", () => {
    const onNext = practise("review");
    page.type(task.best);
    expect(page.text).not.toContain("Do it once more");
    page.goOn();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("does not ask in the other rounds, where the learner chooses", () => {
    const onNext = practise("edit");
    page.type(OTHER);
    expect(page.text).not.toContain("Do it once more");
    page.goOn();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});

describe("a task of a lesson that was solved without its command", () => {
  const lesson = (practise: boolean) => {
    const onFirst = vi.fn();
    const onNext = vi.fn();
    page.show(<CoachedBox task={task} hint="prompted" met={met} nextLabel="Next" practise={practise} onFirst={onFirst} onNext={onNext} />);
    return { onFirst, onNext };
  };

  it("asks for it once more in a step for practice", async () => {
    const { onFirst, onNext } = lesson(true);
    page.type(OTHER);
    page.goOn();
    expect(onNext).not.toHaveBeenCalled();
    page.type(task.best);
    await page.until(async () => (await known()).do.streak === 1);
    expect(onFirst).toHaveBeenCalledTimes(1);
    page.goOn();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("goes on at once in a check", () => {
    const { onNext } = lesson(false);
    page.type(OTHER);
    page.goOn();
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
