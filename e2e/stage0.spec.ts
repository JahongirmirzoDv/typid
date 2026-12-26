import { test } from "@playwright/test";
import { expect, completeStep, completeUnit, unitCard, unitResult } from "./helpers";

/** The five units of stage 0, in course order. */
const STAGE_0 = [
  { slug: "keyboard-tour", title: "Keyboard tour" },
  { slug: "keyboard-home-position", title: "Home position and bumps" },
  { slug: "keyboard-fingers", title: "Fingers and colour zones" },
  { slug: "keyboard-space-enter-backspace", title: "Space, Enter and Backspace" },
  { slug: "keyboard-posture", title: "Posture and eyes on screen" },
];

test.describe("Stage 0: Know your keyboard", () => {
  test("a new visitor is led from the test page to the first unit", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /New to touch typing\? Start learning/ }).click();
    await expect(page).toHaveURL(/\/learn\/$/);

    // Nothing is learned yet, and the course points at its first unit.
    await expect(page.getByText("Start here")).toBeVisible();
    await expect(page.getByText(/^0 of 81\s+units learned$/)).toBeVisible();
    await page.getByRole("link", { name: "Start learning" }).click();

    await expect(page).toHaveURL(/\/learn\/keyboard-tour\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Keyboard tour");
    await expect(page.getByText("Step 1 of 14")).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Welcome" })).toBeVisible();
  });

  test("a new learner completes all five units, one after another", async ({ page }) => {
    test.setTimeout(240_000);

    // Someone who has never been here says they are new to typing, and is sent to lesson 1.
    await page.goto("/start/");
    await page.getByRole("button", { name: /I am new to touch typing/ }).click();
    await expect(page.getByRole("heading", { name: "Welcome to Typid" })).toBeVisible();
    await expect(page.getByText("First up: Keyboard tour, about 5 minutes.")).toBeVisible();
    await page.getByRole("link", { name: /^Start lesson 1/ }).click();

    /** How many steps of each kind the whole stage asked for. */
    const rounds = { place: 0, finger: 0 };

    for (const [i, unit] of STAGE_0.entries()) {
      await expect(page).toHaveURL(new RegExp(`/learn/${unit.slug}/$`));
      await expect(page.getByRole("heading", { level: 1 })).toContainText(unit.title);

      const steps = await completeUnit(page);
      const asked = new Set(steps.flatMap((step) => step.asked));
      // Stage 0 is untimed and unscored: keys to press and blank-keyboard rounds, but nothing to type out.
      expect(asked.has("press"), `${unit.title} has keys to press`).toBe(true);
      expect(asked.has("type"), `${unit.title} has no typing`).toBe(false);
      rounds.place += steps.filter((step) => step.asked.includes("place")).length;
      rounds.finger += steps.filter((step) => step.asked.includes("finger")).length;

      const result = unitResult(page);
      await expect(result.getByRole("heading", { name: "Unit learned" })).toBeVisible();

      const next = STAGE_0[i + 1];
      const forward = result.getByRole("link", { name: `Continue to ${next ? next.title : "F and J"}` });
      await expect(forward).toBeVisible();
      if (next) await forward.click();
    }

    // The stage is passed by placing the home keys on a blank keyboard, and naming their fingers, at least twice.
    expect(rounds.place).toBeGreaterThanOrEqual(2);
    expect(rounds.finger).toBeGreaterThanOrEqual(2);

    // The course page shows the whole stage as learned. Its main button leads to today's session, and the
    // next unit, the first keys, is beside it.
    await unitResult(page).getByRole("link", { name: "Back to the course" }).click();
    await expect(page).toHaveURL(/\/learn\/$/);
    await expect(page.getByText(/^5 of 81\s+units learned$/)).toBeVisible();
    const stage = page.locator("section[aria-labelledby='stage-keyboard']");
    await expect(stage.getByText("5/5")).toBeVisible();
    for (const unit of STAGE_0) await expect(unitCard(page, unit.slug).getByText("Learned")).toBeAttached();
    await expect(page.getByRole("link", { name: "Continue today's session" })).toHaveAttribute("href", "/today/");
    await expect(page.getByRole("link", { name: "Open unit 6" })).toHaveAttribute("href", "/learn/home-fj/");

    // It is still learned after a reload.
    await page.reload();
    await expect(stage.getByText("5/5")).toBeVisible();
    await expect(page.locator("section[aria-labelledby='stage-home']").getByText("0/7")).toBeVisible();

    // The daily session now offers the first two keys.
    await page.goto("/today/");
    const newKeys = page.getByRole("list", { name: "Parts of today's session" }).getByRole("listitem").filter({ hasText: "New keys" });
    await expect(newKeys).toContainText("F and J");
  });

  test("a unit can be worked through from the keyboard alone: Enter or Space goes on", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/learn/keyboard-space-enter-backspace/");

    for (let step = 1; step <= 10; step++) {
      await expect(page.getByText(`Step ${step} of 10`)).toBeVisible();
      // Reading steps are done as they are; the others light up keys to press, Space and Enter among them.
      await completeStep(page);
      await expect(page.getByText("Press Enter or Space to go on")).toBeVisible();
      // A key still on its way down when a step ends must not skip ahead, so the page waits half a second.
      await page.waitForTimeout(600);
      await page.keyboard.press(step % 2 === 1 ? "Enter" : "Space");
    }

    await expect(unitResult(page).getByRole("heading", { name: "Unit learned" })).toBeVisible();
    await expect(unitResult(page).getByRole("img", { name: "3 of 3 stars" })).toBeVisible();
  });

  // The blank-keyboard rounds of stage 0 save each home key the learner finds. The daily session only
  // reviews keys that a learned unit has taught to type (src/features/today/review.ts), so straight
  // after the tour it must not open with unhinted drills such as "ffff fffff fff".
  test("after the keyboard tour, nothing is due for review the same day", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/learn/keyboard-tour/");
    await completeUnit(page);
    await expect(unitResult(page).getByRole("heading", { name: "Unit learned" })).toBeVisible();

    await page.goto("/today/");
    const parts = page.getByRole("list", { name: "Parts of today's session" });
    await expect(parts.getByRole("listitem").first()).toContainText("Home position and bumps");
    await expect(parts.getByText("Reviews")).toHaveCount(0);
  });
});
