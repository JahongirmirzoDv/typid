import { test, type Page } from "@playwright/test";
import { expect, pendingText, stat, typeChar, typeShownText, typeString, typeUntil, typingArea } from "./helpers";

/** The spoken summary at the top of a result. */
function resultHeading(page: Page) {
  return page.getByRole("heading", { name: /^Your result:/ });
}

/** Picks a length for the timed test, or a number of words, on the bar above the text. */
async function choose(page: Page, group: "Mode" | "Seconds" | "Words", name: string): Promise<void> {
  const option = page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true });
  await option.click();
  await expect(option).toHaveAttribute("aria-checked", "true");
}

/** The words on screen, for telling one text from another. */
async function shownWords(page: Page): Promise<string> {
  return (await typingArea(page).locator(".ty-word").allTextContents()).slice(0, 12).join(" ");
}

test.describe("Typing test", () => {
  test("a 15-second test ends on a result with a chart, speed and accuracy; Tab then Enter starts a new test", async ({ page }) => {
    await page.goto("/");
    await choose(page, "Seconds", "15");
    await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
    const firstText = await shownWords(page);

    // Type what is shown until the clock runs out. The clock starts on the first key.
    const started = Date.now();
    await typeUntil(page, () => resultHeading(page).isVisible(), { delay: 40 });
    const seconds = (Date.now() - started) / 1000;
    expect(seconds).toBeGreaterThan(14.5);
    expect(seconds).toBeLessThan(25);

    // The result takes the place of the text: speed, accuracy and the chart.
    await expect(typingArea(page)).toHaveCount(0);
    await expect(resultHeading(page)).toHaveText(/^Your result: \d+ words per minute, 100 percent accuracy$/);
    const result = page.locator("main section").filter({ has: resultHeading(page) });
    const wpm = Number(await stat(result, "wpm").first().textContent());
    expect(wpm).toBeGreaterThan(20);
    await expect(stat(result, "acc")).toHaveText("100%");
    await expect(stat(result, "test type")).toHaveText("time 15 · top 200");
    // (These two carry a hidden tooltip after the number.)
    await expect(stat(result, "time")).toHaveText(/^15s/);
    await expect(stat(result, "characters")).toHaveText(/^\d+\/0\/0\/0/);

    const chart = result.getByRole("group", { name: /^Chart of your speed, second by second/ });
    await expect(chart).toBeVisible();
    const drawing = chart.getByRole("img", { name: "Speed by second" });
    await expect(drawing).toBeVisible();
    // One point for each of the 15 seconds, on both lines.
    for (const line of ["path.stroke-main", "path.stroke-sub"]) {
      const d = (await drawing.locator(line).getAttribute("d")) ?? "";
      expect(d.match(/[ML]/g)?.length, `${line} has a point per second`).toBe(15);
    }
    await result.getByRole("button", { name: "Show as table" }).click();
    await expect(result.getByRole("region", { name: "Speed by second, as a table" }).locator("tbody tr")).toHaveCount(15);

    // The result is saved as a personal best, since it is the first.
    await expect(result.getByText("Personal best")).toBeVisible();

    // Keys pressed in the first moment after the result are ignored, so wait it out; then Tab, Enter.
    await page.waitForTimeout(700);
    await resultHeading(page).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");

    await expect(resultHeading(page)).toHaveCount(0);
    await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
    await expect(typingArea(page).locator("textarea")).toBeFocused();
    await expect(typingArea(page).locator(".ty-correct")).toHaveCount(0);
    expect(await shownWords(page)).not.toBe(firstText);
  });

  test("Tab then Enter in the middle of a test starts a new one", async ({ page }) => {
    await page.goto("/");
    await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
    const firstText = await shownWords(page);

    await typeString(page, await pendingText(page, 4));
    await expect(typingArea(page)).toHaveAttribute("data-state", "running");
    await expect(typingArea(page).locator(".ty-correct").first()).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "New test" })).toBeFocused();
    await page.keyboard.press("Enter");

    // A fresh text, nothing typed, the clock not started, and the keyboard back in the text.
    await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
    await expect(typingArea(page).locator(".ty-correct")).toHaveCount(0);
    await expect(typingArea(page).locator("textarea")).toBeFocused();
    expect(await shownWords(page)).not.toBe(firstText);
    await expect(resultHeading(page)).toHaveCount(0);
  });

  test("a wrong key lowers the accuracy and is marked on the chart", async ({ page }) => {
    await page.goto("/");
    await choose(page, "Mode", "words");
    await choose(page, "Words", "10");
    await expect(typingArea(page).locator(".ty-word")).toHaveCount(10);

    // One wrong letter, corrected with Backspace, then the ten words as shown.
    const text = await pendingText(page);
    await typingArea(page).locator("textarea").focus();
    await typeChar(page, text[0] === "q" ? "x" : "q", { delay: 60 });
    await expect(typingArea(page).locator(".ty-incorrect")).toHaveCount(1);
    await page.keyboard.press("Backspace");
    expect(await typeShownText(page, { delay: 60 })).toBe(text);

    const result = page.locator("main section").filter({ has: resultHeading(page) });
    await expect(resultHeading(page)).toBeVisible();
    // A mistake that was fixed still counts: one wrong key among the right ones.
    const right = text.length;
    const accuracy = Math.floor((right / (right + 1)) * 100);
    await expect(stat(result, "acc")).toHaveText(`${accuracy}%`);
    await expect(stat(result, "characters")).toHaveText(new RegExp(`^${right}/0/0/0`));
    await expect(stat(result, "test type")).toHaveText("words 10 · top 200");
    await expect(result.locator("figcaption")).toContainText("mistakes");
    await expect(result.locator("figure")).toContainText("You made 1 mistake.");
    await expect(result.getByRole("img", { name: "Speed by second" }).locator("path.fill-error")).toHaveCount(1);
  });
});
