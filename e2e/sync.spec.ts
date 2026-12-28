import { test, type Browser, type Locator, type Page } from "@playwright/test";
import { expect, typeString, typingArea } from "./helpers";

// These need the sync service, which only runs under `npm run preview` and on the published site.

/** The line in the settings that says how things stand. */
const statusLine = (page: Page) => page.locator("[data-sync-status]");

async function newDevice(browser: Browser, baseURL?: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  return context.newPage();
}

/** Takes a ten-word test and waits until it is saved. */
async function takeTest(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "words", exact: true }).click();
  await page.getByRole("radiogroup", { name: "Words" }).getByRole("radio", { name: "10", exact: true }).click();
  const text = (await typingArea(page).locator(".ty-word").allTextContents()).join(" ");
  await typingArea(page).locator("textarea").focus();
  await typeString(page, text, { delay: 15 });
  await expect(page.getByRole("button", { name: /Next test/ })).toBeVisible();
}

const results = (page: Page) => page.locator("#history tbody tr");
async function countResults(page: Page, n: number): Promise<void> {
  await page.goto("/stats/");
  await expect(results(page)).toHaveCount(n);
}

/** Turns sync on and gives the code, as a learner would copy it. */
async function turnOn(page: Page): Promise<string> {
  await page.goto("/settings/#settings-data");
  await page.getByRole("button", { name: "Turn sync on" }).click();
  const dialog = page.getByRole("dialog", { name: "Your sync code" });
  const code = (await dialog.locator("[data-code]").textContent())!;
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Start syncing" }).click();
  await expect(statusLine(page)).toContainText("Last synced just now");
  return code;
}

/** Opens the dialog that takes a code, and enters one. */
async function enterCode(page: Page, code: string): Promise<Locator> {
  await page.goto("/settings/#settings-data");
  await page.getByRole("button", { name: "I have a code" }).click();
  const dialog = page.getByRole("dialog", { name: "Join your other device" });
  await dialog.getByRole("textbox").fill(code);
  return dialog;
}

async function join(page: Page, code: string): Promise<void> {
  const dialog = await enterCode(page, code.toLowerCase().replace(/-/g, " "));
  await dialog.getByRole("button", { name: "Join" }).click();
  await expect(page.getByText("Your devices are joined.")).toBeVisible();
  await expect(statusLine(page)).toContainText("Last synced just now");
}

async function syncNow(page: Page): Promise<void> {
  await page.goto("/settings/#settings-data");
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(statusLine(page)).toContainText("Last synced just now");
}

test.describe("Syncing two devices", () => {
  test.describe.configure({ timeout: 60_000 });

  test("both end up with everything, and a delete is carried over", async ({ browser, baseURL }) => {
    const [laptop, phone] = [await newDevice(browser, baseURL), await newDevice(browser, baseURL)];
    const sent: string[] = [];
    laptop.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/")) sent.push(`${JSON.stringify(r.headers())} ${r.postData() ?? ""}`);
    });
    await takeTest(laptop);
    await takeTest(phone);
    const code = await turnOn(laptop);
    await join(phone, code);
    await countResults(phone, 2);
    // The result that came from the laptop has its chart too.
    await expect(phone.getByRole("button", { name: /^Show the chart of the test/ })).toHaveCount(2);
    await syncNow(laptop);
    await countResults(laptop, 2);

    // What left the device cannot be read, and the code was not among it.
    expect(sent.length).toBeGreaterThan(0);
    for (const secret of [code, code.replace(/-/g, ""), "words-10", "typid-sync"]) expect(sent.join("\n")).not.toContain(secret);

    // One result is deleted on the phone.
    await phone.getByRole("button", { name: /^Delete the test/ }).first().click();
    await phone.getByRole("dialog", { name: "Delete this result?" }).getByRole("button", { name: "Delete result" }).click();
    await expect(results(phone)).toHaveCount(1);
    await syncNow(phone);
    await syncNow(laptop);
    await countResults(laptop, 1);
  });

  test("a wrong code is explained, and nothing is joined", async ({ page }) => {
    const dialog = await enterCode(page, "ABCD-1234");
    await dialog.getByRole("button", { name: "Join" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("A code has 24 letters and numbers. This one has 8.");
    await dialog.getByRole("textbox").fill("0123-4567-89AB-CDEF-GHJK-0000");
    await dialog.getByRole("button", { name: "Join" }).click();
    await expect(dialog.getByRole("alert")).toContainText("typing mistake");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(statusLine(page)).toContainText("Sync is off");
  });

  test("Cancel while the code is looked up joins nothing", async ({ browser, baseURL }) => {
    const [laptop, phone] = [await newDevice(browser, baseURL), await newDevice(browser, baseURL)];
    const code = await turnOn(laptop);
    let answered = false;
    await phone.route("**/api/sync", async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.fulfill({ response });
      answered = true;
    });
    const dialog = await enterCode(phone, code);
    await dialog.getByRole("button", { name: "Join" }).click();
    await expect(dialog.getByRole("button", { name: "Looking…" })).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect.poll(() => answered).toBe(true);
    // Time enough to join, if it were going to.
    await phone.waitForTimeout(500);
    await phone.reload();
    await expect(statusLine(phone)).toContainText("Sync is off");
  });

  test("a new code stays the same until it is used", async ({ page }) => {
    await page.goto("/settings/#settings-data");
    const dialog = page.getByRole("dialog", { name: "Your sync code" });
    const codes: (string | null)[] = [];
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "Turn sync on" }).click();
      codes.push(await dialog.locator("[data-code]").textContent());
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    }
    expect(codes[1]).toBe(codes[0]);
    await expect(statusLine(page)).toContainText("Sync is off");
  });

  test("two devices that were both turned on can still be joined", async ({ browser, baseURL }) => {
    const [laptop, phone] = [await newDevice(browser, baseURL), await newDevice(browser, baseURL)];
    await takeTest(laptop);
    await takeTest(phone);
    const code = await turnOn(laptop);
    expect(await turnOn(phone)).not.toBe(code);
    await join(phone, code);
    await countResults(phone, 2);
    await syncNow(laptop);
    await countResults(laptop, 2);
  });

  test("turning it off everywhere stops the other device too, and both keep their progress", async ({ browser, baseURL }) => {
    const [laptop, phone] = [await newDevice(browser, baseURL), await newDevice(browser, baseURL)];
    await takeTest(laptop);
    const code = await turnOn(laptop);
    await join(phone, code);
    await laptop.getByRole("button", { name: "Turn sync off" }).click();
    await laptop.getByRole("button", { name: "Turn off everywhere and delete the copy" }).click();
    await expect(statusLine(laptop)).toContainText("Sync is off");

    await phone.getByRole("button", { name: "Sync now" }).click();
    await expect(statusLine(phone)).toContainText("Sync was turned off on another device");
    for (const page of [laptop, phone]) await countResults(page, 1);
    // The learner may come to the settings much later.
    await phone.goto("/settings/#settings-data");
    await expect(statusLine(phone)).toContainText("Sync was turned off on another device");
  });

  test("runs by itself after a test, on any page", async ({ page }) => {
    // Twenty quiet seconds after the change. But this test types so fast that it can be done before the
    // code for syncing has arrived: then the next look finds the change, a minute after the last round.
    test.setTimeout(150_000);
    await turnOn(page);
    const stored = page.waitForRequest((r) => r.method() === "PUT" && new URL(r.url()).pathname === "/api/sync", { timeout: 90_000 });
    await takeTest(page);
    await stored;
    await page.goto("/settings/#settings-data");
    await expect(statusLine(page)).toContainText("Sync is on");
  });
});
