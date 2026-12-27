import { test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { expect, pendingText, typeShownText, typeString, typingArea } from "./helpers";

/** Notes the address of every request a browser makes, whichever page makes it. */
function requestsOf(context: BrowserContext): string[] {
  const urls: string[] = [];
  context.on("request", (request) => urls.push(request.url()));
  return urls;
}

/** The requests that went anywhere but to the site itself. */
function outside(urls: readonly string[], site: string): string[] {
  return urls.filter((url) => /^(https?|wss?):/.test(url) && new URL(url).host !== new URL(site).host);
}

/** Chooses the ten-word test on the home page. */
async function chooseTenWords(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "words", exact: true }).click();
  await page.getByRole("radiogroup", { name: "Words" }).getByRole("radio", { name: "10", exact: true }).click();
  await expect(typingArea(page).locator(".ty-word")).toHaveCount(10);
}

/** Takes a ten-word test, one key every 40 ms or so. Returns what was typed and the speed and accuracy it showed. */
async function takeTest(page: Page): Promise<{ text: string; wpm: number }> {
  await chooseTenWords(page);
  const text = await typeShownText(page, { delay: 40 });
  const heading = page.getByRole("heading", { name: /^Your result:/ });
  await expect(heading).toBeVisible();
  const wpm = Number(/(\d+) words per minute/.exec((await heading.textContent()) ?? "")?.[1]);
  return { text, wpm };
}

/** Opens the challenge dialog from the result screen. */
async function openDialog(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  const dialog = page.getByRole("dialog", { name: "Challenge a friend" });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("Challenge a friend", () => {
  test("a friend opens the link, races on the same text and sees who won", async ({ page, context, browser }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const requests = requestsOf(context);
    const { text, wpm } = await takeTest(page);

    // The link, with a name in it.
    const dialog = await openDialog(page);
    await dialog.getByRole("textbox", { name: "Your name, if you like" }).fill("Sam");
    const link = await dialog.getByRole("textbox", { name: "The link" }).inputValue();
    expect(link.length).toBeLessThan(600);
    await dialog.getByRole("button", { name: "Copy the link" }).click();
    await expect(dialog.getByText("Copied. Paste it in a message to your friend.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    // The friend's own browser, with nothing saved in it.
    const friends = await browser.newContext();
    const friendsRequests = requestsOf(friends);
    const friend = await friends.newPage();
    await friend.goto(link);
    await expect(friend.getByRole("heading", { level: 1 })).toHaveText(`Sam typed ${wpm} WPM with 100% accuracy. Can you beat it?`);
    await expect(typingArea(friend).locator(".ty-word")).toHaveCount(10);
    expect(await pendingText(friend)).toBe(text);

    // Several times slower than Sam, so Sam is done first and wins.
    const sam = friend.getByRole("progressbar", { name: "Sam" });
    await expect(sam).toHaveAttribute("aria-valuenow", "0");
    await typeString(friend, text.slice(0, 5), { delay: 160 });
    await expect(sam).not.toHaveAttribute("aria-valuenow", "0");
    await typeString(friend, text.slice(5), { delay: 160 });
    await expect(friend.getByRole("heading", { level: 1 })).toHaveText("Sam wins this one.");
    const sides = friend.locator("[data-side]");
    await expect(sides).toHaveCount(2);
    await expect(sides.first()).toContainText("You");
    await expect(sides.last()).toContainText("Sam");
    await expect(sides.last()).toContainText(String(wpm));

    // The same text again, and the friend's own run as a challenge in return.
    await friend.getByRole("button", { name: "Send it back" }).click();
    const back = await friend.getByRole("dialog").getByRole("textbox", { name: "The link" }).inputValue();
    expect(back).not.toBe(link);
    await friend.keyboard.press("Escape");
    await friend.getByRole("button", { name: "Try again" }).click();
    await expect(typingArea(friend)).toBeVisible();
    expect(await pendingText(friend)).toBe(text);

    // Back in the first browser: the friend's challenge replaces the page there.
    await page.goto(back);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^A friend typed \d+ WPM with 100% accuracy\. Can you beat it\?$/);
    expect(await pendingText(page)).toBe(text);

    // The race is in the friend's history as a ten-word test, and their own test is still the one they had.
    await friend.goto("/stats/");
    const row = friend.locator("#history tbody tr");
    await expect(row).toHaveCount(1);
    await expect(row.locator("td").nth(1)).toHaveText("Test");
    await expect(row.locator("td").nth(2)).toHaveText("words 10");
    await friend.goto("/");
    await expect(friend.getByRole("radiogroup", { name: "Mode" }).getByRole("radio", { name: "time", exact: true })).toBeChecked();

    // Everything stayed on the site, and the part of the link after the # was never asked for.
    const code = new URL(link).hash.slice(1);
    for (const urls of [requests, friendsRequests]) {
      expect(urls.length).toBeGreaterThan(0);
      expect(outside(urls, link)).toEqual([]);
      expect(urls.filter((url) => url.includes(code))).toEqual([]);
    }
    await friends.close();
  });

  test("a damaged link says so, and a good one opened in the same tab still works", async ({ page }) => {
    const { wpm } = await takeTest(page);
    const link = await (await openDialog(page)).getByRole("textbox", { name: "The link" }).inputValue();

    await page.goto(link.slice(0, -10));
    await expect(page.getByText("This link is broken. Ask your friend to send it again.")).toBeVisible();
    await expect(typingArea(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Take a test" })).toBeVisible();

    // Only the part after the # changes, so the page is not loaded again.
    await page.evaluate((hash) => (window.location.hash = hash), new URL(link).hash);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`A friend typed ${wpm} WPM with 100% accuracy. Can you beat it?`);
    await expect(typingArea(page).locator(".ty-word")).toHaveCount(10);

    // A link inside the site to the page itself, as the site's own links change the address.
    await page.evaluate(() => window.history.pushState(null, "", "/challenge/"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Typing challenge");
  });

  test("Skip to content goes to the content and leaves the page as it is", async ({ page }) => {
    const skip = page.getByRole("link", { name: "Skip to content" });

    // Without a link: the first Tab finds it, and the next one after it is already in the content.
    await page.goto("/challenge/");
    await expect(page.locator("main ol > li")).toHaveCount(3);
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Take a test" })).toBeFocused();
    await expect(page.locator("main ol > li")).toHaveCount(3);
    await expect(page.getByText("This link is broken.")).toHaveCount(0);

    // During a race.
    const { text } = await takeTest(page);
    const link = await (await openDialog(page)).getByRole("textbox", { name: "The link" }).inputValue();
    await page.goto(link);
    const title = page.getByRole("heading", { level: 1, name: /^A friend typed / });
    await expect(title).toBeVisible();
    await typeString(page, text.slice(0, 3));
    const left = await pendingText(page);
    expect(left.length).toBeLessThan(text.length);
    await skip.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(link);
    await expect(title).toBeVisible();
    expect(await pendingText(page)).toBe(left);

    // The challenge is still in the address, so loading the page again finds it.
    await page.reload();
    await expect(title).toBeVisible();

    // On the result.
    expect(await typeShownText(page, { delay: 40 })).toBe(text);
    await expect(page.locator("[data-side]")).toHaveCount(2);
    await skip.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(link);
    await expect(page.locator("[data-side]")).toHaveCount(2);
  });

  test("on a small phone the dialog has a Close button and a long name stays on the screen", async ({ page }) => {
    await takeTest(page);
    await page.setViewportSize({ width: 320, height: 640 });
    const dialog = await openDialog(page);
    await dialog.getByRole("textbox", { name: "Your name, if you like" }).fill("W".repeat(20));
    const link = await dialog.getByRole("textbox", { name: "The link" }).inputValue();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Challenge a friend" })).toBeFocused();

    const width = () => page.evaluate(() => document.documentElement.scrollWidth);
    await page.goto(link);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^W{20} typed /);
    expect(await width()).toBe(320);
    // Slower than the challenger, whose name is then in the title of the result too.
    await typeShownText(page, { delay: 160 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^W{20} wins this one\.$/);
    expect(await width()).toBe(320);
  });

  test("the page without a link explains how it works", async ({ page }) => {
    await page.goto("/challenge/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Typing challenge");
    await expect(page.locator("main ol > li")).toHaveCount(3);
    await page.getByRole("link", { name: "Take a test" }).click();
    await expect(typingArea(page)).toBeVisible();
  });
});
