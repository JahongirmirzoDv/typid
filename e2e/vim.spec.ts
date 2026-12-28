import { readFile } from "node:fs/promises";
import { test, type Locator, type Page } from "@playwright/test";
import { EXIT_TASKS } from "../src/content/vim/exit";
import { lessons as searchLessons } from "../src/content/vim/lessons/search";
import { lessons } from "../src/content/vim/lessons/start";
import { pool } from "../src/content/vim/pool/start";
import { PLACEMENT } from "../src/features/vim/hub/placementTasks";
import { VIM_SKILLS } from "../src/content/vim/skills";
import type { VimQuestion, VimTask } from "../src/content/vim/types";
import { VIM_UNITS } from "../src/content/vim/units";
import { expect, typeChar } from "./helpers";

/**
 * The Vim course, with the keyboard alone. The tasks say what to do in words and
 * not which keys to press, so the answers come from the lessons themselves.
 */
const LESSON = lessons["vim-first-win"]!;
const TASKS: readonly VimTask[] = [...LESSON.flatMap((s) => (s.kind === "do" || s.kind === "check" ? s.tasks : [])), ...pool.tasks, ...EXIT_TASKS];
const QUESTIONS: readonly VimQuestion[] = [...LESSON.flatMap((s) => (s.kind === "ask" ? s.questions : s.kind === "check" ? (s.questions ?? []) : [])), ...pool.questions];

/** The box and the answers take no key for half a second after a task, so that one key too many does no harm. */
const GUARD = 600;

const NAMED: Record<string, string> = { "<Esc>": "Escape", "<CR>": "Enter", "<BS>": "Backspace", "<Tab>": "Tab" };

/** Presses keys written as the course writes them: `ciwblue<Esc>`, `<C-r>`. */
async function press(page: Page, keys: string): Promise<void> {
  for (const key of keys.match(/<(?:C-.|Esc|CR|BS|Tab|lt)>|[^]/g) ?? []) {
    if (NAMED[key]) await page.keyboard.press(NAMED[key]);
    else if (key.startsWith("<C-")) await page.keyboard.press(`Control+${key[3]}`);
    else await typeChar(page, key === "<lt>" ? "<" : key);
  }
}

const box = (page: Page) => page.getByRole("region", { name: "Practice box" });
const question = (page: Page) => page.getByRole("region", { name: "Question" });
const drill = (page: Page) => page.getByRole("region", { name: "Finger drill" });
const letters = (text: string) => text.replace(/[`\s▮▯]/g, "");

/** Enter, once the page listens to it again. `shown` is there when something is done, and leaves the screen with it. */
async function goOn(page: Page, shown: Locator): Promise<void> {
  await expect(shown).toBeVisible();
  await page.waitForTimeout(GUARD);
  await page.keyboard.press("Enter");
  await expect(shown).toBeHidden();
}

/** Does the task in the box as its author would, and goes on. */
async function solve(page: Page): Promise<void> {
  const say = (await box(page).locator("p").first().innerText()).trim();
  const task = TASKS.find((t) => t.say === say);
  if (!task) throw new Error(`No task says "${say}"`);
  await expect(box(page).getByRole("textbox")).toBeFocused();
  await press(page, task.best);
  await goOn(page, box(page).getByRole("button", { name: "Do it again" }));
}

/** Gives the right answer by its number, and goes on. */
async function answer(page: Page): Promise<void> {
  const ask = letters(await question(page).getByRole("heading").innerText());
  const asked = QUESTIONS.filter((q) => letters(q.ask) === ask);
  const cards = await question(page).getByRole("list", { name: "Answers" }).getByRole("listitem").allInnerTexts();
  // A card begins with its number. A picture of a text is there twice: drawn, and in words for a screen reader.
  const says = (card: string, choice: string) => [choice, choice + choice].includes(letters(card).slice(1));
  const right = cards.findIndex((card) => asked.some((q) => says(card, letters(q.choices[q.answer]))));
  if (right < 0) throw new Error(`No answer known for "${ask}" among ${cards.join(" | ")}`);
  await page.keyboard.press(String(right + 1));
  await goOn(page, question(page).getByText("Right.", { exact: true }));
}

/** Does whatever the page asks for, one thing after another, until `done` is on the screen. */
async function play(page: Page, done: Locator): Promise<void> {
  const readOn = page.getByText("Press Enter to go on");
  const step = page.locator("main h2").first();
  for (;;) {
    await expect(box(page).or(question(page)).or(drill(page)).or(readOn).or(done).first()).toBeVisible();
    if (await done.isVisible()) return;
    if (await box(page).isVisible()) await solve(page);
    else if (await question(page).isVisible()) await answer(page);
    else if (await drill(page).isVisible()) {
      await expect(drill(page).getByRole("textbox")).toBeFocused();
      for (let n = 0; n < 5; n++) await press(page, "ciwx<Esc>");
      await goOn(page, drill(page));
    } else {
      const title = await step.innerText();
      await page.waitForTimeout(GUARD);
      await page.keyboard.press("Enter");
      await expect(step).not.toHaveText(title);
    }
  }
}

const unitEnd = (page: Page) => page.getByRole("heading", { name: "Unit learned" });

/** Goes through the unit with the first real win: a word changed, and the change repeated. */
async function learnFirstWin(page: Page): Promise<void> {
  await page.goto("/vim/vim-first-win/");
  await play(page, unitEnd(page));
}

test.describe("The Vim course", () => {
  // Most tests first go through a whole unit.
  test.describe.configure({ timeout: 180_000 });

  test("a newcomer changes a word on the front page, and starts from zero", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Vim" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Learn Vim from zero" })).toBeVisible();
    const field = page.getByRole("textbox", { name: /Practice box/ });
    await expect(field).toBeFocused();
    await press(page, "ciwblue<Esc>j.j.");
    await expect(page.locator(".vb-code")).toHaveText(["Paint the door blue.", "Paint the gate blue.", "Paint the wall blue."]);
    await page.getByRole("link", { name: "Start from zero" }).first().click();
    await expect(page).toHaveURL(/\/vim\/vim-modes\/$/);
  });

  test("somebody who knows some Vim is placed further on, and the front page goes on from there", async ({ page }) => {
    await page.goto("/vim/");
    await page.getByRole("link", { name: "I know some Vim" }).first().click();
    await page.getByRole("button", { name: "Begin" }).click();
    for (const { task } of PLACEMENT.slice(0, 2)) {
      await expect(box(page).getByText(task.say)).toBeVisible();
      await expect(box(page).getByRole("textbox")).toBeFocused();
      await press(page, task.best);
      await goOn(page, box(page).getByRole("button", { name: "Do it again" }));
    }
    await page.getByRole("button", { name: "Stop here" }).click();
    await expect(page.getByText("Your place")).toBeVisible();
    const unit = page.getByRole("link", { name: /^Open unit \d+$/ });
    const [name, href] = [await unit.innerText(), await unit.getAttribute("href")];
    expect(name).not.toBe("Open unit 1");
    // The front page shows it once it is stored. A page that is left before that can lose it.
    await page.getByRole("link", { name: "See the whole course" }).click();
    await expect(page.getByRole("link", { name })).toHaveAttribute("href", href!);
    await page.reload();
    await expect(page.getByRole("link", { name })).toHaveAttribute("href", href!);
  });

  test("a unit is finished with the keyboard alone: three stars, and Enter opens the next one", async ({ page }) => {
    await learnFirstWin(page);
    await expect(page.getByRole("img", { name: "3 of 3 stars" }).first()).toBeVisible();
    const next = page.getByRole("link", { name: "Next: Never stuck" });
    await expect(next).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/vim\/vim-rescue\/$/);

    // The front page knows it, and the typing course does not count it.
    await page.goto("/vim/");
    await expect(page.getByText(new RegExp(`^1 of ${VIM_UNITS.length}\\s+units learned$`))).toBeVisible();
    await page.goto("/learn/");
    await expect(page.getByText(/^0 of 81\s+units learned$/)).toBeVisible();
  });

  test("a unit left in the middle goes on where it was after a reload", async ({ page }) => {
    await page.goto("/vim/vim-first-win/");
    const second = LESSON.findIndex((s) => s.kind === "do" && s.hint === "prompted");
    await play(page, page.getByRole("heading", { name: LESSON[second].title }));
    await solve(page);
    const before = await box(page).locator("p").first().innerText();
    await page.reload();
    await expect(page.getByText("You are back where you stopped.")).toBeVisible();
    await expect(page.getByText(`Step ${second + 1} of ${LESSON.length}`)).toBeVisible();
    await expect(box(page).locator("p").first()).toHaveText(before);
  });

  for (const [width, height] of [[1366, 650], [375, 667]])
    test(`somebody stuck in Vim sees the way out without scrolling, at ${width} by ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/vim/");
      await page.getByRole("link", { name: "Get out in one minute." }).click();
      await expect(page.getByRole("heading", { level: 1, name: "How to get out of Vim" })).toBeVisible();
      for (const text of ["1. Press Esc twice.", "Save and leave", "Leave without saving"]) await expect(page.getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

  test("the ways out can be tried with the keyboard, and nothing is written down", async ({ page }) => {
    await page.goto("/vim/exit/");
    await box(page).getByRole("textbox").focus();
    for (const task of EXIT_TASKS) {
      await expect(box(page).getByText(task.say)).toBeVisible();
      await solve(page);
    }
    await expect(page.getByText("You can get out of Vim now.")).toBeFocused();
    await page.goto("/vim/");
    await expect(page.getByRole("heading", { level: 1, name: "Learn Vim from zero" })).toBeVisible();
  });

  test("the three lines for Vim are copied as they are, with nothing else", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const steps = searchLessons["vim-your-editor"]!;
    const at = steps.findIndex((s) => s.kind === "read" && s.blocks.some((b) => b.type === "copy"));
    await page.goto("/vim/vim-your-editor/");
    const copy = page.getByRole("button", { name: "Copy Three lines for Vim" });
    await play(page, copy);
    await expect(page.getByText(`Step ${at + 1} of ${steps.length}`)).toBeVisible();
    await copy.click();
    await expect(page.getByText("Copied.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "unlet! skip_defaults_vim\nsource $VIMRUNTIME/defaults.vim\nset autoindent expandtab shiftwidth=2 softtabstop=2 nojoinspaces hlsearch number\n",
    );
  });

  test("a practice round goes from the first task to its result", async ({ page }) => {
    await learnFirstWin(page);
    await page.goto("/vim/practice/dot/");
    const result = page.getByRole("region", { name: "Your round" });
    await play(page, result);
    // No look at the points: they go by the time spent, and a round played by a machine may last no time at all.
    await expect(result.getByRole("button", { name: "Again" })).toBeVisible();
  });

  test("the commands of a unit are due the next day, an hour earlier too, and not again the same day", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-03-02T09:00:00Z") });
    await learnFirstWin(page);
    await page.goto("/vim/");
    await expect(page.getByText("Nothing to come back to today. It is all still fresh.")).toBeVisible();

    await page.clock.fastForward("23:00:00");
    await page.goto("/vim/");
    await page.getByRole("link", { name: "Start the reviews" }).click();
    await expect(page).toHaveURL(/\/vim\/practice\/review\/$/);
    await play(page, page.getByRole("region", { name: "Your round" }));

    await page.goto("/vim/");
    await expect(page.getByText("Nothing to come back to today. It is all still fresh.")).toBeVisible();
  });

  test("what is known about Vim is in the backup, and comes back with it", async ({ page }, testInfo) => {
    await learnFirstWin(page);
    const known = page.getByText(new RegExp(`\\d+ of ${VIM_SKILLS.length} learned, \\d+ met`));
    await page.goto("/vim/");
    const before = await known.innerText();

    await page.goto("/settings/");
    const data = page.locator("#settings-data");
    const downloading = page.waitForEvent("download");
    await data.getByRole("button", { name: "Download a backup" }).click();
    const file = testInfo.outputPath("vim-backup.json");
    await (await downloading).saveAs(file);
    expect(await readFile(file, "utf8")).toContain("vim.skill.change-word");

    await data.getByRole("button", { name: "Erase everything" }).click();
    const erase = page.getByRole("dialog", { name: "Erase everything?" });
    await erase.getByRole("textbox").fill("erase");
    await erase.getByRole("button", { name: "Erase everything" }).click();
    await expect(page.getByText("Everything was erased.")).toBeVisible();
    await page.goto("/vim/");
    await expect(page.getByRole("heading", { level: 1, name: "Learn Vim from zero" })).toBeVisible();

    await page.goto("/settings/");
    const choosing = page.waitForEvent("filechooser");
    await data.getByRole("button", { name: "Choose a backup file" }).click();
    await (await choosing).setFiles(file);
    await page.getByRole("dialog", { name: "Restore this backup?" }).getByRole("button", { name: "Replace my data" }).click();
    await expect(page.getByText("Backup restored.")).toBeVisible();
    await page.goto("/vim/");
    await expect(known).toHaveText(before);
    await expect(page.getByText(new RegExp(`^1 of ${VIM_UNITS.length}\\s+units learned$`))).toBeVisible();
  });
});
