import { test, type Page } from "@playwright/test";
import { expect } from "./helpers";

const box = (page: Page) => page.getByRole("combobox", { name: "Search commands" });
const results = (page: Page) => page.getByRole("listbox", { name: "Commands" }).getByRole("option");

/** Opens the box with Esc, once the page listens for it. */
async function open(page: Page) {
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(box(page)).toBeFocused({ timeout: 1000 });
  }).toPass();
}

/** A dev server builds a page when it is first asked for, so a page may take a while. */
const PAGE = { timeout: 30_000 };

/** Types into the box, waits for this result to be the first, and presses Enter. */
async function choose(page: Page, words: string, title: string) {
  await open(page);
  await page.keyboard.type(words);
  await expect(results(page).first()).toContainText(title);
  await page.keyboard.press("Enter");
  await expect(box(page)).toBeHidden();
}

test.describe("The search box", () => {
  test("finds single pages by the words people use", async ({ page }) => {
    await page.goto("/privacy/");
    await choose(page, "numpad", "Number pad");
    await expect(page).toHaveURL(/\/practice\/numpad\/$/, PAGE);
    await choose(page, "wpm", "How your scores are calculated");
    await expect(page).toHaveURL(/\/guide\/scores\/$/, PAGE);
    await choose(page, "how do I exit vim", "How to get out of Vim");
    await expect(page).toHaveURL(/\/vim\/exit\/$/, PAGE);
  });

  test("goes to a stage of the course and to a row of the settings, and shows it", async ({ page }) => {
    await page.goto("/privacy/");
    await choose(page, "bottom row", "Bottom row");
    await expect(page).toHaveURL(/\/learn\/#stage-bottom$/, PAGE);
    await expect(page.locator("#stage-bottom")).toBeInViewport();
    await choose(page, "sync", "Sync your devices");
    await expect(page).toHaveURL(/\/settings\/#setting-sync-label$/, PAGE);
    await expect(page.getByText("Sync your devices", { exact: true })).toBeInViewport();
  });

  test("goes from one Vim command to another on the same page", async ({ page }) => {
    await page.goto("/privacy/");
    await choose(page, "macro", "Record your keys");
    await expect(page.locator("#command-record button").first()).toHaveAttribute("aria-expanded", "true");
    await choose(page, "undo", "Undo");
    await expect(page).toHaveURL(/#command-undo$/, PAGE);
    await expect(page.locator("#command-undo button").first()).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#command-undo")).toBeInViewport();
  });

  test("shows the menu and no lessons before anything is typed", async ({ page }) => {
    await page.goto("/privacy/");
    await open(page);
    await expect(results(page).first()).toContainText("Test");
    await expect(results(page).filter({ hasText: "Unit 6" })).toHaveCount(0);
    await page.keyboard.type("zzzz");
    await expect(page.getByRole("dialog")).toContainText("Nothing matches “zzzz”. Try a shorter word.");
  });
});

test.describe("The practice pages, as they are sent", () => {
  test.use({ javaScriptEnabled: false });

  test("the hub links to every mode in a closed list, and a mode says what it is", async ({ page }) => {
    await page.goto("/practice/");
    const list = page.locator("details", { hasText: "All practice modes" });
    await expect(list).not.toHaveAttribute("open");
    await expect(list.locator("a")).toHaveCount(33);
    await expect(page.locator("main li").filter({ hasText: "Next lesson" }).getByRole("link")).toHaveCount(1);
    await expect(page.locator('details a[href="/practice/numpad/"]')).toHaveText("Number pad");

    await page.goto("/practice/numpad/");
    await expect(page).toHaveTitle("Number pad typing practice · Typid");
    await expect(page.getByRole("heading", { name: "Who it is for, and how to use it" })).toBeVisible();
  });
});
