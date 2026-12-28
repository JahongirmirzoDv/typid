import { test, type Locator, type Page } from "@playwright/test";
import { expect, stat, typeShownText, typeString, typingArea } from "./helpers";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

/** Opens a game and starts a round from its "How to play" screen. */
async function startGame(page: Page, slug: string, title: string, startLabel = "Start"): Promise<void> {
  await page.goto(`/games/${slug}/`);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How to play" })).toBeVisible();
  await expect(page.getByText("No score yet. Set the first one.")).toBeVisible();
  // The button says "Getting ready…" until the game's words have loaded.
  await page.getByRole("button", { name: startLabel, exact: true }).click();
  await expect(page.getByRole("heading", { name: "How to play" })).toBeHidden();
}

/** A number shown above a running game: "Score", "Height". */
async function hud(page: Page, label: string): Promise<number> {
  const text = (await stat(page.locator("main"), label).textContent()) ?? "";
  return Number(text.replace(/[^\d.]/g, ""));
}

/**
 * These games are drawn on a canvas, so their words cannot be read from the
 * page. Going through the alphabet again and again still finds the key that
 * is wanted, and a wrong key costs no life in any of them.
 */
async function typeAlphabetUntil(page: Page, enough: () => Promise<boolean>): Promise<void> {
  for (let round = 0; round < 40 && !(await enough()); round++) await typeString(page, ALPHABET);
  expect(await enough(), "some keys of the game were right").toBe(true);
}

/** The card shown when a game is over. */
function resultCard(page: Page, headline: string | RegExp): Locator {
  return page.locator("main div").filter({ has: page.getByRole("heading", { level: 2, name: headline }) }).last();
}

/** What every game's last screen shows: the saved score among the top five, and a way to play again. */
async function expectSavedScore(card: Locator): Promise<void> {
  await expect(card.getByText("New best")).toBeVisible();
  await expect(card.getByRole("heading", { name: "Top five" })).toBeVisible();
  await expect(card.getByRole("listitem").filter({ hasText: "this round" })).toHaveCount(1);
  await expect(card.getByRole("button", { name: /^(Play|Race) again$/ })).toBeVisible();
  await expect(card.getByRole("link", { name: "All games" })).toBeVisible();
}

test.describe("Games", () => {
  // Three of the games only end when the learner stops typing and waits for the lives to run out.
  test.describe.configure({ timeout: 120_000 });

  test("the games page lists all five games", async ({ page }) => {
    await page.goto("/games/");
    for (const [slug, title] of [
      ["word-rain", "Word Rain"],
      ["alphabet", "Alphabet Sprint"],
      ["climber", "Climber"],
      ["balloons", "Balloon Pop"],
      ["bot-race", "Bot Race"],
    ]) {
      await expect(page.locator(`main a[href="/games/${slug}/"]`)).toContainText(title);
    }
  });

  test("Word Rain: words land until the lives run out, and the score is kept", async ({ page }) => {
    await startGame(page, "word-rain", "Word Rain");
    await expect(page.getByRole("img", { name: "3 of 3 lives left" })).toBeVisible();

    await typeAlphabetUntil(page, async () => (await hud(page, "Score")) > 0);
    const score = await hud(page, "Score");

    // Nothing more is typed: three words reach the ground and the game ends.
    const card = resultCard(page, "Three words landed");
    await expect(card).toBeVisible({ timeout: 45_000 });
    await expect(stat(card, "Score")).toHaveText(score.toLocaleString("en-US"));
    await expectSavedScore(card);
  });

  test("Alphabet Sprint: typing A to Z finishes with a time", async ({ page }) => {
    await startGame(page, "alphabet", "Alphabet Sprint");
    const letters = page.getByLabel(/^Type: a b c/);
    await expect(letters).toHaveAttribute("aria-label", `Type: ${[...ALPHABET].join(" ")}`);
    await expect(page.getByText("The clock starts on your first key.")).toBeVisible();

    await typeString(page, "abc", { delay: 50 });
    await expect(letters.locator("[data-state='done']")).toHaveCount(3);
    await expect(letters.locator("[data-state='now']")).toHaveText("d");
    await typeString(page, ALPHABET.slice(3), { delay: 50 });

    const card = resultCard(page, /medal|Done!/);
    await expect(card).toBeVisible();
    await expect(stat(card, "Time")).toHaveText(/^\d+\.\d\d s$/);
    await expect(stat(card, "Wrong keys")).toHaveText("0");
    await expectSavedScore(card);

    // Enter plays again, once the first moment after the finish has passed.
    await page.waitForTimeout(700);
    await page.keyboard.press("Enter");
    await expect(card).toBeHidden();
    await expect(letters.locator("[data-state='now']")).toHaveText("a");
    await expect(letters.locator("[data-state='done']")).toHaveCount(0);
    // The time to beat is now on show.
    await expect(stat(page.locator("main"), "Best")).toHaveText(/^\d+\.\d\d$/);
  });

  test("Climber: the lava catches up, and the height climbed is the score", async ({ page }) => {
    await startGame(page, "climber", "Climber");
    await expect(stat(page.locator("main"), "Height")).toHaveText("0");

    await typeAlphabetUntil(page, async () => (await hud(page, "Height")) > 0);
    const height = await hud(page, "Height");

    const card = resultCard(page, "The lava caught up");
    await expect(card).toBeVisible({ timeout: 45_000 });
    await expect(stat(card, "Height")).toHaveText(height === 1 ? "1 step" : `${height} steps`);
    await expectSavedScore(card);
  });

  test("Balloon Pop: balloons float away until the lives run out, and the score is kept", async ({ page }) => {
    await startGame(page, "balloons", "Balloon Pop");
    await expect(page.getByRole("img", { name: "5 of 5 lives left" })).toBeVisible();

    await typeAlphabetUntil(page, async () => (await hud(page, "Score")) > 0);
    const score = await hud(page, "Score");

    const card = resultCard(page, "Five balloons got away");
    await expect(card).toBeVisible({ timeout: 45_000 });
    await expect(stat(card, "Score")).toHaveText(score.toLocaleString("en-US"));
    await expect(stat(card, "Popped")).not.toHaveText("0");
    await expectSavedScore(card);
  });

  test("Bot Race: typing the text finishes the race with a speed and a place", async ({ page }) => {
    await startGame(page, "bot-race", "Bot Race", "Start the race");
    await expect(typingArea(page)).toBeVisible();
    // The name on the track. The text is another one each time, and may have the word in it as well.
    await expect(page.getByText("You", { exact: true }).first()).toBeVisible();

    const text = await typeShownText(page, { delay: 20 });
    expect(text.length).toBeGreaterThan(20);

    const card = resultCard(page, /^(You won the race!|Second place|Third place|Fourth place)$/);
    await expect(card).toBeVisible();
    await expect(stat(card, "Speed")).toHaveText(/^\d+ wpm$/);
    await expect(stat(card, "Accuracy")).toHaveText("100%");
    await expect(stat(card, "Place")).toHaveText(/^(1st|2nd|3rd|4th) of 4$/);
    await expectSavedScore(card);
  });
});
