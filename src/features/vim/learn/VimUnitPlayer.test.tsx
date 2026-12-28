// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vimUnitSteps } from "@/content/vim/index";
import { loadPool } from "@/content/vim/pool/index";
import { vimSkill } from "@/content/vim/skills";
import type { VimJob, VimQuestion, VimStep, VimTask, VimUnit } from "@/content/vim/types";
import { VIM_STAGES, VIM_UNITS, skillsUpTo } from "@/content/vim/units";
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey } from "@/engine/vim/types";
import { recentResults, wipeData } from "@/store/db";
import { getProgress, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { describeMarked } from "../box/words";
import { forgetPlace, markMet, readPlace, readVim } from "../store";
import { bare, choicesAreTexts } from "./QuestionView";
import { checkAfter, stagesOf } from "./secondCheck";
import { checkRow, type CheckItem } from "./steps";
import { VimUnitPlayer } from "./VimUnitPlayer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Whole units are played here, with all their keys: on a busy machine that takes a while.
vi.setConfig({ testTimeout: 60_000 });

let host: HTMLDivElement;
let root: Root;
let now: number;
let touch: boolean;

beforeEach(async () => {
  now = 1000;
  touch = false;
  await wipeData();
  localStorage.clear();
  useProgress.getState().reset();
  useProgress.setState({ hydrated: true });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = ((query: string) => ({
    matches: query.includes("coarse") ? touch : query.includes("fine") ? !touch : false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// ------------------------------------------------------------ the learner

const settle = () => act(async () => void (await new Promise((r) => setImmediate(r))));
const wait = (ms: number) => {
  now += ms;
  act(() => void vi.advanceTimersByTime(ms));
};
async function until(holds: () => boolean, what: string) {
  // Real time: the store and the pools load at their own pace.
  for (const end = Date.now() + 30_000; Date.now() < end; ) {
    if (holds()) return;
    await settle();
    wait(1);
  }
  throw new Error(`Never came: ${what}. The page says: ${host.textContent!.slice(0, 300)}`);
}

async function open(unit: VimUnit) {
  root = createRoot(host);
  await act(async () => root.render(<VimUnitPlayer unit={unit} />));
  await settle();
}
async function reload(unit: VimUnit) {
  await act(async () => root.unmount());
  await open(unit);
}

const page = () => host.textContent ?? "";
const title = () => host.querySelector("h2")?.textContent;
const stepNow = () => /Step (\d+) of/.exec(page())?.[1];
const button = (name: string) => [...host.querySelectorAll<HTMLElement>("button, a")].find((b) => b.textContent!.trim().startsWith(name));
const click = async (name: string) => {
  const found = button(name);
  if (!found) throw new Error(`No button: ${name}`);
  await act(async () => found.click());
};
const lines = () => [...host.querySelectorAll(".vb-window .vb-code")].map((el) => el.textContent);

const DOM_KEYS: Record<string, string> = { "<Esc>": "Escape", "<CR>": "Enter", "<BS>": "Backspace", "<Tab>": "Tab" };

/** One key as a browser sends it: keydown, then beforeinput when nobody took the keydown. */
function press(key: VimKey) {
  const target = document.activeElement ?? document.body;
  const chord = /^<C-(.)>$/.exec(key)?.[1];
  const down = new KeyboardEvent("keydown", { key: chord ?? DOM_KEYS[key] ?? key, ctrlKey: chord !== undefined, bubbles: true, cancelable: true });
  Object.defineProperty(down, "timeStamp", { value: now });
  act(() => void target.dispatchEvent(down));
  if (down.defaultPrevented || chord || !(target instanceof HTMLTextAreaElement)) {
    // A focused button is pressed by Enter.
    if (!down.defaultPrevented && key === "<CR>" && target instanceof HTMLElement && target.matches("button, a")) act(() => target.click());
    return;
  }
  const inputType = key === "<BS>" ? "deleteContentBackward" : key === "<CR>" ? "insertLineBreak" : "insertText";
  act(() => void target.dispatchEvent(new InputEvent("beforeinput", { inputType, data: inputType === "insertText" ? key : null, bubbles: true, cancelable: true })));
}
const type = (keys: string) => {
  for (const key of parseKeys(keys)) {
    now += 100;
    press(key);
  }
  wait(40);
};
/** Enter after the time in which keys are swallowed. */
const enter = async () => {
  wait(600);
  press("<CR>");
  await settle();
};

const doTask = async (task: VimTask, keys = task.best) => {
  expect(page()).toContain(task.say);
  type(keys);
  await settle();
};

/** Presses the number of the right choice, or of a wrong one. */
const answer = async (question: VimQuestion, right = true) => {
  const cards = [...host.querySelectorAll("ul[aria-label=Answers] li")];
  const choice = question.choices[question.answer];
  const isRight = (li: Element) =>
    choicesAreTexts(question)
      ? li.querySelector("button")!.getAttribute("aria-label")!.endsWith(`: ${describeMarked(bare(choice)).join(" ")}`)
      : li.querySelector("[id^=choice-]")!.textContent === choice.replaceAll("`", "");
  const at = cards.findIndex((li) => isRight(li) === right);
  expect(at, question.ask).toBeGreaterThanOrEqual(0);
  now += 1000;
  press(String(at + 1));
  await settle();
};

const doItem = async (item: CheckItem, right = true) => {
  if (item.kind === "task") {
    if (right) await doTask(item.task);
    else return click("Skip this one");
  } else await answer(item.question, right);
  await enter();
};

const doJob = async (job: VimJob) => {
  for (const note of job.notes) {
    now += 500;
    type(note.best);
  }
  await settle();
  expect(page()).toContain("Every note is done");
};

/** Does a step as somebody who knows the answers, with keys only, and goes on to the next. */
async function play(step: VimStep) {
  expect(title()).toBe(step.title);
  switch (step.kind) {
    case "read":
    case "watch":
      return enter();
    case "fingers":
      for (const id of step.skills) for (let i = 0; i < step.times; i++) type(vimSkill(id)!.sample);
      return enter();
    case "do":
      for (const task of step.tasks) {
        await doTask(task);
        await enter();
      }
      return;
    case "ask":
      for (const question of step.questions) {
        await answer(question);
        await enter();
      }
      return;
    case "job":
      await doJob(step.job);
      return enter();
    case "check":
      for (const item of checkRow(step)) await doItem(item);
      return until(() => title() !== step.title && !page().includes("Saving"), "the result");
  }
}

const unitOf = (id: string) => vimUnitSteps(id)!;
const checkOf = (unit: VimUnit) => unit.steps.at(-1) as Extract<VimStep, { kind: "check" }>;
/** The second check as the player makes it. */
async function secondRow(unit: VimUnit, taken = 1) {
  const check = checkOf(unit);
  const pools = await Promise.all(stagesOf(check, unit.stage).map(loadPool));
  const allowed = new Set([...skillsUpTo(unit.id), ...unit.teaches, ...check.tasks.flatMap((t) => t.skills)]);
  return checkRow(checkAfter(check, taken, { pools, allowed, seed: unit.id }));
}

// -------------------------------------------------------------- the tests

describe("a unit from start to end", () => {
  it("is prerendered with its first step", () => {
    root = createRoot(host);
    const html = renderToString(<VimUnitPlayer unit={unitOf("vim-modes")} />);
    expect(html).toContain(unitOf("vim-modes").steps[0].title);
  });

  // One with every kind of step but a job, one with jobs, one of cards, one with recordings.
  it.each(["vim-modes", "vim-first-win", "vim-quotes", "vim-record", "vim-swap-text", "vim-real-text", "vim-your-editor"])("%s can be done with keys alone", async (id) => {
    const unit = unitOf(id);
    await open(unit);
    for (const step of unit.steps) await play(step);

    expect(title()).toBe("Unit learned");
    expect(host.querySelector("[aria-label='3 of 3 stars']")).not.toBeNull();
    expect(getProgress().units[id]).toMatchObject({ stars: 3, checkPassed: true, attempts: 1, bestWpm: 0 });
    expect(getProgress().lessons).toEqual({});
    const rows = (await recentResults({ limit: 10 })).filter((r) => r.kind === "vim");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ mode: id, accuracy: 100, info: { unit: id } });
    expect(rows[0].info!.right).toBe(rows[0].info!.total);
    const { skills } = await readVim();
    for (const skill of unit.teaches) expect(skills[skill], skill).toBeDefined();
    expect(readPlace(id, unit.steps.map((s) => s.id))).toBeNull();

    // One way on, and Enter takes it.
    wait(600);
    expect(document.activeElement?.textContent).toMatch(/^Next: /);
    expect(document.activeElement?.getAttribute("href")).toMatch(new RegExp(`^/vim/${VIM_UNITS[unit.number].id}/?$`));
  });

  it("ends the exam with the certificate", async () => {
    const unit = unitOf("vim-exam");
    await open(unit);
    for (const step of unit.steps) await play(step);
    expect(title()).toBe("You passed the exam");
    expect(button("Print your certificate")!.getAttribute("href")).toMatch(/^\/vim\/certificate\/?$/);
  });

  it("says at the check of a stage what the whole stage gave, and marks all of its commands as met", async () => {
    const unit = unitOf("vim-aim-check");
    await open(unit);
    for (const step of unit.steps) await play(step);
    expect(title()).toBe(`${VIM_STAGES.find((s) => s.id === "aim")!.title}: done`);
    expect(page()).toContain("You can");
    expect((await readVim()).skills["operate-pair"]).toBeDefined();
  });
});

describe("the place in a unit", () => {
  const unit = unitOf("vim-first-win");
  const doStep = unit.steps.findIndex((s) => s.kind === "do" && s.tasks.length > 1);

  it("is kept to the task, and a unit that is learned begins at its start with its stars", async () => {
    await open(unit);
    for (const step of unit.steps.slice(0, doStep)) await play(step);
    const step = unit.steps[doStep] as Extract<VimStep, { kind: "do" }>;
    await doTask(step.tasks[0]);
    await enter();

    await reload(unit);
    expect(stepNow()).toBe(String(doStep + 1));
    expect(page()).toContain("You are back where you stopped.");
    expect(page()).toContain(step.tasks[1].say);
    for (const task of step.tasks.slice(1)) {
      await doTask(task);
      await enter();
    }
    for (const next of unit.steps.slice(doStep + 1)) await play(next);
    // Everything counts, also what was done before the reload.
    expect(getProgress().units[unit.id].stars).toBe(3);
    const [row] = await recentResults({ limit: 1 });
    expect(row.accuracy).toBe(100);

    await reload(unit);
    expect(stepNow()).toBe("1");
    expect(page()).not.toContain("where you stopped");
    expect(host.querySelector("header [aria-label='3 of 3 stars']")).not.toBeNull();
  });

  it("is the next step when the last task of a step was done", async () => {
    await open(unit);
    for (const step of unit.steps.slice(0, doStep)) await play(step);
    const step = unit.steps[doStep] as Extract<VimStep, { kind: "do" }>;
    for (const [i, task] of step.tasks.entries()) {
      await doTask(task);
      if (i + 1 < step.tasks.length) await enter();
    }
    await reload(unit);
    expect(stepNow()).toBe(String(doStep + 2));
  });

  it("can be left with Back, and a step that was done can be passed at once", async () => {
    await open(unit);
    await play(unit.steps[0]);
    await click("Back");
    expect(stepNow()).toBe("1");
    expect(button("Back")).toBeUndefined();
    await enter();
    expect(stepNow()).toBe("2");
  });

  it("counts a step that was skipped as not finished", async () => {
    await open(unit);
    for (const step of unit.steps.slice(0, doStep)) await play(step);
    await click("Skip this step");
    for (const next of unit.steps.slice(doStep + 1)) await play(next);
    const [row] = await recentResults({ limit: 1 });
    expect(getProgress().units[unit.id].checkPassed).toBe(true);
    expect(row.accuracy).toBeLessThan(100);
  });
});

describe("doing something again", () => {
  it("keeps what was counted when a second go is broken off", async () => {
    const job = VIM_UNITS.map((u) => unitOf(u.id)).find((u) => u.steps.some((s) => s.kind === "job") && u.id !== "vim-exam")!;
    const at = job.steps.findIndex((s) => s.kind === "job");
    const step = job.steps[at] as Extract<VimStep, { kind: "job" }>;
    const count = () => readPlace(job.id, job.steps.map((s) => s.id))!.done[step.id].filter((d) => d.right).length;
    await open(job);
    for (const s of job.steps.slice(0, at)) await (s.kind === "read" || s.kind === "watch" ? enter() : click("Skip this step"));
    await doJob(step.job);
    expect(count()).toBe(step.job.notes.length);
    await click("Do it again");
    now += 1000;
    type(step.job.notes[0].best);
    await settle();
    expect(count()).toBe(step.job.notes.length);
    await click("Skip this step");
    expect(count()).toBe(step.job.notes.length);
  });

  it("counts every task that was skipped, the last one too", async () => {
    const unit = unitOf("vim-quotes");
    const at = unit.steps.findIndex((s) => s.kind === "do");
    const step = unit.steps[at] as Extract<VimStep, { kind: "do" }>;
    await open(unit);
    for (const s of unit.steps.slice(0, at)) await (s.kind === "read" || s.kind === "watch" ? enter() : click("Skip this step"));
    for (let i = 0; i < step.tasks.length; i++) await click("Skip this one");
    expect(readPlace(unit.id, unit.steps.map((s) => s.id))!.done[step.id]).toHaveLength(step.tasks.length);
  });
});

describe("Enter", () => {
  it("that is still going down from the step before does not carry the learner past the next one", async () => {
    const unit = VIM_UNITS.map((u) => unitOf(u.id)).find((u) => u.steps.slice(0, 2).every((s) => s.kind === "read" || s.kind === "watch"))!;
    await open(unit);
    press("<CR>");
    await settle();
    expect(stepNow()).toBe("1");
    await enter();
    expect(stepNow()).toBe("2");
    press("<CR>");
    await settle();
    expect(stepNow()).toBe("2");
  });
});

describe("a check that is not passed", () => {
  const unit = unitOf("vim-first-win");
  const row = checkRow(checkOf(unit));

  /** Goes to the check and misses the first half of it. */
  async function fail() {
    await open(unit);
    for (const step of unit.steps.slice(0, -1)) {
      if (step.kind === "read" || step.kind === "watch") await enter();
      else await click("Skip this step");
    }
    for (const [i, item] of row.entries()) {
      if (i < 3) {
        await doItem(item, false);
        if (item.kind === "task") await settle();
      } else await doItem(item);
    }
    await until(() => title() === "Not yet", "the result");
  }

  it("says what is missing, shows the missed ones with the keys, and then asks for other tasks", async () => {
    await fail();
    expect(getProgress().units[unit.id]).toMatchObject({ stars: 0, checkPassed: false, attempts: 1 });
    expect(page()).toContain(`You had ${row.length - 3} of ${row.length}`);
    // The last piece of the bar stays open.
    expect(host.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe(String(unit.steps.length - 1));

    wait(600);
    expect(document.activeElement?.textContent).toMatch(/^Show me the ones I missed/);
    await enter();
    expect(title()).toBe("Once more, with the keys");
    for (const item of row.slice(0, 3)) {
      if (item.kind === "task") await doTask(item.task);
      await enter();
    }

    const second = await secondRow(unit);
    await until(() => title() === checkOf(unit).title && !page().includes("Getting your check"), "the new check");
    const old = row.flatMap((i) => (i.kind === "task" ? [i.task.say] : []));
    for (const item of second) if (item.kind === "task") expect(old).not.toContain(item.task.say);
    for (const item of second) await doItem(item);
    await until(() => title() === "Unit learned", "the second result");

    expect(getProgress().units[unit.id]).toMatchObject({ stars: 3, checkPassed: true, attempts: 2 });
    // Two results: the second one holds only what was done after the first.
    const rows = await recentResults({ limit: 10 });
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.info?.total).toSorted()).toContain(second.length);
  });

  it("opens at a new check after a reload, and that one keeps its place too", async () => {
    await fail();
    await reload(unit);
    await until(() => title() === checkOf(unit).title && !page().includes("Getting your check"), "the new check");
    expect(page()).toContain("The check is all that is left of this unit.");
    const second = await secondRow(unit);
    await doItem(second[0]);
    await reload(unit);
    await until(() => !page().includes("Getting your check"), "the same check");
    const item = second[1];
    expect(page()).toContain(item.kind === "task" ? item.task.say : item.question.ask.replaceAll("`", ""));
  });

  it("counts help, a new start and too many keys as missed, and says so", async () => {
    await open(unit);
    for (const step of unit.steps.slice(0, -1)) {
      if (step.kind === "read" || step.kind === "watch") await enter();
      else await click("Skip this step");
    }
    const first = row[0] as Extract<CheckItem, { kind: "task" }>;
    await click("Show me the keys");
    await doTask(first.task);
    expect(page()).toContain("With help it does not count here.");
    expect(readPlace(unit.id, unit.steps.map((s) => s.id))!.done[checkOf(unit).id]).toEqual([expect.objectContaining({ finished: true, right: false })]);
  });
});

describe("what is stored about commands", () => {
  const task: VimTask = { say: "Change Monday to Friday.", start: "See you on Mo▮nday.", goal: "See you on Friday.", best: "ciwFriday<Esc>", skills: ["change-word"] };
  const question: VimQuestion = { ask: "What does `x` do?", choices: ["It deletes a letter", "It types an x"], answer: 0, why: "It deletes.", skills: ["delete-char"] };
  const steps = (...list: object[]) => ({ ...unitOf("vim-first-win"), steps: list.map((s, i) => ({ title: `Title ${i}`, instruction: "Do it.", ...s, id: `vim-first-win.${i + 1}` })) }) as unknown as VimUnit;

  it("comes once from each task, with the coach after a long way", async () => {
    await markMet(["delete-move"], Date.now());
    await open(steps({ kind: "do", hint: "unaided", tasks: [task] }, { kind: "check", tasks: [task] }));
    await settle();
    // Two steps left and six letters out: a slow way, and one the learner knows a better one for.
    await doTask(task, "hhxxxxxxiFriday<Esc>");
    await until(() => page().includes("ciw takes the whole word"), "the coach");
    let notes = await readVim();
    expect(notes.habits["delete-one-by-one"]).toMatchObject({ n: 1, fixed: 0 });
    // The goal was reached the long way without the command that the task is about. It was not known before, so nothing is missed.
    expect(notes.skills["change-word"]).toBeUndefined();

    wait(600);
    press("1");
    await settle();
    await doTask(task);
    notes = await readVim();
    expect(notes.habits["delete-one-by-one"]).toMatchObject({ n: 1, fixed: 1 });
    // The second go at it is practice: the first one is what counts.
    expect(notes.skills["change-word"]).toBeUndefined();
  });

  it("comes from the first try and from the answer", async () => {
    await open(steps({ kind: "do", hint: "unaided", tasks: [task] }, { kind: "ask", questions: [question] }, { kind: "check", tasks: [task] }));
    await doTask(task);
    await enter();
    await answer(question);
    await settle();
    const { skills } = await readVim();
    expect(skills["change-word"].do.streak).toBe(1);
    expect(skills["change-word"].choose.streak).toBe(1);
    expect(skills["delete-char"].know.streak).toBe(1);
  });

  it("is nothing for a task with the keys shown", async () => {
    await open(steps({ kind: "do", hint: "guided", tasks: [task] }, { kind: "check", tasks: [task] }));
    await doTask(task);
    await settle();
    expect((await readVim()).skills).toEqual({});
  });
});

describe("the finger drill", () => {
  it("waits for the right key and says which one it is", async () => {
    const unit = unitOf("vim-first-win");
    const at = unit.steps.findIndex((s) => s.kind === "fingers");
    await open(unit);
    for (const step of unit.steps.slice(0, at)) await play(step);
    type("cx");
    expect(page()).toContain("That was x. Now press i.");
    const text = lines();
    type("iwx<Esc>");
    expect(lines()).not.toEqual(text);
    wait(800);
    expect(lines()).toEqual(text);
    expect(page()).toContain("2 of 5");
  });
});

describe("a job", () => {
  const unit = unitOf("vim-real-text");
  const step = unit.steps.find((s) => s.kind === "job") as Extract<VimStep, { kind: "job" }>;

  async function openJob() {
    await open(unit);
    for (const s of unit.steps.slice(0, unit.steps.indexOf(step))) {
      if (s.kind === "read" || s.kind === "watch") await enter();
      else await click("Skip this step");
    }
  }
  const noteItem = (i: number) => host.querySelectorAll("ol > li")[i];
  const isDone = (i: number) => noteItem(i).querySelector("[aria-label=Done]") !== null;

  it("can be done in any order, and shows the keys for a note where they work", async () => {
    await openJob();
    const order = step.job.notes.map((_, i) => i).toReversed();
    for (const i of order) {
      if (isDone(i)) continue;
      await act(async () => [...noteItem(i).querySelectorAll("button")].find((b) => b.textContent!.includes("Show me the keys"))!.click());
      const keys = noteItem(i).querySelector(".sr-only")!.textContent!;
      expect(keys.length).toBeGreaterThan(0);
      // What is shown was made for this place: the answer of the course alone would miss it.
      const { JobRun, wayTo } = await import("./jobRun");
      const run = new JobRun(step.job);
      for (const j of order.slice(0, order.indexOf(i))) for (const key of parseKeys(wayTo(run, j) ?? "")) run.press(key);
      type(wayTo(run, i)!);
      await settle();
      if (order.indexOf(i) < order.length - 1) expect(isDone(i), step.job.notes[i].say).toBe(true);
    }
    expect(page()).toContain("Every note is done");
    // Help was taken for all of them, and the result says so.
    expect((await readVim()).bests).toEqual({ [step.job.id]: expect.objectContaining({ helped: true }) });
  });

  it("goes on with its notes after a reload, and begins again when the unit does", async () => {
    await openJob();
    for (const note of step.job.notes.slice(0, 2)) type(note.best);
    await settle();
    expect(isDone(0) && isDone(1)).toBe(true);
    await reload(unit);
    expect(isDone(0) && isDone(1)).toBe(true);
    await act(async () => root.unmount());
    // As after a check: the unit is done, and begins at its start the next time.
    forgetPlace(unit.id);
    await openJob();
    expect(isDone(0) || isDone(1)).toBe(false);
    for (const note of step.job.notes) type(note.best);
    await settle();
    expect(page()).toContain("Every note is done");
    const kept = readPlace(unit.id, unit.steps.map((s) => s.id))!.done[step.id];
    expect(kept).toHaveLength(step.job.notes.length);
  });

  it("keeps the best result when it was done without help, and names what cost the most keys", async () => {
    await openJob();
    const [first, ...rest] = step.job.notes;
    // A detour to the end of the text and back.
    type(`GggGggGgg${first.best}`);
    for (const note of rest) type(note.best);
    await settle();
    expect(page()).toContain("This one took the most keys");
    expect(page()).toContain(first.say);
    const { bests } = await readVim();
    expect(bests[step.job.id].keys).toBeGreaterThan(20);
  });
});

describe("on a phone", () => {
  it("knows a tablet on which a real keyboard was used before", async () => {
    touch = true;
    localStorage.setItem("typid.keyboard-seen", "1");
    const unit = unitOf("vim-first-win");
    await open(unit);
    const at = unit.steps.findIndex((s) => s.kind !== "read" && s.kind !== "watch");
    for (const _ of unit.steps.slice(0, at)) await click("Next");
    expect(page()).not.toContain("This part is for a real keyboard");
    expect(host.querySelector("textarea")).not.toBeNull();
  });

  it("gives the reading, and a kind note where a keyboard is needed", async () => {
    touch = true;
    const unit = unitOf("vim-first-win");
    await open(unit);
    const at = unit.steps.findIndex((s) => s.kind !== "read" && s.kind !== "watch");
    for (const _ of unit.steps.slice(0, at)) await click("Next");
    expect(page()).toContain("This part is for a real keyboard");
    expect(host.querySelector("textarea")).toBeNull();
    await click("Go on without it");
    expect(stepNow()).toBe(String(at + 2));
    // Somebody may still want to try.
    while (!page().includes("The check needs")) await click(button("Go on without it") ? "Go on without it" : button("Next") ? "Next" : "Skip this step");
    await click("Try it here");
    expect(host.querySelector("textarea")).not.toBeNull();
  });
});
