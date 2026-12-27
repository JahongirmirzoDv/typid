import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { expect, typeString, typingArea } from "./helpers";

/** Width and height from a PNG file's header. */
function pngSize(file: string): [number, number] {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

test.describe("Sharing", () => {
  test("a finished test can be saved as a picture where there is no share sheet", async ({ page, baseURL }, testInfo) => {
    // Chromium on a desktop may have a share sheet of its own, which a test cannot press.
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: undefined });
    });
    const outside: string[] = [];
    page.on("request", (request) => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(baseURL!).origin) outside.push(request.url());
    });

    await page.goto("/");
    await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "words", exact: true }).click();
    await page.getByRole("radiogroup", { name: "Words" }).getByRole("radio", { name: "10", exact: true }).click();
    const text = (await typingArea(page).locator(".ty-word").allTextContents()).join(" ");
    await typingArea(page).locator("textarea").focus();
    await typeString(page, text, { delay: 20 });

    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Share this result as a picture" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/^typid-\d+-wpm\.png$/);
    const file = testInfo.outputPath("result.png");
    await download.saveAs(file);
    expect(pngSize(file)).toEqual([1200, 630]);
    await expect(page.getByText("Your result is saved as a picture. Look in your downloads.")).toBeVisible();
    expect(outside).toEqual([]);
  });

  test("a link to the site carries a preview picture that is really there", async ({ page, request }) => {
    for (const path of ["/", "/learn/home-fj/", "/guide/posture/"]) {
      await page.goto(path);
      const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`).first();
      await expect(meta("og:title")).toHaveAttribute("content", await page.title());
      await expect(meta("twitter:card")).toHaveAttribute("content", "summary_large_image");
      const picture = new URL((await meta("og:image").getAttribute("content"))!);
      const answer = await request.get(picture.pathname + picture.search);
      expect(answer.status()).toBe(200);
      expect(answer.headers()["content-type"]).toContain("image/png");
    }
  });
});
