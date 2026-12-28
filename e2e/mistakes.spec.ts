import { test, type Locator, type Page } from "@playwright/test";
import { completeUnit, expect, pendingText, stat, typeShownText, typeString, typingArea } from "./helpers";

/** The page a finished test turns into. */
function result(page: Page): Locator {
  return page.locator("main section").filter({ has: page.getByRole("heading", { name: /^Your result:/ }) });
}

/** The chart of a run, with its words for people who cannot see it. */
function chart(scope: Locator): Locator {
  return scope.locator("figure").filter({ has: scope.page().getByRole("img", { name: "Speed by second" }) });
}

test.describe("Counting mistakes", () => {
  test("a letter left out is one mistake, and the result says why more keys were wrong", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "custom", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Paste or type the text you want to practise").fill("welcome to the garden. the morning was quiet and warm.");
    await dialog.getByRole("button", { name: "Start typing" }).click();
    await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
    await typingArea(page).locator("textarea").focus();

    // The w of "welcome" and the o of "morning" are left out. The last word is right, so its last key ends the test.
    await typeString(page, "elcome to the garden. the mrning was quiet and warm.", { delay: 40 });

    // 39 of the 52 keys were right by their place in the word: 75%. Two slips made the other 13 wrong.
    await expect(stat(result(page), "acc")).toHaveText("75%");
    await expect(result(page).getByRole("tooltip", { includeHidden: true }).filter({ hasText: "wrong key presses" })).toHaveText(
      "75.00%: 39 right and 13 wrong key presses. A mistake you fixed still counts. You made 2 mistakes: one slip can make the keys after it count as wrong too.",
    );
    await expect(chart(result(page))).toContainText(/You made 2 mistakes/);

    // The table under the chart counts the same two.
    await result(page).getByRole("button", { name: "Show as table" }).click();
    const seconds = await result(page).getByRole("region", { name: "Speed by second, as a table" }).locator("tbody td:last-child").allTextContents();
    expect(seconds.reduce((sum, n) => sum + Number(n), 0)).toBe(2);
  });

  test("a lesson counts the keys it stopped after a letter was left out as one slip", async ({ page }) => {
    await page.goto("/learn/top-ei/");
    await completeUnit(page, /^Real words$/);
    await expect(typingArea(page)).toBeVisible();
    await typingArea(page).locator("textarea").focus();

    // Leave out the second letter of the third word, type on without looking, then look up and put it right.
    const text = await pendingText(page);
    const words = text.split(" ");
    const at = words.slice(0, 2).join(" ").length + 2;
    await typeString(page, text.slice(0, at));
    await typeString(page, text.slice(at + 1, at + 6));
    await expect(typingArea(page)).not.toHaveAttribute("data-state", "finished");
    expect(await typeShownText(page)).toBe(text.slice(at));

    // Every key of the text and one slip. By the keys that were stopped it would be five.
    const accuracy = Math.round((text.length / (text.length + 1)) * 100);
    await expect(stat(page.locator("main"), "accuracy")).toHaveText(`${accuracy}%`);
    expect(Math.round((text.length / (text.length + 5)) * 100)).toBeLessThan(accuracy);
  });

  test("free writing never says that there were no mistakes", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "zen", exact: true }).click();
    await page.getByRole("textbox", { name: /^Zen mode/ }).focus();
    await typeString(page, "teh cat sta on my lap and went to sleep", { delay: 40 });
    await page.getByRole("button", { name: /^Finish/ }).click();

    await expect(stat(result(page), "acc")).toHaveText(/^–/);
    await expect(chart(result(page))).toContainText("You finished at");
    await result(page).getByRole("button", { name: "Show as table" }).click();
    await expect(result(page).getByRole("columnheader")).toHaveText(["second", "wpm", "raw"]);
    await expect(result(page)).not.toContainText(/mistake/i);

    // The history keeps the run, and does not make a clean one of it either.
    await page.goto("/stats/");
    const history = page.locator("#history");
    const row = history.getByRole("row").filter({ hasText: "zen" });
    await expect(row.getByRole("cell").nth(5)).toHaveText("–");
    await row.getByRole("button", { name: /^Show the chart/ }).click();
    await expect(chart(history)).toContainText("You finished at");
    await expect(chart(history)).not.toContainText(/mistake/i);
  });
});
