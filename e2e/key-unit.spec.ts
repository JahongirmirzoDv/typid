import { test } from "@playwright/test";
import {
  expect,
  completeStep,
  completeUnit,
  learnUnit,
  nextStep,
  pendingText,
  typeShownText,
  typeString,
  typingArea,
  unitCard,
  unitResult,
} from "./helpers";

/** The fixed teaching script, as the first key unit runs it. */
const SCRIPT = [
  "Warm-up",
  "Meet F",
  "Press F",
  "F without hints",
  "Meet J",
  "Press J",
  "J without hints",
  "Tell J apart",
  "Mixed keys",
  "Key groups",
  "Longer groups",
];

test.describe("A key unit: F and J", () => {
  // A unit is about a dozen steps; give each test room when the suite runs in parallel.
  test.describe.configure({ timeout: 120_000 });

  test("runs every step of the teaching script and ends with the key check", async ({ page }) => {
    await page.goto("/learn/home-fj/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("F and J");

    // Everything before the key check: meet each key, reach for it, hints off, tell apart, mixed keys, groups.
    const steps = await completeUnit(page, /^Key check$/);
    expect(steps.map((s) => s.title)).toEqual(SCRIPT);
    expect(steps[0].asked).toEqual(["press"]);
    expect(steps.filter((s) => s.asked.includes("meet")).map((s) => s.title)).toEqual(["Meet F", "Meet J"]);
    for (const step of steps.slice(2).filter((s) => !s.title.startsWith("Meet"))) expect(step.asked, step.title).toEqual(["type"]);

    // The key check, by hand. It is the last step.
    await expect(page.getByText("Step 12 of 12")).toBeVisible();
    const main = page.locator("main");
    const board = page.getByRole("group", { name: "Keyboard with no letters. Pick the key." });
    const hands = page.getByRole("group", { name: "Hands" });
    const feedback = main.locator("p[aria-live='polite']");

    for (const [name, code, finger] of [
      ["F", "KeyF", "left index finger"],
      ["J", "KeyJ", "right index finger"],
    ]) {
      // 1. Find it on a keyboard with no letters.
      await expect(main.getByText(`Click where ${name} is`)).toBeVisible();
      // Apart from a hint for screen readers, the keyboard has no text on it at all.
      expect((await board.innerText()).trim(), "the keyboard shows no letters").toBe("Use the arrow keys to move between keys.");
      await board.locator(`button[data-code="${code}"]`).click();
      await expect(feedback).toHaveText(`Yes, that is ${name}.`);

      // 2. Pick its finger on the hands.
      await expect(main.getByText(new RegExp(`Which finger presses\\s*${name}\\s*\\?`))).toBeVisible();
      await hands.getByRole("button", { name: finger, exact: true }).click();
      await expect(feedback).toHaveText("Yes, that finger.");
    }

    // 3. Type with no hints: no keyboard picture and no hands.
    await expect(typingArea(page)).toBeVisible();
    await expect(main.locator("[data-code]")).toHaveCount(0);
    await expect(main.locator("[data-finger]")).toHaveCount(0);
    const text = await pendingText(page);
    expect(text).toMatch(/^[fj ]+$/);
    expect(await typeShownText(page)).toBe(text);

    await expect(main.getByText("Key check passed")).toBeVisible();
    await expect(main.getByText("Every key found, with the right finger.")).toBeVisible();
    await expect(main.getByText("Typing with no hints: 100% accurate.")).toBeVisible();
    await nextStep(page);

    // The unit now counts as learned, with full stars and a first tick towards each key's lights.
    const result = unitResult(page);
    await expect(result.getByRole("heading", { name: "Unit learned" })).toBeVisible();
    await expect(result.getByRole("img", { name: "3 of 3 stars" })).toBeVisible();
    await expect(result.getByText("100%")).toBeVisible();
    const lights = result.getByRole("listitem");
    await expect(lights).toHaveCount(2);
    for (const light of await lights.all()) {
      await expect(light).toContainText("not lit yet, 1 of 3 days");
      await expect(light).toContainText("not lit yet, 1 of 2 days");
    }
    await expect(result.getByRole("link", { name: "Continue to D and K" })).toHaveAttribute("href", "/learn/home-dk/");
  });

  test("with hints off, the keyboard picture comes back only after a mistake", async ({ page }) => {
    await page.goto("/learn/home-fj/");
    const main = page.locator("main");
    const keyboard = main.locator("[data-code='KeyF']");

    // While the key is being met and reached for, the picture shows where it is.
    await completeUnit(page, /^Press F$/);
    await expect(typingArea(page)).toBeVisible();
    await expect(keyboard).toBeVisible();
    await completeStep(page);
    await nextStep(page);

    // "F without hints": the text is there, the picture is not.
    await expect(page.getByRole("heading", { level: 2, name: "F without hints" })).toBeVisible();
    await expect(typingArea(page)).toBeVisible();
    await expect(keyboard).toHaveCount(0);
    const text = await pendingText(page);
    await typingArea(page).locator("textarea").focus();
    await typeString(page, text.slice(0, 4));
    await expect(keyboard).toHaveCount(0);

    // A wrong key is refused (the caret stays put) and brings the picture back for this one key.
    await page.keyboard.press("KeyG");
    await expect(keyboard).toBeVisible();
    expect(await pendingText(page)).toBe(text.slice(4));

    // The right key hides it again.
    await typeString(page, text.slice(4, 6));
    await expect(keyboard).toHaveCount(0);
    expect(await pendingText(page)).toBe(text.slice(6));
  });

  test("a wrong answer in the key check keeps the unit from counting as learned", async ({ page }) => {
    await page.goto("/learn/home-fj/");
    await completeUnit(page, /^Key check$/);

    // Click G where F was asked for.
    const main = page.locator("main");
    await expect(main.getByText("Click where F is")).toBeVisible();
    await page.locator('main button[data-code="KeyG"]').click();
    await expect(main.locator("p[aria-live='polite']")).toContainText("Not quite. F is here");

    // The rest goes well, but the page says F needs another look and offers a second go.
    await expect(async () => {
      await completeStep(page);
    }).rejects.toThrow(/F needs another look/);
    await main.getByRole("button", { name: "Carry on" }).click();
    await typeShownText(page);
    await expect(main.getByText("Not passed yet")).toBeVisible();
    await expect(main.getByText("To look at again: F.")).toBeVisible();

    await nextStep(page);
    await expect(unitResult(page).getByRole("heading", { name: "Not learned yet" })).toBeVisible();
    await expect(unitResult(page).getByText("A unit counts as learned once you pass its key check.")).toBeVisible();

    await page.goto("/learn/");
    await expect(page.getByText(/^0 of 81\s+units learned$/)).toBeVisible();
    await expect(unitCard(page, "home-fj").getByText("Learned")).toHaveCount(0);
  });

  test("a learned unit shows as learned on the course page, and still does after a reload", async ({ page }) => {
    await page.goto("/learn/");
    await expect(page.getByText(/^0 of 81\s+units learned$/)).toBeVisible();
    await expect(unitCard(page, "home-fj").getByText("Learned")).toHaveCount(0);

    await learnUnit(page, "home-fj");
    await unitResult(page).getByRole("link", { name: "Back to the course" }).click();
    await expect(page).toHaveURL(/\/learn\/$/);

    const check = async () => {
      const card = unitCard(page, "home-fj");
      await expect(card.getByText("Learned")).toBeAttached();
      await expect(card.getByRole("img", { name: "3 of 3 stars" })).toBeVisible();
      await expect(page.getByText(/^1 of 81\s+units learned$/)).toBeVisible();
      await expect(page.locator("section[aria-labelledby='stage-home']").getByText("1/7")).toBeVisible();
      // No other unit was touched.
      await expect(unitCard(page, "home-dk").getByText("Learned")).toHaveCount(0);
    };
    await check();
    await page.reload();
    await check();
  });

  test("its keys appear on the mastery map", async ({ page }) => {
    // Scoped to the page's own section: while the page loads, the prerendered HTML briefly holds a
    // second, hidden copy of the map outside it.
    const map = page.locator("#mastery section[aria-label='Mastery map']");
    const attention = map.locator("section").filter({ has: page.getByRole("heading", { name: "Needs attention" }) });

    // Before the unit, no key has been taught.
    await page.goto("/stats/");
    await expect(map.getByText("of 94 characters learned")).toBeVisible();
    await expect(attention.getByText("Nothing here yet. Keys show up once the course has taught them.")).toBeVisible();
    await map.locator('button[data-code="KeyF"]').click();
    await expect(map.getByText("Not taught yet")).toBeVisible();

    await learnUnit(page, "home-fj");
    await page.goto("/stats/");

    // F and J are now on the map as keys being learned, each still short of its three lights.
    for (const light of ["Place", "Finger", "Fluency"]) {
      const group = attention.getByRole("listitem").filter({ hasText: new RegExp(`${light}\\s*missing on\\s*2\\s*keys`) });
      await expect(group.getByRole("button", { name: /^F\. Still to light/ })).toBeVisible();
      await expect(group.getByRole("button", { name: /^J\. Still to light/ })).toBeVisible();
    }

    for (const [code, name, finger] of [
      ["KeyF", "F", "left index finger"],
      ["KeyJ", "J", "right index finger"],
    ]) {
      await map.locator(`button[data-code="${code}"]`).click();
      await expect(map.getByText(`${name} · ${finger}`)).toBeVisible();
      await expect(map.getByText("Learning", { exact: true })).toBeVisible();
      // The key check found it on the blank keyboard and named its finger: one day towards each light.
      await expect(map.getByText("Place: found 1 day, 2 more to go. Come back tomorrow.")).toBeVisible();
      await expect(map.getByText("Finger: right on 1 day, one more to go. Come back tomorrow.")).toBeVisible();
      await expect(map.getByText("Review: due tomorrow.")).toBeVisible();
    }

    // A key from a later unit is still untaught.
    await map.locator('button[data-code="KeyD"]').click();
    await expect(map.getByText("Not taught yet")).toBeVisible();
    await expect(map.getByRole("link", { name: "D and K" })).toBeVisible();
  });
});
