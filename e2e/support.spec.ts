import { test } from "@playwright/test";
import { expect } from "./helpers";

test("the foot of a page leads to the page about helping, which asks nothing of other sites", async ({ page, baseURL }) => {
  const others: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(baseURL!) && r.url().startsWith("http")) others.push(r.url());
  });
  await page.goto("/learn/");
  await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Support Typid" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Support Typid" })).toBeVisible();
  await expect(page.getByRole("link", { name: "page for teachers" })).toHaveAttribute("href", "/teacher/");
  // Whatever the owner has set up: every link that leaves the site opens beside it, and gives nothing away.
  for (const link of await page.getByRole("main").locator('a[href^="http"]').all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noreferrer noopener");
  }
  await page.waitForLoadState("networkidle");
  expect(others).toEqual([]);
});

test("the search box finds it by the words people have for it", async ({ page }) => {
  await page.goto("/learn/");
  await page.keyboard.press("ControlOrMeta+Shift+P");
  await page.getByRole("combobox").fill("donate");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/support\/$/);
});
