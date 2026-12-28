// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { createRng } from "@/engine/rng";
import { makeHop } from "@/engine/vim/generate";
import { createVim, press } from "@/engine/vim/index";
import { shortestMove } from "@/engine/vim/solver";
import { DAY_MS } from "@/engine/review";
import { newVimKnowledge } from "@/engine/vimSkill";
import { localDay, recentResults, setValue } from "@/store/db";
import { readVim } from "../store";
import { HOP_TASKS, type VimModeId } from "./catalog";
import { dailyStage, dailyTask } from "./pick";
import { buildRound, type RoundItem } from "./round";
import { loadPools } from "./session";
import { keysOfPar } from "./summary";
import { TestPage } from "./testPage";
import { VimPracticePlayer } from "./VimPracticePlayer";
import { stagesFor, stagesMet, usableSkills, wantedTasks } from "./wants";

// A test that runs out of time leaves React waiting, and every test after it finds an empty page. A busy machine needs longer.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/** The pool that cannot be loaded, as when the connection breaks. */
const loads = vi.hoisted(() => ({ failing: null as string | null }));
vi.mock("@/content/vim/pool", async (original) => {
  const real = await original<typeof import("@/content/vim/pool")>();
  return { ...real, loadPool: (stage: Parameters<typeof real.loadPool>[0]) => (stage === loads.failing ? Promise.reject(new Error("offline")) : real.loadPool(stage)) };
});

const NOON = new Date(2026, 11, 28, 12).getTime();
const SEED = "test";
let page: TestPage;

beforeEach(async () => {
  page = await TestPage.fresh();
  vi.spyOn(Date, "now").mockReturnValue(NOON);
});
afterEach(() => page.close());

/** Notes for every command of the course, so that nothing is out of reach. */
async function meetAll(due = false) {
  for (const { id } of VIM_SKILLS) {
    const note = newVimKnowledge(id, NOON - 3 * DAY_MS);
    await setValue(`vim.skill.${id}`, due ? note : { ...note, review: { ...note.review, due: NOON + DAY_MS } }, NOON);
  }
}

/** The round the player makes from the same seed. */
async function roundOf(mode: VimModeId, due: readonly string[] = []): Promise<RoundItem[]> {
  const notes = await readVim();
  const met = new Set(Object.keys(notes.skills));
  const pools = await loadPools(mode === "predict" ? stagesMet(met) : stagesFor(mode, met));
  return buildRound(mode, { pools, notes, due, seen: new Set(), now: NOON, rng: createRng(`${SEED} 0`) });
}

const start = async (mode: VimModeId) => {
  page.show(<VimPracticePlayer mode={mode} seed={SEED} />);
  await page.until(() => !page.text.includes("One moment"));
};
const atEnd = () => page.until(() => page.text.includes("Something else"));
const rounds = (mode: VimModeId) => recentResults({ kind: "vim", mode: `vim-practice-${mode}` });

/** Does a task the short way. */
function solve(item: RoundItem) {
  if (item.kind === "task") page.type(item.task.best);
  else if (item.kind === "slow") {
    page.click("My turn");
    page.type(item.item.task.best);
  } else if (item.kind === "say") page.type(item.item.best);
  else if (item.kind === "predict") page.type(`${item.item.answer + 1}`);
  else {
    const order = createRng(item.seed).shuffle(item.question.choices.map((_, i) => i));
    page.type(`${order.indexOf(item.question.answer) + 1}`);
  }
}

describe("a round of tasks", () => {
  it.each(["edit", "dot", "rescue", "macro", "lines", "say", "predict", "slow"] as const)("%s: ten tasks, one result, and what went well", async (mode) => {
    await meetAll();
    const items = await roundOf(mode);
    await start(mode);
    expect(items).toHaveLength(10);
    for (const [i, item] of items.entries()) {
      expect(page.text).toContain(`${i + 1} of 10`);
      solve(item);
      page.goOn();
    }
    await atEnd();
    expect(page.text).toMatch(mode === "say" || mode === "predict" ? /All 10 right\./ : /Every one at the first try/);

    const [row, ...more] = await rounds(mode);
    expect(more).toEqual([]);
    expect(row).toMatchObject({ accuracy: 100, info: { round: mode, right: 10, total: 10 } });
    // Leaving the page after the end saves nothing more.
    page.leave();
    await new Promise((done) => setTimeout(done, 30));
    expect(await rounds(mode)).toHaveLength(1);
  });

  it("begins another round with other tasks", async () => {
    await meetAll();
    const items = await roundOf("dot");
    await start("dot");
    const said = () => page.host.querySelector("section p")?.textContent;
    const first = items.map((i) => (i.kind === "task" ? i.task.say : ""));
    for (const item of items) {
      solve(item);
      page.goOn();
    }
    await atEnd();
    page.goOn();
    await page.until(() => page.text.includes("1 of 10"));
    expect(first).not.toContain(said());
  });

  it("works for somebody who has met nothing", async () => {
    await start("edit");
    expect(page.text).toContain("1 of 10");
    expect(page.text).toContain("It gets easier after the lesson");
    expect(page.button("Show me the keys")?.textContent).not.toContain("counts as help");
  });
});

describe("what is stored about a try", () => {
  it("notes a first try for the commands it used, and nothing for doing it again", async () => {
    await meetAll();
    const [item] = await roundOf("edit");
    if (item.kind !== "task") throw new Error("not a task");
    await start("edit");
    solve(item);
    await page.until(() => true);
    const skill = item.task.skills[0];
    const { skills } = await readVim();
    expect(skills[skill].do.streak).toBe(1);

    page.now += 1000;
    page.press("1");
    solve(item);
    await page.until(() => true);
    expect((await readVim()).skills[skill]).toEqual(skills[skill]);
  });

  it("counts a skipped task as not finished, and names its command at the end", async () => {
    await meetAll();
    const items = await roundOf("rescue");
    await start("rescue");
    page.click("Skip this one");
    for (const item of items.slice(1)) {
      solve(item);
      page.goOn();
    }
    await atEnd();
    expect(page.text).toContain("Train this next");
    expect(page.text).toContain("You skipped it this time");
    expect(await rounds("rescue")).toMatchObject([{ accuracy: 90, info: { right: 9, total: 10 } }]);
  });

  it("saves a round that is left after three tasks, and not one that is left before", async () => {
    await meetAll();
    const items = await roundOf("dot");
    await start("dot");
    for (const item of items.slice(0, 2)) {
      solve(item);
      page.goOn();
    }
    page.leave();
    await new Promise((done) => setTimeout(done, 30));
    expect(await rounds("dot")).toEqual([]);

    page = new TestPage();
    vi.spyOn(Date, "now").mockReturnValue(NOON);
    const again = await roundOf("dot");
    await start("dot");
    for (const item of again.slice(0, 3)) {
      solve(item);
      page.goOn();
    }
    page.leave();
    await vi.waitFor(async () => expect(await rounds("dot")).toMatchObject([{ info: { right: 3, total: 3 } }]));
  });

  it("notes a slow habit as dropped when the short way was taken", async () => {
    await meetAll();
    const [item] = await roundOf("slow");
    if (item.kind !== "slow") throw new Error("not a slow one");
    await start("slow");
    expect(page.text).toContain("Watch the slow way");
    solve(item);
    await page.until(() => true);
    expect((await readVim()).habits[item.item.habit]).toMatchObject({ n: 0, fixed: 1 });
  });
});

describe("Say it", () => {
  it("shows the keys and leaves the text alone until the command is complete; a wrong one shows both", async () => {
    await meetAll();
    const items = await roundOf("say");
    const item = items.find((i) => i.kind === "say" && i.item.best.length > 1)!;
    if (item.kind !== "say") throw new Error("nothing to say");
    await start("say");
    for (const before of items.slice(0, items.indexOf(item))) {
      solve(before);
      page.goOn();
    }
    const still = page.lines;
    page.type(item.item.best[0]);
    expect(page.lines).toEqual(still);
    page.type("<Esc>");
    // Undo does nothing on a new text, and is a whole command.
    page.type("u");
    expect(page.text).toContain("Your keys change nothing here");
    expect(page.text).toContain("The right keys");

    page.now += 1000;
    page.press("1");
    solve(item);
    expect(page.text).toContain("Yes. This is what it does.");
    await page.until(() => true);
    // The first answer is the one that is noted.
    expect((await readVim()).skills[item.item.skills[0]].know.streak).toBe(0);
  });
});

describe("Target hop", () => {
  it("goes from letter to letter, sets the short way beside the learner's own, and keeps the text", async () => {
    await meetAll();
    const met = new Set(VIM_SKILLS.map((s) => s.id));
    const round = makeHop(createRng(`${SEED} 0`), usableSkills(met), HOP_TASKS)!;
    await start("hop");
    let state = createVim(round.start);
    const text = page.lines;
    page.type("x");
    expect(page.lines).toEqual(text);
    expect(page.text).toContain("only about moving");

    for (const [i, target] of round.targets.entries()) {
      expect(page.text).toContain(`${i + 1} of 12`);
      const keys = shortestMove(state.lines, state.cursor, target, met)!;
      page.type(keys.join(""));
      for (const key of keys) state = press(state, key).state;
      expect(state.cursor).toEqual(target);
      expect(page.text).toContain("You");
      // The keys rest for a moment before the next letter counts.
      await act(async () => new Promise((done) => setTimeout(done, 250)));
    }
    await atEnd();
    expect(await rounds("hop")).toMatchObject([{ info: { total: 12 } }]);
    expect(page.text).toContain("first time to beat");
  }, 15_000);
});

describe("Today's reviews", () => {
  it("says so when nothing is due", async () => {
    await meetAll();
    await start("review");
    expect(page.text).toContain("Nothing is due. Come back tomorrow");
    expect(await rounds("review")).toEqual([]);
  });

  it("asks in the morning for what was met the evening before, and a right answer is its review", async () => {
    const met = NOON - 16 * 3_600_000; // 20:00 yesterday
    await setValue("vim.skill.delete-line", newVimKnowledge("delete-line", met), met);
    await start("review");
    expect(page.text).not.toContain("Nothing is due");
    const [item] = (await roundOf("review", ["delete-line"])).filter((i) => i.kind === "task");
    while (!page.field) {
      page.type("1");
      page.goOn();
    }
    solve(item);
    await vi.waitFor(async () => expect((await readVim()).skills["delete-line"].review.last).toBe(NOON));
  });

  it("fills up when the page was left open overnight", async () => {
    await meetAll();
    await start("review");
    expect(page.text).toContain("Nothing is due");
    vi.mocked(Date.now).mockReturnValue(NOON + DAY_MS);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await page.until(() => page.text.includes("1 of"));
  });

  it("offers to try again when the tasks of what is due cannot be loaded, and does not say that nothing is", async () => {
    await setValue("vim.skill.find", newVimKnowledge("find", NOON - 2 * DAY_MS), NOON);
    await setValue("vim.skill.dot", newVimKnowledge("dot", NOON), NOON);
    loads.failing = "aim";
    await start("review");
    expect(page.text).toContain("could not be loaded");
    loads.failing = null;
    page.click("Try again");
    await page.until(() => page.text.includes("1 of"));
  });

  it("asks for the commands that are due, and puts their review off", async () => {
    for (const id of ["word-forward", "delete-line"]) await setValue(`vim.skill.${id}`, newVimKnowledge(id, NOON - 2 * DAY_MS), NOON);
    const { skills: before } = await readVim();
    page.show(<VimPracticePlayer mode="review" seed={SEED} />);
    await page.until(() => !page.text.includes("One moment"));
    const items = await roundOf("review", ["word-forward", "delete-line"].sort((a, b) => before[a].review.due - before[b].review.due || (a < b ? -1 : 1)));
    for (const item of items) {
      solve(item);
      page.goOn();
    }
    await atEnd();
    const { skills } = await readVim();
    for (const id of ["word-forward", "delete-line"]) expect(skills[id].review.due, id).toBeGreaterThan(NOON);
    expect(page.text).toContain("What moved on");
  });
});

describe("Fewest keys", () => {
  it("keeps the best count, and shows our answer only after the first finish", async () => {
    await meetAll();
    const [hole] = wantedTasks("golf", (await loadPools(["master"])).tasks);
    await start("golf");
    expect(page.host.querySelectorAll("li button")).toHaveLength(12);
    act(() => page.host.querySelector<HTMLButtonElement>("li button")!.click());
    expect(page.text).not.toContain("Our answer");
    expect(page.text).not.toContain("Our way");

    page.type(`ll${hole.best}`.replace("ll", "lh"));
    await page.until(() => page.text.includes("first count here"));
    const par = keysOfPar(hole);
    expect((await readVim()).bests[hole.id!].keys).toBe(par + 2);

    page.now += 1000;
    page.press("1");
    page.type(hole.best);
    await page.until(() => page.text.includes("your new best"));
    expect((await readVim()).bests[hole.id!].keys).toBe(par);

    page.goOn();
    page.leave();
    await vi.waitFor(async () => expect(await rounds("golf")).toHaveLength(1));
  });

  it("does not count a try with our keys on the screen", async () => {
    await meetAll();
    const [hole] = wantedTasks("golf", (await loadPools(["master"])).tasks);
    await start("golf");
    act(() => page.host.querySelector<HTMLButtonElement>("li button")!.click());
    page.click("Show me the keys");
    page.type(hole.best);
    expect(page.text).toContain("does not count");
    await page.until(() => true);
    expect((await readVim()).bests).toEqual({});
  });
});

describe("Edit of the day", () => {
  it("keeps the first try, and shows it in the calendar", async () => {
    await meetAll();
    const day = localDay(NOON);
    const { tasks } = await loadPools([dailyStage(day)]);
    const task = dailyTask(day, () => tasks);
    await start("daily");
    page.type(task.best);
    const keys = keysOfPar(task);
    await page.until(() => page.text.includes(`done in ${keys} keys`));
    page.goOn();
    expect(page.text).toContain("The next edit comes tomorrow");
    // The button is gone. The focus is on what is new, so that a screen reader reads it.
    expect(document.activeElement?.textContent).toBe(`Done in ${keys} keys.`);
    expect((await readVim()).daily).toEqual({ [day]: { at: NOON, keys, reached: true } });

    page.click("Do it again");
    page.click("Skip this one");
    await page.until(() => true);
    expect((await readVim()).daily[day].keys).toBe(keys);
    await vi.waitFor(async () => expect(await rounds("daily")).toHaveLength(1));
    page.leave();
    await new Promise((done) => setTimeout(done, 30));
    expect(await rounds("daily")).toHaveLength(1);
  });
});

describe("Edit of the day, over midnight", () => {
  it("is the one of the new day once the page is looked at again", async () => {
    await meetAll();
    await start("daily");
    const next = localDay(NOON + DAY_MS);
    const { tasks } = await loadPools([dailyStage(next)]);
    vi.mocked(Date.now).mockReturnValue(NOON + DAY_MS);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    const task = dailyTask(next, () => tasks);
    await page.until(() => page.text.includes(task.say.replaceAll("`", "")));
    page.type(task.best);
    await page.until(() => page.text.includes("done in"));
    expect(Object.keys((await readVim()).daily)).toEqual([next]);
  });
});

describe("Real jobs", () => {
  it("lists the jobs, and saves one result for all notes of one", async () => {
    await meetAll();
    const { jobs } = await import("@/content/vim/jobs");
    await start("job");
    page.click(jobs[0].title);
    for (const note of jobs[0].notes) page.type(note.best);
    await page.until(() => page.text.includes("Every note is done"));
    await vi.waitFor(async () => expect(await rounds("job")).toMatchObject([{ info: { total: jobs[0].notes.length } }]));
    expect((await readVim()).bests[jobs[0].id].keys).toBeGreaterThan(0);
    page.goOn();
    await page.until(() => page.text.includes("Your best"));
    expect(document.activeElement?.tagName).toBe("LI");
    expect(document.activeElement?.textContent).toContain(jobs[0].title);
  });
});

describe("Free box", () => {
  it("lets the coach speak after a pause, and saves no round", async () => {
    await meetAll();
    await start("free");
    page.type("llllllll");
    expect(page.text).not.toContain("Many small steps along the line");
    await page.until(() => page.text.includes("Many small steps along the line"));
    await vi.waitFor(async () => expect((await readVim()).habits["steps-sideways"]).toMatchObject({ n: 1 }));
    page.leave();
    expect(await rounds("free")).toEqual([]);
  });

  it("takes a text of the learner's own", async () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    await start("free");
    page.click("My own text");
    const area = page.host.querySelector<HTMLTextAreaElement>("dialog textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, "my own\nwords\n");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    page.click("Use this text");
    expect(page.lines).toEqual(["my own", "words"]);
  });
});
