import { test, type Page } from "@playwright/test";
import { expect, nextStep, stepTitle } from "./helpers";

/** The windows of ordinary laptops and desktop monitors: the screen, less the bars of the browser. */
const WINDOWS = [
  { width: 1280, height: 600 },
  { width: 1366, height: 650 },
  { width: 1440, height: 790 },
  { width: 1920, height: 950 },
];

/** Between them these units have every kind of step, every picture and the longest instructions of the course. */
const UNITS = [
  "keyboard-tour", // reading, the home keys, the first quiz
  "top-ei", // a new letter: meeting it, the reach, words, the key check
  "top-review-1", // a quiz on places and one on fingers
  "caps-sentences", // the longest instruction over a drill, with both hands lit
  "symbols-percent-caret-ampersand-star", // the longest instruction of a card
  "code-python", // text of several lines
  "editing-esc-function-row", // the row of function keys
  "editing-arrows-home-end", // the block of arrow keys, and the practice editor
  "numpad-456-enter", // the number pad
];

/** What the learner needs for the step on screen: how many of each there are, and which are not wholly in sight. */
async function look(page: Page) {
  return page.locator("main").evaluate((main) => {
    const footer = main.querySelector("footer")!;
    const step = footer.previousElementSibling!;
    // The text of a reading step may be longer than the window. Then it runs under the buttons, and scrolls.
    const reads = step.querySelector("button, .ty, [role='img'][aria-label$='done']") === null;

    const boxes = (all: Iterable<Element>) => [...all].map((el) => el.getBoundingClientRect());
    const inside = (box: DOMRect, bottom: number) =>
      box.top >= 0 && box.left >= 0 && box.right <= innerWidth + 1 && box.bottom <= bottom + 1;
    const over = footer.getBoundingClientRect().top;

    const parts: Record<string, DOMRect[]> = {
      instruction: boxes([main.querySelector("h2")!.parentElement!]),
      "lit key": boxes(step.querySelectorAll("[data-code].bg-main, [data-code] .fill-main, [aria-label^='Navigation'] .bg-main")),
      "lit finger": boxes(
        [...step.querySelectorAll("rect[data-finger]")].filter((el) => /fill-finger-(\d|thumb)$/.test(el.getAttribute("class") ?? "")),
      ),
      keyboard: boxes(step.querySelectorAll("[data-code]")),
      hands: boxes([...step.querySelectorAll("svg")].filter((el) => el.querySelector("[data-finger]"))),
      typing: boxes(step.querySelectorAll(".ty-view")),
      "practice box": boxes(step.querySelectorAll("section textarea")),
    };
    const hidden = Object.keys(parts).filter((name) => !reads && parts[name].some((box) => !inside(box, over)));
    if (boxes(footer.querySelectorAll("button")).some((box) => !inside(box, innerHeight))) hidden.push("buttons");
    if (document.documentElement.scrollWidth > innerWidth) hidden.push("the right edge");
    return { hidden, shown: Object.keys(parts).filter((name) => parts[name].length > 0) };
  });
}

/** Opens a unit and goes through its steps with the buttons, without doing them. */
async function eachStep(page: Page, unit: string, visit: (name: string) => Promise<void>) {
  await page.goto(`/learn/${unit}/`);
  await expect(page.locator("main footer").getByRole("button").first()).toBeVisible();
  const total = Number(/of (\d+)$/.exec((await page.getByText(/^Step 1 of \d+$/).textContent()) ?? "")?.[1]);
  for (let n = 1; n <= total; n++) {
    await expect(page.getByText(`Step ${n} of ${total}`, { exact: true })).toBeVisible();
    await visit(`${unit}, step ${n}: ${await stepTitle(page).textContent()}`);
    const skip = page.getByRole("button", { name: "Skip this step", exact: true });
    if (await skip.isVisible()) await skip.click();
    else if (n < total) await nextStep(page);
  }
}

test.describe("A lesson step is in sight all at once", () => {
  test.describe.configure({ timeout: 180_000 });

  for (const viewport of WINDOWS) {
    test(`in a window of ${viewport.width} by ${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const seen = new Set<string>();
      const hidden: string[] = [];

      for (const unit of UNITS) {
        await eachStep(page, unit, async (name) => {
          const at = async (moment: string) => {
            const now = await look(page);
            for (const part of now.shown) seen.add(part);
            if (now.hidden.length > 0) hidden.push(`${name} (${moment}): ${now.hidden.join(", ")}`);
          };
          await at("at the start");
          // A wrong key brings a line that says so, and the picture back where it was put away.
          if (await page.getByRole("button", { name: "Skip this step", exact: true }).isVisible()) {
            await page.keyboard.press("Backslash");
            await at("after a wrong key");
          }
        });
      }

      expect(hidden).toEqual([]);
      // The search above has found each of the things it looks for.
      const all = ["hands", "instruction", "keyboard", "lit finger", "lit key", "practice box", "typing"];
      expect([...seen].toSorted()).toEqual(all);
    });
  }

  test("a long text keeps Back and Next in sight, and can be read to its end", async ({ page }) => {
    await page.setViewportSize(WINDOWS[0]);
    await page.goto("/learn/caps-left-shift/");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(stepTitle(page)).toHaveText("Three small moves");

    const footer = page.locator("main footer");
    const last = footer.locator("xpath=preceding-sibling::*[1]").getByRole("paragraph").last();
    const under = async () => (await last.boundingBox())!.y + (await last.boundingBox())!.height - (await footer.boundingBox())!.y;
    expect(await under(), "the text goes on under the buttons").toBeGreaterThan(0);
    await expect(footer.getByRole("button", { name: "Back" })).toBeInViewport({ ratio: 1 });
    await expect(footer.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });

    await page.mouse.move(640, 300);
    await page.mouse.wheel(0, 2000);
    await expect.poll(under, { message: "the end of the text is clear of the buttons" }).toBeLessThanOrEqual(0);
    await expect(footer.getByRole("button", { name: "Next" })).toBeInViewport({ ratio: 1 });
  });
});
