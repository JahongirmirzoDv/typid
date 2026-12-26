import { test } from "@playwright/test";
import { expect, completeUnit, keyFor, pendingText, typeChar, typeString, typingArea } from "./helpers";

/** The two Shift units: which Shift each one teaches, and the capitals it is held for. */
const UNITS = [
  { slug: "caps-left-shift", title: "Left Shift", right: "left", wrong: "right", capitals: /^[JKLHIUYOPNM]$/ },
  { slug: "caps-right-shift", title: "Right Shift", right: "right", wrong: "left", capitals: /^[FDSAGERTWQBVCXZ]$/ },
] as const;

test.describe("Shift lessons", () => {
  // Each test reads and plays the first steps of a unit before it gets to the typing.
  test.describe.configure({ timeout: 120_000 });

  for (const unit of UNITS) {
    test(`${unit.title}: a capital typed with the ${unit.wrong} Shift shows the reminder`, async ({ page }) => {
      await page.goto(`/learn/${unit.slug}/`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText(unit.title);

      // Read the explanation and find the Shift key, up to the first typing step.
      const before = await completeUnit(page, /^Small and capital$/);
      expect(before.map((s) => s.title)).toContain(`Find the ${unit.right} Shift`);
      await expect(typingArea(page)).toBeVisible();

      const reminder = page.getByText(`Use the ${unit.right} Shift for this one: Shift is held by the hand that is not typing the letter.`);
      const text = await pendingText(page);
      const capitalAt = [...text].flatMap((ch, i) => (unit.capitals.test(ch) ? [i] : []));
      expect(capitalAt.length, "the drill has capitals to type").toBeGreaterThan(2);
      const [first, second] = capitalAt;
      // A touch typist holds the Shift of the other hand for these capitals.
      expect(keyFor(text[first])?.shift).toBe(unit.right === "left" ? "ShiftLeft" : "ShiftRight");

      // Small letters need no Shift, so nothing is said about them.
      await typingArea(page).locator("textarea").focus();
      await typeString(page, text.slice(0, first));
      await expect(reminder).toHaveCount(0);

      // The capital is typed, but with the Shift key of the same hand: the letter counts and the reminder appears.
      await typeChar(page, text[first], { shift: "wrong" });
      await expect(reminder).toBeVisible();
      expect(await pendingText(page)).toBe(text.slice(first + 1));

      // The next capital is typed with the right Shift, and the reminder goes away.
      await typeString(page, text.slice(first + 1, second));
      await typeChar(page, text[second], { shift: "correct" });
      await expect(reminder).toHaveCount(0);
      expect(await pendingText(page)).toBe(text.slice(second + 1));

      // Every character was right, but the wrong Shift is a slip: the summary says so and the accuracy
      // drops below 100%.
      await typeString(page, text.slice(second + 1));
      const summary = page.locator("main [role='status']");
      await expect(summary.getByText(/^One capital was typed with the wrong Shift key\. It counts as a slip/)).toBeVisible();
      await expect(summary.getByText("100%")).toHaveCount(0);
      await expect(summary.getByText(/^9\d%$/)).toBeVisible();
    });
  }

  test("capitals typed with the correct Shift throughout are never flagged", async ({ page }) => {
    await page.goto("/learn/caps-left-shift/");
    await completeUnit(page, /^Small and capital$/);
    await expect(typingArea(page)).toBeVisible();
    await typingArea(page).locator("textarea").focus();
    await typeString(page, await pendingText(page));

    const summary = page.locator("main [role='status']");
    await expect(summary.getByText("100%")).toBeVisible();
    await expect(summary.getByText(/wrong Shift key/)).toHaveCount(0);
  });
});
