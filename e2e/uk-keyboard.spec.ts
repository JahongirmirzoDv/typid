import { test, type CDPSession, type Page } from "@playwright/test";
import {
  completeUnit,
  expect,
  keyFor,
  keyNamed,
  nextStep,
  pendingText,
  readStep,
  stepTitle,
  typeChar,
  typingArea,
  unitResult,
  type KeyInfo,
} from "./helpers";

/**
 * A UK keyboard, as Windows, Linux and ChromeOS have it. Playwright's own
 * keyboard is a US one, so the keys here are sent by hand, each with the place
 * of the key (`code`) and the character that a UK keyboard makes there.
 */

/** The characters that sit elsewhere than on a US keyboard. */
const UK: Readonly<Record<string, KeyInfo>> = {
  '"': { code: "Digit2", shift: "ShiftRight", finger: "left ring finger" },
  "@": { code: "Quote", shift: "ShiftLeft", finger: "right pinky" },
  "£": { code: "Digit3", shift: "ShiftRight", finger: "left middle finger" },
  "#": { code: "Backslash", shift: null, finger: "right pinky" },
  "~": { code: "Backslash", shift: "ShiftLeft", finger: "right pinky" },
  "\\": { code: "IntlBackslash", shift: null, finger: "left pinky" },
  "|": { code: "IntlBackslash", shift: "ShiftRight", finger: "left pinky" },
};
const ukKey = (ch: string): KeyInfo => UK[ch] ?? keyFor(ch)!;

class UkKeyboard {
  private constructor(
    private page: Page,
    private cdp: CDPSession,
  ) {}

  static async on(page: Page): Promise<UkKeyboard> {
    return new UkKeyboard(page, await page.context().newCDPSession(page));
  }

  /** Types one character, with the Shift key of the other hand where it needs one. */
  async type(ch: string): Promise<void> {
    const { code, shift } = ukKey(ch);
    if (ch === "\n" || ch === " ") return this.page.keyboard.press(code);
    if (shift) await this.page.keyboard.down(shift);
    const press = { key: ch, code, modifiers: shift ? 8 : 0 };
    await this.cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...press, text: ch, unmodifiedText: ch });
    await this.cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...press });
    if (shift) await this.page.keyboard.up(shift);
  }

  /** Does the step on screen, until it offers "Next". */
  async step(): Promise<void> {
    const main = this.page.locator("main");
    for (;;) {
      const now = await readStep(this.page);
      if (now.kind === "done" || now.kind === "result") return;
      if (now.kind === "missed") throw new Error(`A key check went wrong: ${now.detail}`);
      if (now.kind === "waiting" || ("feedback" in now && now.feedback !== "")) await this.page.waitForTimeout(50);
      else if (now.kind === "type") {
        await typingArea(this.page).locator("textarea").focus();
        for (const ch of await pendingText(this.page)) await this.type(ch);
      } else if (now.key.length > 1) await this.page.keyboard.press(keyNamed(now.key).code);
      else {
        const key = ukKey(/[A-Z]/.test(now.key) ? now.key.toLowerCase() : now.key);
        if (now.kind === "place") await main.locator(`button[data-code="${key.code}"]`).click();
        else if (now.kind === "finger") await this.page.getByRole("button", { name: key.finger, exact: true }).click();
        else await this.type(/[A-Z]/.test(now.key) ? now.key.toLowerCase() : now.key);
      }
    }
  }
}

/** The keys that the picture lights, without their order. */
async function lit(page: Page): Promise<string[]> {
  return page.locator("main").evaluate((main) =>
    [...main.querySelectorAll<HTMLElement>("[data-code]")]
      .filter((key) => key.matches(".bg-main") || key.querySelector(".fill-main"))
      .map((key) => key.dataset.code!)
      .toSorted(),
  );
}

/** What does not fit in the window above the buttons, of the instruction, the keys and the hands. */
async function hidden(page: Page): Promise<string[]> {
  return page.locator("main").evaluate((main) => {
    const footer = main.querySelector("footer")!;
    const over = footer.getBoundingClientRect().top;
    const step = footer.previousElementSibling!;
    if (step.querySelector("button, .ty, [role='img'][aria-label$='done']") === null) return [];
    const parts = {
      instruction: [main.querySelector("h2")!.parentElement!],
      keyboard: [...step.querySelectorAll("[data-code]")],
      hands: [...step.querySelectorAll("svg")].filter((el) => el.querySelector("[data-finger]")),
      typing: [...step.querySelectorAll(".ty-view")],
    };
    const out = Object.entries(parts).flatMap(([name, all]) =>
      all.some((el) => {
        const box = el.getBoundingClientRect();
        return box.top < 0 || box.left < 0 || box.right > innerWidth + 1 || box.bottom > over + 1;
      })
        ? [name]
        : [],
    );
    return document.documentElement.scrollWidth > innerWidth ? [...out, "the right edge"] : out;
  });
}

const stepNumber = (page: Page) => page.getByText(/^Step \d+ of \d+$/);
const question = (page: Page) => page.getByRole("dialog", { name: "Do you have a UK keyboard?" });

async function chooseUk(page: Page) {
  await page.goto("/settings/");
  await page.getByRole("radiogroup", { name: "Layout" }).getByText("QWERTY (UK)", { exact: true }).click();
}

/** The units with a character that has another place, and what the Meet cards light on each keyboard. */
const UNITS = [
  {
    slug: "caps-apostrophe-quote",
    uk: { "'": ["Quote"], '"': ["Digit2", "ShiftRight"] },
    us: { "'": ["Quote"], '"': ["Quote", "ShiftLeft"] },
  },
  {
    slug: "symbols-at-hash-dollar",
    uk: { "@": ["Quote", "ShiftLeft"], "#": ["Backslash"], $: ["Digit4", "ShiftRight"] },
    us: { "@": ["Digit2", "ShiftRight"], "#": ["Digit3", "ShiftRight"], $: ["Digit4", "ShiftRight"] },
  },
  {
    slug: "symbols-backslash-pipe-backtick-tilde",
    uk: { "\\": ["IntlBackslash"], "|": ["IntlBackslash", "ShiftRight"], "`": ["Backquote"], "~": ["Backslash", "ShiftLeft"] },
    us: { "\\": ["Backslash"], "|": ["Backslash", "ShiftLeft"], "`": ["Backquote"], "~": ["Backquote", "ShiftRight"] },
  },
  // Paragraphs, with every mark learned so far.
  { slug: "caps-checkpoint", uk: {}, us: {} },
] as const;

test.describe("A learner with a UK keyboard", () => {
  test.describe.configure({ timeout: 180_000 });

  for (const { slug, uk } of UNITS) {
    test(`learns ${slug} with the keys in front of them`, async ({ page }) => {
      // The smallest window of e2e/lesson-in-sight.spec.ts.
      await page.setViewportSize({ width: 1280, height: 600 });
      await chooseUk(page);
      const keys = await UkKeyboard.on(page);
      await page.goto(`/learn/${slug}/`);

      const met: Record<string, string[]> = {};
      const outside: string[] = [];
      for (;;) {
        await expect.poll(async () => (await readStep(page)).kind).not.toBe("waiting");
        const now = await readStep(page);
        if (now.kind === "result") break;
        if (now.kind === "meet") met[now.key] = await lit(page);
        const where = (await stepNumber(page).textContent()) + ": " + (await stepTitle(page).textContent());
        for (const part of await hidden(page)) outside.push(`${where}: ${part}`);
        await keys.step();
        await nextStep(page);
      }

      expect(met).toEqual(uk);
      expect(outside).toEqual([]);
      // Every key pressed was the one the lesson asked for.
      await expect(unitResult(page).getByRole("heading", { name: "Unit learned" })).toBeVisible();
      await expect(unitResult(page).getByRole("img", { name: "3 of 3 stars" })).toBeVisible();
      await expect(question(page)).toHaveCount(0);
    });
  }

  test("is asked about it, once, and goes on in the same step with the UK keys", async ({ page }) => {
    await page.goto("/learn/symbols-at-hash-dollar/");
    await completeUnit(page, /^Meet @$/);
    const keys = await UkKeyboard.on(page);
    const at = await stepNumber(page).textContent();
    expect(await lit(page)).toEqual(["Digit2", "ShiftRight"]);

    // The lesson says Shift and 2. On their keyboard that is a quotation mark.
    await keys.type('"');
    await expect(question(page)).toBeVisible();
    // A Space on its way answers nothing.
    await page.keyboard.press("Space");
    await question(page).getByRole("button", { name: "Yes, show UK keys" }).click();
    await expect(question(page)).toHaveCount(0);

    await expect(stepNumber(page)).toHaveText(at!);
    expect(await lit(page)).toEqual(["Quote", "ShiftLeft"]);
    await expect(page.locator("main [data-code='IntlBackslash']")).toBeVisible();
    await keys.step();
    await nextStep(page);
    await keys.step();

    // The setting is changed for the whole site, and stays.
    await page.goto("/settings/");
    await expect(page.getByRole("radio", { name: "QWERTY (UK)" })).toBeChecked();
    await expect(page.getByText("My computer is set to QWERTY")).toHaveCount(0);
  });

  test("can say No, and is not asked again on this device", async ({ page }) => {
    await page.goto("/learn/symbols-at-hash-dollar/");
    await completeUnit(page, /^Meet @$/);
    const keys = await UkKeyboard.on(page);
    await keys.type('"');
    await question(page).getByRole("button", { name: "No", exact: true }).click();
    await expect(question(page)).toHaveCount(0);
    expect(await lit(page)).toEqual(["Digit2", "ShiftRight"]);

    await page.reload();
    await expect.poll(async () => (await readStep(page)).kind).toBe("meet");
    await keys.type('"');
    await expect(page.locator("main").getByText('That key typed " on your computer. Look for @.')).toBeVisible();
    await expect(question(page)).toHaveCount(0);
  });

  test("sees no instruction for a US keyboard while a page of theirs loads", async ({ page }) => {
    await chooseUk(page);
    await page.goto("/learn/symbols-checkpoint/");
    await expect(page.locator("main")).toContainText("every symbol of the course");

    // What is on screen before any script has run is the page that is made for everybody.
    const file = await page.request.get("/learn/symbols-checkpoint/").then((r) => r.text());
    const seen = file.replace(/<script[\s\S]*?<\/script>/g, "");
    expect(seen).toContain("Getting your lesson ready");
    expect(seen).not.toContain("every symbol on the keyboard");
  });
});

test.describe("A learner with a US keyboard", () => {
  test.describe.configure({ timeout: 180_000 });

  for (const { slug, us } of UNITS) {
    test(`learns ${slug} as before, and is asked nothing`, async ({ page }) => {
      await page.goto(`/learn/${slug}/`);
      for (const [ch, codes] of Object.entries(us)) {
        await completeUnit(page, new RegExp(`^Meet ${ch.replace(/[\\|$]/g, "\\$&")}$`));
        expect(await lit(page), ch).toEqual(codes);
        await expect(page.locator("main [data-code='IntlBackslash']")).toHaveCount(0);
        await typeChar(page, ch);
        await expect(question(page)).toHaveCount(0);
      }
      await completeUnit(page);
      await expect(unitResult(page).getByRole("heading", { name: "Unit learned" })).toBeVisible();
      await expect(unitResult(page).getByRole("img", { name: "3 of 3 stars" })).toBeVisible();
      await expect(question(page)).toHaveCount(0);
    });
  }
});
