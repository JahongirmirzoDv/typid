import { readFile } from "node:fs/promises";
import { test, type Page } from "@playwright/test";
import { expect, learnUnit, pageBackground, stat, themeCards, themeColours, typeShownText, typingArea, unitCard } from "./helpers";

/** Takes a ten-word test on the home page and returns the speed it showed. */
async function takeTest(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "words", exact: true }).click();
  await page.getByRole("radiogroup", { name: "Words" }).getByRole("radio", { name: "10", exact: true }).click();
  await expect(typingArea(page).locator(".ty-word")).toHaveCount(10);
  await typeShownText(page, { delay: 30 });

  const heading = page.getByRole("heading", { name: /^Your result:/ });
  await expect(heading).toBeVisible();
  const result = page.locator("main section").filter({ has: heading });
  // The result is written to the browser's database a moment after it is shown.
  await expect(result.getByText("Personal best")).toBeVisible();
  return ((await stat(result, "wpm").first().textContent()) ?? "").trim();
}

/** The history table on the stats page. */
function history(page: Page) {
  return page.locator("#history");
}

/** The row of the "Your data" section that holds a button. */
function dataButton(page: Page, name: string) {
  return page.locator("#settings-data").getByRole("button", { name });
}

test.describe("Backup", () => {
  test("download a backup, erase everything, restore the file: the result and the settings are back", async ({ page }, testInfo) => {
    // A result to keep, and two settings changed from their defaults: the theme and the test's length.
    const wpm = await takeTest(page);
    await page.goto("/settings/");
    const themes = themeCards(page);
    await expect(themes.getByRole("radio", { name: "Ember" })).toBeChecked();
    // Each theme card is painted in its own colours: that is what the page should look like with it.
    const EMBER = (await themeColours(page, "Ember")).background;
    const MIDNIGHT = (await themeColours(page, "Midnight")).background;
    expect(MIDNIGHT).not.toBe(EMBER);
    await themes.getByRole("radio", { name: "Midnight" }).click();
    await expect(themes.getByRole("radio", { name: "Midnight" })).toBeChecked();
    await expect.poll(() => pageBackground(page)).toBe(MIDNIGHT);
    await expect(page.locator("#settings-data").getByText("Last backup: none yet")).toBeVisible();

    // Download the backup.
    const downloading = page.waitForEvent("download");
    await dataButton(page, "Download a backup").click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^typid-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    await expect(page.getByText("Backup downloaded. Keep the file somewhere safe.")).toBeVisible();
    await expect(page.locator("#settings-data").getByText("Last backup: none yet")).toHaveCount(0);

    const saved = JSON.parse(await readFile(file, "utf8"));
    expect(saved.app).toBe("typid");
    expect(saved.settings.theme).toBe("midnight");
    expect(saved.settings.test).toMatchObject({ mode: "words", words: 10 });
    expect(saved.data.tables.results).toHaveLength(1);
    expect(saved.data.tables.results[0]).toMatchObject({ kind: "test", mode: "words-10" });

    // Erase everything. The button stays off until the word is typed.
    await dataButton(page, "Erase everything").click();
    const erase = page.getByRole("dialog", { name: "Erase everything?" });
    await expect(erase).toBeVisible();
    await expect(erase.getByRole("button", { name: "Erase everything" })).toBeDisabled();
    await erase.getByRole("textbox").fill("erase");
    await erase.getByRole("button", { name: "Erase everything" }).click();
    await expect(page.getByText("Everything was erased.")).toBeVisible();
    await expect(erase).toBeHidden();

    // The settings are back to their defaults and the result is gone, also after a reload.
    await expect(themes.getByRole("radio", { name: "Ember" })).toBeChecked();
    await expect.poll(() => pageBackground(page)).toBe(EMBER);
    await page.goto("/stats/");
    await expect(history(page).getByText("No results yet")).toBeVisible();
    await expect(page.locator("#overview").getByText("Your numbers will appear here", { exact: true })).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "time", exact: true })).toBeChecked();

    // Restore the file.
    await page.goto("/settings/");
    const choosing = page.waitForEvent("filechooser");
    await dataButton(page, "Choose a backup file").click();
    await (await choosing).setFiles(file);
    const restore = page.getByRole("dialog", { name: "Restore this backup?" });
    await expect(restore).toBeVisible();
    await expect(restore).toContainText("holds your settings, 0 finished lessons and 1 result.");
    await restore.getByRole("button", { name: "Replace my data" }).click();
    await expect(page.getByText("Backup restored.")).toBeVisible();
    await expect(restore).toBeHidden();

    // The theme is back at once, and still there after a reload.
    await expect(themes.getByRole("radio", { name: "Midnight" })).toBeChecked();
    await expect.poll(() => pageBackground(page)).toBe(MIDNIGHT);
    await page.reload();
    await expect(themes.getByRole("radio", { name: "Midnight" })).toBeChecked();
    await expect.poll(() => pageBackground(page)).toBe(MIDNIGHT);

    // So is the result, with the speed it was typed at.
    await page.goto("/stats/");
    await expect(stat(page.locator("#overview"), "Tests")).toHaveText("1");
    const rows = history(page).locator("tbody tr");
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator("td").nth(1)).toHaveText("Test");
    await expect(rows.first().locator("td").nth(2)).toHaveText("words 10");
    await expect(rows.first().locator("td").nth(3)).toHaveText(wpm);

    // And the test page remembers the ten-word test that was chosen.
    await page.goto("/");
    await expect(page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "words", exact: true })).toBeChecked();
    await expect(page.getByRole("radiogroup", { name: "Words" }).getByRole("radio", { name: "10", exact: true })).toBeChecked();
  });

  test("course progress and what is known about each key come back too", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await learnUnit(page, "home-fj");

    const courseIsLearned = async (learned: boolean) => {
      await page.goto("/learn/");
      await expect(page.getByText(learned ? /^1 of 81\s+units learned$/ : /^0 of 81\s+units learned$/)).toBeVisible();
      await expect(unitCard(page, "home-fj").getByText("Learned")).toHaveCount(learned ? 1 : 0);
      await expect(unitCard(page, "home-fj").getByRole("img", { name: learned ? "3 of 3 stars" : "0 of 3 stars" })).toBeVisible();
    };
    const keysAreKnown = async (known: boolean) => {
      await page.goto("/stats/");
      // Scoped to the page's own section: while the page loads, the prerendered HTML briefly holds a
      // second, hidden copy of the map outside it.
      const map = page.locator("#mastery section[aria-label='Mastery map']");
      await map.locator('button[data-code="KeyF"]').click();
      await expect(map.getByText(known ? "Learning" : "Not taught yet", { exact: true })).toBeVisible();
      if (known) await expect(map.getByText("Place: found 1 day, 2 more to go. Come back tomorrow.")).toBeVisible();
      // Every typed step of the unit is saved, and so is the typing of its key check: nine rows for F and J.
      await expect(history(page).locator("tbody tr").filter({ hasText: "Lesson" })).toHaveCount(known ? 9 : 0);
    };
    await courseIsLearned(true);
    await keysAreKnown(true);

    // Download, erase, and check that it is all gone.
    await page.goto("/settings/");
    const downloading = page.waitForEvent("download");
    await dataButton(page, "Download a backup").click();
    const download = await downloading;
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);

    await dataButton(page, "Erase everything").click();
    const erase = page.getByRole("dialog", { name: "Erase everything?" });
    await erase.getByRole("textbox").fill("erase");
    await erase.getByRole("button", { name: "Erase everything" }).click();
    await expect(page.getByText("Everything was erased.")).toBeVisible();
    await courseIsLearned(false);
    await keysAreKnown(false);

    // Restore, and it is all back.
    await page.goto("/settings/");
    const choosing = page.waitForEvent("filechooser");
    await dataButton(page, "Choose a backup file").click();
    await (await choosing).setFiles(file);
    const restore = page.getByRole("dialog", { name: "Restore this backup?" });
    await expect(restore).toContainText("9 results");
    await restore.getByRole("button", { name: "Replace my data" }).click();
    await expect(page.getByText("Backup restored.")).toBeVisible();
    await courseIsLearned(true);
    await keysAreKnown(true);
  });

  test("a file that is not a Typid backup is refused and nothing changes", async ({ page }) => {
    const wpm = await takeTest(page);
    await page.goto("/settings/");
    const choosing = page.waitForEvent("filechooser");
    await dataButton(page, "Choose a backup file").click();
    await (await choosing).setFiles({
      name: "notes.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ app: "something-else", version: 1 })),
    });
    await expect(page.getByText("This file is not a Typid backup.")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Restore this backup?" })).toBeHidden();

    await page.goto("/stats/");
    await expect(history(page).locator("tbody tr")).toHaveCount(1);
    await expect(history(page).locator("tbody tr").first().locator("td").nth(3)).toHaveText(wpm);
  });

  // A backup file is put together before "last backup" is set to now, so the file itself does not say
  // when it was made. Restoring takes the date from the file's `exportedAt` (src/store/backup.ts), or a
  // learner would be told they "have no backup yet" straight after restoring one.
  test("after a restore the page still knows when the backup was made", async ({ page }, testInfo) => {
    await takeTest(page);
    await page.goto("/settings/");
    const lastBackup = page.locator("#settings-data p").filter({ hasText: "Last backup:" }).last();
    await expect(lastBackup).toHaveText("Last backup: none yet");

    const downloading = page.waitForEvent("download");
    await dataButton(page, "Download a backup").click();
    const download = await downloading;
    const file = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(file);
    await expect(lastBackup).not.toHaveText("Last backup: none yet");
    const made = await lastBackup.innerText();

    const choosing = page.waitForEvent("filechooser");
    await dataButton(page, "Choose a backup file").click();
    await (await choosing).setFiles(file);
    await page.getByRole("dialog", { name: "Restore this backup?" }).getByRole("button", { name: "Replace my data" }).click();
    await expect(page.getByText("Backup restored.")).toBeVisible();
    await expect(lastBackup).toHaveText(made);
  });
});
