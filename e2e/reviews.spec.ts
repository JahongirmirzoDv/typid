import { test, type Page } from "@playwright/test";
import { expect, completeStep, learnUnit, readStep } from "./helpers";

// One fixed clock and time zone, so "two days later" means the same on every machine.
test.use({ timezoneId: "UTC" });
const MONDAY_MORNING = new Date("2026-03-02T09:00:00Z");

/** The list of parts on the first screen of the daily session. */
function parts(page: Page) {
  return page.getByRole("list", { name: "Parts of today's session" });
}

/** Opens the daily session as it is at the page's current time. */
async function openToday(page: Page): Promise<void> {
  await page.goto("/today/");
  await expect(parts(page)).toBeVisible();
}

test.describe("Timed reviews", () => {
  // Each test first learns a whole unit, then goes through a review round.
  test.describe.configure({ timeout: 180_000 });

  test("keys from a finished unit are due in the daily session two days later", async ({ page }) => {
    await page.clock.install({ time: MONDAY_MORNING });
    await learnUnit(page, "home-fj");

    // The same day there is nothing to review: the keys were only just learned.
    await openToday(page);
    await expect(parts(page).getByText("Reviews")).toHaveCount(0);

    // Two days later both keys are due, and the review comes first.
    await page.clock.fastForward("48:00:00");
    await openToday(page);
    const first = parts(page).getByRole("listitem").first();
    await expect(first).toContainText("Reviews");
    await expect(first).toContainText("2 keys due");
    await expect(first).toHaveAttribute("aria-current", "step");

    // The review asks for each key on a blank keyboard, its finger, then a short drill with no hints.
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByText("Key 1 of 2")).toBeVisible();
    await expect(page.locator("main").getByText("Click where F is")).toBeVisible();
    const done = page.getByText("Reviews: done");
    const asked = await completeStep(page, () => done.isVisible());
    expect(asked).toEqual(["place", "finger", "type", "place", "finger", "type"]);

    const result = page.getByRole("region", { name: "Reviews: result" });
    await expect(result.getByText("2/2")).toBeVisible();
    await expect(result.getByText("Every key remembered. They will come back after a longer gap.")).toBeVisible();

    // Reviewed keys are not due again the next day; the gap has grown to two days.
    await page.clock.fastForward("24:00:00");
    await openToday(page);
    await expect(parts(page).getByText("Reviews")).toHaveCount(0);
    await page.clock.fastForward("24:00:00");
    await openToday(page);
    await expect(parts(page).getByRole("listitem").first()).toContainText("2 keys due");
  });

  test("a key missed in its review comes back the next day", async ({ page }) => {
    await page.clock.install({ time: MONDAY_MORNING });
    await learnUnit(page, "home-fj");

    await page.clock.fastForward("48:00:00");
    await openToday(page);
    await page.getByRole("button", { name: "Start" }).click();

    // Miss F on the blank keyboard: G is clicked instead.
    const main = page.locator("main");
    await expect(main.getByText("Click where F is")).toBeVisible();
    await main.locator('button[data-code="KeyG"]').click();
    await expect(main.getByText(/^Not quite\. F is here/)).toBeVisible();

    // Everything else is answered well. F is shown once more at the end of the round.
    const done = page.getByText("Reviews: done");
    await completeStep(page, () => done.isVisible());
    const result = page.getByRole("region", { name: "Reviews: result" });
    await expect(result.getByText("1/2")).toBeVisible();
    await expect(result.getByText("1 of 2 remembered. F will come back tomorrow.")).toBeVisible();

    // The next day only F is due; J waits for its longer gap.
    await page.clock.fastForward("24:00:00");
    await openToday(page);
    const first = parts(page).getByRole("listitem").first();
    await expect(first).toContainText("Reviews");
    await expect(first).toContainText("1 key due");
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.getByText("Key 1 of 1")).toBeVisible();
    await expect(main.getByText("Click where F is")).toBeVisible();
    expect(await readStep(page)).toMatchObject({ kind: "place", key: "F" });
  });
});
