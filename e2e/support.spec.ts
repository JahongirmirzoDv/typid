import { test } from "@playwright/test";
import { expect } from "./helpers";

for (const [device, viewport] of [["laptop", { width: 1280, height: 720 }], ["phone", { width: 375, height: 667 }]] as const) {
  test(`the main page shows the way to give a tip on a ${device}, and hides it while somebody types`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/support/");
    // A copy of Typid without a page for tips says nothing about them.
    const tips = await page.getByRole("heading", { name: "Give a tip" }).count();
    await page.goto("/");
    const tip = page.getByRole("main").getByRole("link", { name: /tip/i });
    await expect(tip).toHaveCount(tips);
    if (tips === 0) return;

    await expect(tip).toBeInViewport({ ratio: 1 });
    await page.locator(".ty textarea").first().press("a");
    await expect(tip).toHaveCSS("opacity", "0");

    await page.reload();
    await tip.click();
    await expect(page).toHaveURL(/\/support\/$/);
  });
}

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
