import { test, type Page } from "@playwright/test";
import { expect, keyNamed, stat } from "./helpers";

/** Opens a recall exercise and starts a round. A new learner is asked about all 26 letters. */
async function startRound(page: Page, slug: string, name: string): Promise<void> {
  await page.goto(`/recall/${slug}/`);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("You practise all 26 letters.")).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("Question 1 of 20")).toBeVisible();
}

/** The heading of the result that ends a round. */
function resultHeading(page: Page) {
  return page.locator("#recall-result");
}

/** The letter the round is asking about, as the page says it to a screen reader. */
async function askedLetter(page: Page): Promise<string> {
  // The line that says what to do ends with the key's name.
  return ((await page.locator("main p[aria-atomic='true']:not([role]) .sr-only").textContent()) ?? "").trim();
}

test.describe("Recall", () => {
  test("Place the letter: a round on the blank keyboard is played through to its result", async ({ page }) => {
    await startRound(page, "place", "Place the letter");

    const asked: string[] = [];
    for (let n = 1; n <= 20; n++) {
      await expect(page.getByText(`Question ${n} of 20`)).toBeVisible();
      const board = page.getByRole("group", { name: /^Blank keyboard\. Choose the key where . lives\.$/ });
      const letter = /where (.) lives/.exec((await board.getAttribute("aria-label")) ?? "")?.[1] ?? "";
      expect(letter, "the question names a letter").toMatch(/^[A-Z]$/);
      expect(await askedLetter(page)).toBe(letter);
      // The keyboard gives nothing away: its keys carry no letters.
      await expect(board.getByText(letter, { exact: true })).toHaveCount(0);
      asked.push(letter);
      await board.locator(`button[data-code="${keyNamed(letter).code}"]`).click();
    }
    // With 26 letters to choose from, no letter is asked twice in a round of 20.
    expect(new Set(asked).size).toBe(20);

    await expect(resultHeading(page)).toHaveText("Every one right. Well remembered.");
    const result = page.locator("section[aria-labelledby='recall-result']");
    await expect(stat(result, "score")).toHaveText("20 of 20");
    await expect(stat(result, "right")).toHaveText("100%");
    await expect(stat(result, "average answer")).toHaveText(/^\d+(\.\d+)? s$/);
    await expect(result.getByText("Your first score. This is the one to beat.")).toBeVisible();
    await expect(result.getByText("Keys to look at again")).toHaveCount(0);
    await expect(result.getByRole("button", { name: "New round" })).toBeVisible();

    // The score is kept as the best for this exercise.
    await page.reload();
    await expect(page.getByText("Your best:")).toContainText("20 of 20");
  });

  test("Find the key: a missed key is shown, comes back, and is listed in the result", async ({ page }) => {
    await startRound(page, "find", "Find the key");
    const status = page.locator("main p[role='status']");

    // The first letter is answered with a wrong key.
    const missed = await askedLetter(page);
    const wrong = missed === "Q" ? "W" : "Q";
    await page.keyboard.press(keyNamed(wrong).code);
    await expect(status).toContainText(`Not quite. You pressed ${wrong}.`);
    // Only now does the page show a keyboard, with the right key lit.
    await expect(page.getByRole("img", { name: `Keyboard with the ${missed} key lit` })).toBeVisible();
    await page.locator("main").getByRole("button", { name: "Next", exact: true }).click();

    // Twenty answers are left: the other nineteen letters, and the missed one coming round again.
    let again = 0;
    for (let left = 20; left > 0; left--) {
      const letter = await askedLetter(page);
      if (letter === missed) again += 1;
      await page.keyboard.press(keyNamed(letter).code);
      // The last answer ends the round, and the result takes the place of the question.
      if (left > 1) await expect(status).toContainText(`Right. ${letter}.`);
    }
    expect(again, "the missed letter was asked again").toBe(1);

    await expect(resultHeading(page)).toHaveText("Well done. Nearly all of them.");
    const result = page.locator("section[aria-labelledby='recall-result']");
    await expect(stat(result, "score")).toHaveText("19 of 20");
    await expect(stat(result, "right")).toHaveText("95%");
    await expect(result.getByRole("heading", { name: "Keys to look at again" })).toBeVisible();
    await expect(result.getByRole("listitem").filter({ hasText: missed }).first()).toBeVisible();
    await expect(result.getByRole("button", { name: "Practise these again" })).toBeVisible();
  });

  test("Which finger?: every key is matched to its finger with the number keys", async ({ page }) => {
    await startRound(page, "finger", "Which finger?");
    // 1 is the left pinky and 8 the right pinky, as the page says.
    const fingers = [
      "left pinky",
      "left ring finger",
      "left middle finger",
      "left index finger",
      "right index finger",
      "right middle finger",
      "right ring finger",
      "right pinky",
    ];
    await expect(page.getByRole("group", { name: "Fingers, by number" }).getByRole("button")).toHaveCount(8);
    await expect(page.getByRole("button", { name: "1: left pinky" })).toBeVisible();

    for (let n = 1; n <= 20; n++) {
      await expect(page.getByText(`Question ${n} of 20`)).toBeVisible();
      const finger = keyNamed(await askedLetter(page)).finger;
      await page.keyboard.press(`Digit${fingers.indexOf(finger) + 1}`);
    }

    await expect(resultHeading(page)).toHaveText("Every one right. Well remembered.");
    const result = page.locator("section[aria-labelledby='recall-result']");
    await expect(stat(result, "score")).toHaveText("20 of 20");
  });

  test("Fill the keyboard: all 26 letters are placed from memory before the clock runs out", async ({ page }) => {
    await page.goto("/recall/fill/");
    await expect(page.getByRole("heading", { level: 1, name: "Fill the keyboard" })).toBeVisible();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();

    const placed: string[] = [];
    for (let n = 0; n < 26; n++) {
      await expect(page.getByText(`${n} of 26 placed`)).toBeVisible();
      const letter = await askedLetter(page);
      await expect(page.getByRole("group", { name: `Blank keyboard. Choose the key where ${letter} lives.` })).toBeVisible();
      const key = page.locator(`main button[data-code="${keyNamed(letter).code}"]`);
      // The key is empty until its letter is placed; then the board shows the letter there.
      // (Looked at for the first letter only: the round is against the clock.)
      if (n === 0) await expect(key).toHaveText("");
      await key.click();
      placed.push(letter);
      if (n === 0) await expect(key).toHaveText(letter);
    }
    expect(new Set(placed).size).toBe(26);

    await expect(resultHeading(page)).toHaveText("Every one right. Well remembered.");
    const result = page.locator("section[aria-labelledby='recall-result']");
    await expect(stat(result, "placed")).toHaveText("26 of 26");
    await expect(stat(result, "time used")).toHaveText(/^\d+\.\d s$/);
    await expect(result.getByText("Not reached in time")).toHaveCount(0);
  });
});
