import { readFile } from "node:fs/promises";
import { test, type Browser, type Page } from "@playwright/test";
import { completeUnit, expect, unitResult } from "./helpers";

/** Two of the shortest lessons of the course, with nothing to type out: they take a test a few seconds. */
const TITLE = "Week 1: get ready";
const FIRST = { slug: "keyboard-home-position", title: "Home position and bumps" };
const SECOND = { slug: "keyboard-space-enter-backspace", title: "Space, Enter and Backspace" };

/** Makes an assignment from the lessons of one stage on the teacher's page and returns its link. */
async function makeLink(page: Page, title: string, lessons: readonly string[], stage = "Know your keyboard"): Promise<string> {
  await page.goto("/teacher/");
  const form = page.locator("#make");
  // Typing before the page is running would be lost.
  await expect(async () => {
    await form.getByRole("button", { name: `Lessons in ${stage}` }).click();
    await expect(form.getByRole("checkbox", { name: lessons[0] })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await form.getByLabel("Title").fill(title);
  for (const lesson of lessons) await form.getByRole("checkbox", { name: lesson }).check();
  await form.getByRole("button", { name: "Make the link" }).click();
  await expect(page.getByRole("heading", { name: "Your link is ready" })).toBeVisible();
  return form.getByLabel("Link to the assignment").inputValue();
}

/** Someone else's browser: nothing is shared with the teacher's. */
async function pupilPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  // Chromium on a desktop may have a share sheet of its own, which a test cannot press.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: undefined });
  });
  return page;
}

test.describe("Teacher mode", () => {
  test("an assignment goes to a pupil by link, and the results come back as a file", async ({ page, browser, baseURL }, testInfo) => {
    test.setTimeout(150_000);
    const requests: string[] = [];
    const listen = (p: Page) => p.on("request", (request) => requests.push(request.url()));
    listen(page);

    // The teacher picks two lessons.
    const link = await makeLink(page, TITLE, [FIRST.title, SECOND.title]);
    expect(link).toContain("/assignment/#1.");
    await expect(page.getByText("2 lessons, about 7 minutes")).toBeVisible();

    // The pupil opens the link in another browser and sees both.
    const pupil = await pupilPage(browser, baseURL);
    listen(pupil);
    await pupil.goto(link);
    await expect(pupil.getByRole("heading", { name: TITLE })).toBeVisible();
    const lessons = pupil.getByRole("list", { name: "Lessons" }).getByRole("listitem");
    await expect(lessons).toHaveCount(2);
    await expect(lessons.nth(0)).toContainText(FIRST.title);
    await expect(lessons.nth(0)).toContainText("Not started");
    await expect(lessons.nth(1)).toContainText(SECOND.title);
    await expect(pupil.getByText("0 of 2 lessons done")).toBeVisible();

    // One lesson, and back by the button on its result.
    await pupil.getByRole("link", { name: `Start with ${FIRST.title}` }).click();
    await expect(pupil).toHaveURL(new RegExp(`/learn/${FIRST.slug}/\\?from=assignment$`));
    await completeUnit(pupil);
    await unitResult(pupil).getByRole("link", { name: "Back to your assignment" }).click();
    await expect(pupil).toHaveURL(/\/assignment\/$/);
    await expect(pupil.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(pupil.getByText("1 of 2 lessons done")).toBeVisible();
    await expect(lessons.nth(0)).toContainText("Learned");
    await expect(pupil.getByRole("link", { name: `Go on with ${SECOND.title}` })).toBeVisible();

    // Handing in: a name, and a file with the two lessons and nothing else.
    await pupil.getByLabel("Your name").fill("Ada");
    const downloading = pupil.waitForEvent("download");
    await pupil.getByRole("button", { name: "Save my results" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe("typid-ada-week-1-get-ready.json");
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    await expect(pupil.getByText("Your results are saved as")).toBeVisible();
    const results = JSON.parse(await readFile(file, "utf8"));
    expect(Object.keys(results).sort()).toEqual(["assignment", "lessons", "madeAt", "name", "version", "what"]);
    expect(results.lessons.map((l: { id: string; learned: boolean }) => [l.id, l.learned])).toEqual([
      [FIRST.slug, true],
      [SECOND.slug, false],
    ]);

    // The teacher opens it.
    const choosing = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose files" }).click();
    await (await choosing).setFiles(file);
    const table = page.getByRole("region", { name: `Results of ${TITLE}` });
    const row = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Ada" }) });
    await expect(row).toBeVisible();
    await expect(row.getByRole("cell").nth(0)).toHaveText("1 of 2");
    await expect(row.getByRole("cell").nth(1)).toContainText("3 stars");
    await expect(row.getByRole("cell").nth(2)).toContainText("Not done");
    await expect(page.getByText("Finished: 0 of 1 pupil.")).toBeVisible();
    await expect(page.getByText("These files are not proof")).toBeVisible();

    // And saves the table for a spreadsheet.
    const exporting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save as a spreadsheet" }).click();
    const sheet = await exporting;
    expect(sheet.suggestedFilename()).toBe("typid-week-1-get-ready.csv");
    const csv = testInfo.outputPath("table.csv");
    await sheet.saveAs(csv);
    expect((await readFile(csv, "utf8")).split("\r\n")[1]).toMatch(/^Ada,1,2,/);

    // Neither the assignment nor the results went to a server: the part after "#" is in no request, and every request is to this site.
    const code = link.split("#")[1];
    expect(requests.filter((url) => url.includes(code))).toEqual([]);
    expect(requests.filter((url) => /^https?:/.test(url) && new URL(url).origin !== new URL(baseURL!).origin)).toEqual([]);
    await pupil.context().close();
  });

  test("a damaged link says so, and the page without a link says what to do", async ({ page, browser, baseURL }) => {
    const link = await makeLink(page, TITLE, [FIRST.title]);
    const pupil = await pupilPage(browser, baseURL);
    await pupil.goto("/assignment/");
    await expect(pupil.getByText("Open the link your teacher gave you.")).toBeVisible();

    await pupil.goto(link.slice(0, -12));
    await expect(pupil.getByText("This link is not complete")).toBeVisible();
    await expect(pupil.getByRole("list", { name: "Lessons" })).toHaveCount(0);

    // The whole link, opened after it in the same tab, works.
    await pupil.goto(link);
    await expect(pupil.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(pupil.getByText("This link is not complete")).toHaveCount(0);
    await pupil.context().close();
  });

  test("a day that is not in the calendar, or has a year of two digits, makes no link", async ({ page }) => {
    await page.goto("/teacher/");
    const form = page.locator("#make");
    const stage = form.getByRole("checkbox", { name: "Home row" });
    // Typing before the page is running would be lost.
    await expect(async () => {
      await stage.check();
      await expect(form.getByText("7 lessons, about")).toBeVisible({ timeout: 1000 });
    }).toPass();
    await form.getByLabel("Title").fill(TITLE);
    const day = form.getByLabel("Finish by");
    const problem = form.getByText("That day is not complete or not in the calendar.");
    const ready = page.getByRole("heading", { name: "Your link is ready" });

    // Month, day and year, as this browser asks for them: 31 February, a day without a year, the year 27.
    for (const typed of ["02312027", "0108", "010827"]) {
      await day.fill("");
      await day.focus();
      await page.keyboard.type(typed);
      await form.getByRole("button", { name: "Make the link" }).click();
      await expect(problem).toBeVisible();
      await expect(day).toBeFocused();
      await expect(ready).toHaveCount(0);
    }

    await day.fill("2027-01-08");
    await form.getByRole("button", { name: "Make the link" }).click();
    await expect(ready).toBeVisible();
    await expect(problem).toHaveCount(0);

    // The same slip afterwards takes the link away, because the link still has the old day, or none.
    await day.fill("");
    await form.getByRole("button", { name: "Make the link" }).click();
    await expect(ready).toBeVisible();
    await day.focus();
    await page.keyboard.type("02312027");
    // The first press goes to the calendar button inside the field, the second one leaves it.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(problem).toBeVisible();
    await expect(ready).toHaveCount(0);
  });

  test("the last assignment opens again after a damaged link, on a narrow screen and with one long word for a title", async ({ page, browser, baseURL }) => {
    const word = "Tastschreibwettbewerbsvorbereitung".repeat(2).slice(0, 60);
    const link = await makeLink(page, word, [FIRST.title]);
    const pupil = await pupilPage(browser, baseURL);
    await pupil.setViewportSize({ width: 320, height: 640 });
    await pupil.goto(link);
    await expect(pupil.getByRole("heading", { name: word })).toBeVisible();

    await pupil.goto(link.slice(0, -12));
    await expect(pupil.getByText("This link is not complete")).toBeVisible();
    const again = pupil.getByRole("button", { name: `Open ${word} again` });
    await expect(again).toBeVisible();
    const width = () => pupil.evaluate(() => document.documentElement.scrollWidth);
    expect(await width()).toBeLessThanOrEqual(320);
    await again.click();
    await expect(pupil.getByRole("heading", { name: word })).toBeFocused();
    expect(await width()).toBeLessThanOrEqual(320);
    await pupil.context().close();
  });

  test("a lesson with every step skipped shows no accuracy", async ({ page, browser, baseURL }) => {
    const link = await makeLink(page, TITLE, ["F and J"], "Home row");
    const pupil = await pupilPage(browser, baseURL);
    await pupil.goto(link);
    await pupil.getByRole("link", { name: "Start with F and J" }).click();
    const back = unitResult(pupil).getByRole("link", { name: "Back to your assignment" });
    const onward = pupil.locator("main").getByRole("button", { name: /^(Skip this step|Next|Finish)$/ });
    await expect(async () => {
      if (!(await back.isVisible())) await onward.click({ timeout: 1000 });
      await expect(back).toBeVisible({ timeout: 200 });
    }).toPass({ timeout: 40_000, intervals: [50] });
    await back.click();

    const lesson = pupil.getByRole("list", { name: "Lessons" }).getByRole("listitem");
    await expect(lesson).toContainText("Not learned yet");
    await expect(lesson).not.toContainText("accuracy");
    await pupil.context().close();
  });

  test("a file that is not a results file is listed by name, with the reason", async ({ page }) => {
    await page.goto("/teacher/");
    const choose = page.getByRole("button", { name: "Choose files" });
    const json = (value: unknown) => Buffer.from(JSON.stringify(value));
    await expect(async () => {
      const choosing = page.waitForEvent("filechooser", { timeout: 2000 });
      await choose.click();
      await (await choosing).setFiles([
        { name: "holiday.json", mimeType: "application/json", buffer: Buffer.from("not json at all") },
        { name: "typid-backup-2026-12-27.json", mimeType: "application/json", buffer: json({ app: "typid", version: 1 }) },
        { name: "changed.json", mimeType: "application/json", buffer: json({ what: "typid-assignment-results", version: 1, name: "Ada" }) },
      ]);
    }).toPass();
    const list = page.locator("#collect").getByRole("listitem");
    await expect(list).toHaveText([
      "holiday.json This is not a results file from Typid.",
      "typid-backup-2026-12-27.json This is a backup, not results. Ask for the file from the Your assignment page.",
      "changed.json Part of this file is missing or was changed. Ask for a new one.",
    ]);
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("long names and titles keep to a narrow screen, and only the table scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/teacher/");
    const title = "W".repeat(60);
    const lesson = { id: "home-fj", stars: 3, learned: true, accuracy: 97, wpm: null, lastAt: null, minutes: 6 };
    // Two files with one name, so that the name stands above the table too.
    const files = [1, 2].map((day) => ({
      name: `${day}.json`,
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          what: "typid-assignment-results",
          version: 1,
          assignment: { id: "3k.1abc", title, stars: 1 },
          name: "M".repeat(40),
          madeAt: Date.UTC(2026, 11, day),
          lessons: [lesson],
        }),
      ),
    }));
    // Files chosen before the page is running would be lost.
    await expect(async () => {
      await page.locator("#collect input[type=file]").setInputFiles(files);
      await expect(page.getByRole("region", { name: `Results of ${title}` })).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(page.getByText("There is more than one file from")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test("on a shared computer the next pupil starts clean, and the first one gets everything back from the file", async ({ page, browser, baseURL }, testInfo) => {
    test.setTimeout(120_000);
    const link = await makeLink(page, TITLE, [FIRST.title, SECOND.title]);
    const nextLink = await makeLink(page, "Week 2: go on", [SECOND.title]);

    // The first pupil learns a lesson. Nobody asks whose progress it is: there was none before.
    const first = await pupilPage(browser, baseURL);
    await first.goto(link);
    await first.getByRole("link", { name: `Start with ${FIRST.title}` }).click();
    await completeUnit(first);
    await unitResult(first).getByRole("link", { name: "Back to your assignment" }).click();
    await expect(first.getByText("1 of 2 lessons done")).toBeVisible();

    // The computer goes to the next pupil, with a page of the first one still open in another tab.
    const learned = (p: Page, units: number) => expect(p.getByText(new RegExp(`^${units} of 81\\s+units learned$`))).toBeVisible();
    await first.goto("/learn/");
    await learned(first, 1);
    const next = await first.context().newPage();
    await next.goto(nextLink);
    const question = next.getByRole("heading", { name: "This browser already has progress. Is it yours?" });
    await expect(question).toBeVisible();
    await expect(next.getByText("From before you opened “Week 2: go on”: 1 lesson learned")).toBeVisible();

    const save = async () => {
      await next.getByRole("button", { name: "No, I am someone else" }).click();
      const downloading = next.waitForEvent("download");
      await next.getByRole("button", { name: "Save the file" }).click();
      const download = await downloading;
      expect(download.suggestedFilename()).toMatch(/^typid-backup-earlier-learner-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
      const file = testInfo.outputPath(download.suggestedFilename());
      await download.saveAs(file);
      await expect(next.getByRole("heading", { name: "Is the file there?" })).toBeFocused();
      return file;
    };

    // Leaving in the middle takes nothing away.
    await save();
    await expect(next.getByRole("button", { name: "Start clean" })).toBeDisabled();
    await next.reload();
    await expect(question).toBeVisible();
    await learned(first, 1);

    const file = await save();
    await next.getByLabel("I can see the file").check();
    await next.getByRole("button", { name: "Start clean" }).dblclick();
    await expect(next.getByRole("heading", { name: "Week 2: go on" })).toBeVisible();
    await expect(next.getByText("0 of 1 lesson done")).toBeVisible();
    // The other tab does not go on with what it still remembers.
    await learned(first, 0);

    // Asked once: neither the same link nor the page itself asks again.
    await next.goto(nextLink);
    await expect(next.getByRole("heading", { name: "Week 2: go on" })).toBeVisible();
    await expect(question).toHaveCount(0);

    // Another day the first pupil restores the file in a browser of their own.
    const home = await pupilPage(browser, baseURL);
    await home.goto("/settings/");
    await expect(async () => {
      const choosing = home.waitForEvent("filechooser", { timeout: 2000 });
      await home.locator("#settings-data").getByRole("button", { name: "Choose a backup file" }).click();
      await (await choosing).setFiles(file);
    }).toPass();
    await home.getByRole("dialog", { name: "Restore this backup?" }).getByRole("button", { name: "Replace my data" }).click();
    await expect(home.getByText("Backup restored.")).toBeVisible();
    await home.goto("/learn/");
    await learned(home, 1);
    await home.goto("/assignment/");
    await expect(home.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(home.getByText("1 of 2 lessons done")).toBeVisible();

    await home.context().close();
    await first.context().close();
  });

  test("the next pupil with the same link can say that they are someone else, and a teacher who looks is not asked", async ({ page, browser, baseURL }) => {
    const practised = async (p: Page) => {
      await p.goto("/about/");
      await p.evaluate(() => localStorage.setItem("typid.progress", JSON.stringify({ state: { profile: "new", xp: 340 }, version: 1 })));
    };
    const question = (p: Page) => p.getByRole("heading", { name: "This browser already has progress. Is it yours?" });
    const someoneElse = (p: Page) => p.getByRole("button", { name: "I am someone else", exact: true });

    // A teacher who practises here too looks at the assignment they have just made.
    await practised(page);
    const link = await makeLink(page, TITLE, [FIRST.title]);
    const opening = page.context().waitForEvent("page");
    await page.locator("#make").getByRole("link", { name: "See it as a pupil" }).click();
    const look = await opening;
    await expect(look.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(question(look)).toHaveCount(0);
    await expect(someoneElse(look)).toHaveCount(0);

    // A pupil says yes, and is not asked again.
    const pupil = await pupilPage(browser, baseURL);
    await practised(pupil);
    await pupil.goto(link);
    await expect(question(pupil)).toBeVisible();
    await pupil.getByRole("button", { name: "Yes, go on" }).click();
    await expect(pupil.getByRole("heading", { name: TITLE })).toBeVisible();
    await pupil.reload();
    await expect(pupil.getByRole("heading", { name: TITLE })).toBeVisible();
    await expect(question(pupil)).toHaveCount(0);

    // For the next pupil, whose link is the same, there is a quiet button.
    await someoneElse(pupil).click();
    await expect(pupil.getByRole("heading", { name: "First, save the progress that is here" })).toBeFocused();
    await pupil.getByRole("button", { name: "Go back" }).click();
    await expect(pupil.getByRole("heading", { name: TITLE })).toBeVisible();
    await pupil.context().close();
  });

  test("teachers find their page from the foot of every page", async ({ page }) => {
    await page.goto("/learn/");
    await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "For teachers" }).click();
    await expect(page).toHaveURL(/\/teacher\/$/);
    await expect(page.getByRole("heading", { level: 1, name: "For teachers" })).toBeVisible();
  });
});
