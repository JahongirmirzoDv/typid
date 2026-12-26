import { test, type Page } from "@playwright/test";
import { expect, pageBackground, pageLook, themeCards, themeColours, typingArea } from "./helpers";

function palette(page: Page) {
  return page.getByRole("dialog", { name: "Command palette" });
}

/** Opens the test page and waits until it is ready to take keys. */
async function openTestPage(page: Page): Promise<void> {
  await page.goto("/");
  await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
  await expect(typingArea(page).locator("textarea")).toBeFocused();
}

test.describe("Themes and the command palette", () => {
  test("changing the theme in settings changes the page colours and survives a reload", async ({ page }) => {
    await page.goto("/settings/");
    const themes = themeCards(page);
    await expect(themes.getByRole("radio")).toHaveCount(12);

    // A new visitor gets Ember, a dark theme, and the page is painted in the colours on its card.
    await expect(themes.getByRole("radio", { name: "Ember" })).toBeChecked();
    const ember = await themeColours(page, "Ember");
    const paper = await themeColours(page, "Paper");
    expect(paper).not.toEqual(ember);
    expect(await pageLook(page)).toEqual({ ...ember, scheme: "dark" });

    await themes.getByRole("radio", { name: "Paper" }).click();
    await expect(themes.getByRole("radio", { name: "Paper" })).toBeChecked();
    await expect(themes.getByRole("radio", { name: "Ember" })).not.toBeChecked();
    // Take the pointer off the cards: pointing at one only tries it on.
    await page.mouse.move(2, 2);
    await expect.poll(() => pageLook(page)).toEqual({ ...paper, scheme: "light" });

    // After a reload the new colours are there as soon as the page is drawn, and stay once it is running.
    await page.reload({ waitUntil: "domcontentloaded" });
    expect(await pageLook(page)).toEqual({ ...paper, scheme: "light" });
    await expect(themes.getByRole("radio", { name: "Paper" })).toBeChecked();
    expect(await pageLook(page)).toEqual({ ...paper, scheme: "light" });

    // Every page uses them, not only the settings page.
    await page.goto("/learn/");
    await expect(page.getByRole("link", { name: "Start learning" })).toBeVisible();
    expect(await pageLook(page)).toEqual({ ...paper, scheme: "light" });
  });

  test("the command palette opens with Escape and switches the theme", async ({ page }) => {
    await openTestPage(page);
    const before = await pageBackground(page);

    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeVisible();
    const search = palette(page).getByRole("combobox", { name: "Search commands" });
    await expect(search).toBeFocused();

    // Searching for a theme selects it, and selecting it already tries it on.
    await search.fill("midnight");
    const option = palette(page).getByRole("option", { name: /Midnight/ });
    await expect(option).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => pageBackground(page)).not.toBe(before);

    // Enter keeps it and closes the palette; the keyboard goes back to the test.
    await page.keyboard.press("Enter");
    await expect(palette(page)).toBeHidden();
    await expect(typingArea(page).locator("textarea")).toBeFocused();
    const after = await pageBackground(page);
    expect(after).not.toBe(before);
    // Nothing typed into the palette reached the test behind it.
    await expect(typingArea(page)).toHaveAttribute("data-state", "idle");
    await expect(typingArea(page).locator(".ty-correct, .ty-incorrect, .ty-extra")).toHaveCount(0);

    // It is saved: the settings page shows Midnight chosen and is painted in its colours, also after a reload.
    await page.goto("/settings/");
    await expect(themeCards(page).getByRole("radio", { name: "Midnight" })).toBeChecked();
    expect((await themeColours(page, "Midnight")).background).toBe(after);
    expect(await pageBackground(page)).toBe(after);
    await page.reload();
    await expect(themeCards(page).getByRole("radio", { name: "Midnight" })).toBeChecked();
    expect(await pageBackground(page)).toBe(after);
  });

  test("closing the palette with Escape keeps the theme that was in use", async ({ page }) => {
    await openTestPage(page);
    const before = await pageBackground(page);
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeVisible();

    // Paper is only tried on while it is selected.
    await palette(page).getByRole("combobox").fill("paper");
    await expect(palette(page).getByRole("option", { name: /Paper/ })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => pageBackground(page)).not.toBe(before);

    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await expect.poll(() => pageBackground(page)).toBe(before);

    // Escape opens it again, with an empty search and every command listed.
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeVisible();
    await expect(palette(page).getByRole("combobox")).toHaveValue("");
    await expect(palette(page).getByRole("option", { name: /Learn/ }).first()).toBeVisible();

    // Nothing was saved: the settings page still has Ember chosen.
    await page.keyboard.press("Escape");
    await page.goto("/settings/");
    await expect(themeCards(page).getByRole("radio", { name: "Ember" })).toBeChecked();
    expect(await pageBackground(page)).toBe(before);
  });

  test("Ctrl+Shift+P opens the palette from a text field, where Escape belongs to the field", async ({ page }) => {
    await page.goto("/settings/");
    const search = page.getByRole("searchbox", { name: "Search settings" });
    await expect(themeCards(page)).toBeVisible();
    await search.fill("sound");

    // Escape clears the search box instead of opening the palette.
    await page.keyboard.press("Escape");
    await expect(search).toHaveValue("");
    await expect(palette(page)).toBeHidden();

    await page.keyboard.press("Control+Shift+P");
    await expect(palette(page)).toBeVisible();
    await expect(palette(page).getByRole("combobox", { name: "Search commands" })).toBeFocused();
    // The same shortcut closes it again.
    await page.keyboard.press("Control+Shift+P");
    await expect(palette(page)).toBeHidden();
  });

  test("the palette reaches another page", async ({ page }) => {
    await openTestPage(page);
    await page.keyboard.press("Escape");
    await palette(page).getByRole("combobox").fill("stats");
    await expect(palette(page).getByRole("option").first()).toContainText("Stats");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/stats\/$/);
    await expect(palette(page)).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: "Stats" })).toBeVisible();
  });
});
