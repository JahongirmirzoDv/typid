import { devices, test, type CDPSession, type Page } from "@playwright/test";
import { expect, keyNamed, pendingText, stat, stepTitle } from "./helpers";

// A phone: a touch screen, and no mouse, trackpad or keyboard.
test.use({ ...devices["Pixel 7"], viewport: { width: 375, height: 667 } });

const LESSON = "This lesson needs a real keyboard. Open it on a computer.";
const LESSONS = "The lessons need a real keyboard. Open them on a computer.";
const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

/** Opens the third step of the first unit, which asks for a key. The two before it are read. */
async function openPressStep(page: Page): Promise<void> {
  await page.goto("/learn/keyboard-tour/");
  for (const n of [1, 2]) {
    await expect(page.getByText(`Step ${n} of 14`)).toBeVisible();
    await expect(page.getByText(LESSON)).toHaveCount(0);
    await page.getByRole("button", { name: "Next", exact: true }).tap();
  }
  await expect(page.getByText("Step 3 of 14")).toBeVisible();
}

/** What `navigator.share` was given, on a phone whose share sheet works. */
async function withShareSheet(page: Page): Promise<() => Promise<unknown>> {
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, "share", { value: async (data: unknown) => void shared.push(data) });
  });
  return () => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared);
}

test.describe("On a phone with no keyboard", () => {
  test("a beginner hears it after the first question, on the course page and in the lesson", async ({ page }) => {
    await page.goto("/start/");
    await expect(page.getByRole("heading", { name: "Where are you starting from?" })).toBeVisible();
    await expect(page.getByText(LESSONS)).toHaveCount(0);
    await page.getByRole("button", { name: "I am new to touch typing" }).tap();
    await expect(page.getByRole("heading", { name: "Welcome to Typid" })).toBeVisible();
    await expect(page.getByText(LESSONS)).toBeInViewport({ ratio: 1 });

    await page.goto("/learn/");
    await expect(page.getByText(LESSONS)).toHaveCount(1);
    await expect(page.getByText(LESSONS)).toBeInViewport({ ratio: 1 });

    // The steps that are read stay as they are; the first that asks for a key says what it needs.
    await openPressStep(page);
    await expect(page.getByText(LESSON)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Skip this step" })).toBeVisible();
  });

  test("a step that is answered by tapping stays open", async ({ page }) => {
    await page.goto("/learn/keyboard-tour/");
    for (let n = 1; n < 10; n++) {
      await expect(page.getByText(`Step ${n} of 14`)).toBeVisible();
      await page.getByRole("button", { name: /^(Next|Skip this step)$/ }).tap();
    }
    await expect(page.getByText("Step 10 of 14")).toBeVisible();
    await expect(page.getByText(LESSON)).toHaveCount(0);
    for (;;) {
      const ask = page.locator("main p", { hasText: /^Click where/ });
      const next = page.getByRole("button", { name: "Next", exact: true });
      await expect(ask.or(next)).toBeVisible();
      if (await next.isVisible()) break;
      const key = keyNamed((await ask.locator("kbd").textContent()) ?? "");
      await page.locator(`main button[data-code="${key.code}"]`).tap();
      await expect(page.getByText(/^Yes,/).or(next)).toBeVisible();
      await expect(page.getByText(/^Yes,/)).toBeHidden();
    }
    await expect(stepTitle(page)).toBeVisible();
  });

  test("the first real key puts the card away for good", async ({ page }) => {
    await openPressStep(page);
    await expect(page.getByText(LESSON)).toBeVisible();
    await page.keyboard.press("KeyF");
    await expect(page.getByText(LESSON)).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("button", { name: "Skip this step" })).toBeVisible();
    await expect(page.getByText(LESSON)).toHaveCount(0);
    await page.goto("/learn/");
    await expect(page.getByRole("link", { name: "Continue today's session" }).or(page.getByRole("link", { name: "Start learning" }))).toBeVisible();
    await expect(page.getByText(LESSONS)).toHaveCount(0);
  });

  test("the link goes to the share sheet of the phone", async ({ page }) => {
    const shared = await withShareSheet(page);
    await openPressStep(page);
    await page.getByRole("button", { name: "Send me the link" }).tap();
    const url = new URL("/learn/keyboard-tour/", page.url()).href;
    await expect.poll(shared).toEqual([{ title: "Typid", url }]);
  });

  test("without a share sheet the link is copied, and the card says so", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
    await page.goto("/learn/");
    await page.getByRole("button", { name: "Send me the link" }).tap();
    await expect(page.getByText("Link copied. Paste it into a message to yourself.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL("/learn/", page.url()).href);
  });
});

test.describe("What a phone can do", () => {
  test.describe.configure({ timeout: 120_000 });

  /** Opens an exercise or a game the way the card leads there, and starts it. */
  async function open(page: Page, name: string, start = "Start"): Promise<void> {
    await page.goto("/learn/");
    await page.getByRole("button", { name: "What I can do on this phone" }).tap();
    await page.getByRole("link", { name, exact: true }).tap();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await page.getByRole("button", { name: start, exact: true }).tap();
  }

  /** The letter an exercise asks about, as the page says it to a screen reader. */
  const asked = async (page: Page) =>
    ((await page.locator("main p[aria-atomic='true']:not([role]) .sr-only").textContent()) ?? "").trim();

  /**
   * Types the way the keyboard on a screen does: no key is named, and a word grows
   * letter by letter until the space after it ends it.
   */
  async function softType(keys: CDPSession, page: Page, text: string): Promise<void> {
    let word = "";
    for (const ch of text) {
      word += ch;
      if (ch === " ") {
        await keys.send("Input.insertText", { text: word });
        word = "";
      } else await keys.send("Input.imeSetComposition", { text: word, selectionStart: word.length, selectionEnd: word.length });
      await page.waitForTimeout(15);
    }
    if (word !== "") await keys.send("Input.insertText", { text: word });
  }

  test("Place the letter is answered by tapping", async ({ page }) => {
    await open(page, "Place the letter");
    for (let n = 1; n <= 20; n++) {
      await expect(page.getByText(`Question ${n} of 20`)).toBeVisible();
      await page.locator(`main button[data-code="${keyNamed(await asked(page)).code}"]`).tap();
    }
    await expect(page.locator("#recall-result")).toHaveText("Every one right. Well remembered.");
  });

  test("Which finger? is answered by tapping", async ({ page }) => {
    await open(page, "Which finger?");
    for (let n = 1; n <= 20; n++) {
      await expect(page.getByText(`Question ${n} of 20`)).toBeVisible();
      const finger = keyNamed(await asked(page)).finger;
      await page.getByRole("group", { name: "Hands" }).getByRole("button", { name: finger, exact: true }).tap();
    }
    await expect(page.locator("#recall-result")).toHaveText("Every one right. Well remembered.");
  });

  test("Fill the keyboard is answered by tapping", async ({ page }) => {
    await open(page, "Fill the keyboard");
    for (let n = 0; n < 26; n++) {
      await expect(page.getByText(`${n} of 26 placed`)).toBeVisible();
      await page.locator(`main button[data-code="${keyNamed(await asked(page)).code}"]`).tap();
    }
    await expect(page.locator("#recall-result")).toHaveText("Every one right. Well remembered.");
  });

  test("Alphabet Sprint is played with the keyboard on the screen", async ({ page, context }) => {
    await open(page, "Alphabet Sprint");
    await expect(page.getByLabel(/^Type: a b c/)).toBeVisible();
    await softType(await context.newCDPSession(page), page, ALPHABET);
    await expect(page.getByRole("heading", { level: 2, name: /medal|Done!/ })).toBeVisible();
  });

  // Their words are drawn on a canvas and cannot be read from the page; going through the alphabet finds the right keys.
  for (const [game, label] of [
    ["Word Rain", "Score"],
    ["Climber", "Height"],
    ["Balloon Pop", "Score"],
  ]) {
    test(`${game} is played with the keyboard on the screen`, async ({ page, context }) => {
      await open(page, game);
      const keys = await context.newCDPSession(page);
      const points = async () => Number(((await stat(page.locator("main"), label).textContent()) ?? "").replace(/\D/g, ""));
      for (let round = 0; round < 40 && (await points()) === 0; round++) await softType(keys, page, `${ALPHABET} `);
      expect(await points()).toBeGreaterThan(0);
    });
  }

  test("Bot Race is played with the keyboard on the screen", async ({ page, context }) => {
    await open(page, "Bot Race", "Start the race");
    await expect(page.locator(".ty")).toBeVisible();
    await softType(await context.newCDPSession(page), page, await pendingText(page));
    await expect(page.getByRole("heading", { level: 2, name: /^(You won the race!|(Second|Third|Fourth) place)$/ })).toBeVisible();
    await expect(stat(page.locator("main"), "Accuracy")).toHaveText("100%");
  });
});

test("on a computer nothing of this is shown", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ...devices["Desktop Chrome"], baseURL });
  const page = await context.newPage();
  await page.goto("/learn/");
  await expect(page.getByRole("link", { name: "Start learning" })).toBeVisible();
  await expect(page.getByText(LESSONS)).toHaveCount(0);
  await context.close();
});
