import { test, type Locator, type Page } from "@playwright/test";
import { completeStep, completeUnit, expect, pendingText, readStep, typeShownText, typeString, typingArea, unitResult } from "./helpers";

// One fixed clock and time zone, so "ten days later" means the same on every machine.
test.use({ timezoneId: "UTC" });
const DAY_MS = 86_400_000;
const MONDAY = "2026-03-02";
const MORNING = new Date(`${MONDAY}T09:00:00Z`);

// ------------------------------------------------------------ a learner to begin with

const INTRO = ["keyboard-tour", "keyboard-home-position", "keyboard-fingers", "keyboard-space-enter-backspace", "keyboard-posture"];

const learned = (ids: readonly string[], at: number) =>
  Object.fromEntries(ids.map((id) => [id, { stars: 3, checkPassed: true, bestAccuracy: 98, bestWpm: 14, attempts: 1, completedAt: at }]));

/** What is known about a key that was met on the day of `at` and is due a day later. */
function known(key: string, at: number) {
  const light = { streak: 1, lastDay: new Date(at).toISOString().slice(0, 10), lit: false };
  return {
    layout: "qwerty",
    key,
    introduced: at,
    place: light,
    finger: light,
    fluency: { recent: [], days: [], lit: false },
    hint: 1,
    hintRight: 0,
    hintMisses: 0,
    review: { box: 0, due: at + DAY_MS, last: at },
    updatedAt: at,
  };
}

/** Loads a learner the way anybody can: from a backup file, on the settings page. */
async function restore(page: Page, progress: object, tables: object = {}): Promise<void> {
  const backup = { app: "typid", version: 1, exportedAt: MORNING.getTime(), progress, data: { version: 1, tables } };
  await page.goto("/settings/");
  const choosing = page.waitForEvent("filechooser");
  await page.locator("#settings-data").getByRole("button", { name: "Choose a backup file" }).click();
  await (await choosing).setFiles({ name: "learner.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await page.getByRole("dialog", { name: "Restore this backup?" }).getByRole("button", { name: "Replace my data" }).click();
  await expect(page.getByText("Backup restored.")).toBeVisible();
}

/** Someone who knows the eight home keys and practised last this many days ago. All eight are due. */
async function restoreLearner(page: Page, daysAgo: number, kv: object[] = []): Promise<void> {
  const last = MORNING.getTime() - daysAgo * DAY_MS;
  const day = new Date(last).toISOString().slice(0, 10);
  await restore(
    page,
    {
      profile: "new",
      onboardedAt: last,
      units: learned([...INTRO, "home-fj", "home-dk", "home-sl", "home-a-semicolon", "home-review"], last),
      streak: { current: 4, best: 15, lastDay: day, freezes: 0 },
    },
    {
      knowledge: [..."fjdksla;"].map((key) => known(key, last)),
      days: [{ day, activeMs: 600_000, runs: 5, chars: 900, xp: 90 }],
      kv,
    },
  );
}

// ------------------------------------------------------------ the session

const list = (page: Page): Locator => page.getByRole("list", { name: "Parts of today's session" });
const part = (page: Page, name: string): Locator =>
  list(page)
    .getByRole("listitem")
    .filter({ has: page.locator("p:first-child", { hasText: new RegExp(`^${name}`) }) });

async function openToday(page: Page): Promise<void> {
  await page.goto("/today/");
  await expect(list(page)).toBeVisible();
}

/** The names of the parts, in order. */
async function partNames(page: Page): Promise<string[]> {
  const names = await list(page).locator("li p:first-child").allTextContents();
  return names.map((name) => name.replace(/ \((next|done)\)$/, ""));
}

/** Learns the unit whose card is on screen, and comes back to the session. */
async function learnFromCard(page: Page, title: string): Promise<void> {
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await completeUnit(page);
  await unitResult(page).getByRole("link", { name: "Back to today's session" }).click();
}

/** Goes through the reviews on screen, and misses the keys named here the first time they are asked for. */
async function review(page: Page, miss: readonly string[]): Promise<void> {
  const left = new Set(miss);
  const done = page.getByText("Reviews: done");
  const toMiss = async () => {
    const step = await readStep(page);
    return step.kind === "place" && step.feedback === "" && left.has(step.key) ? step.key : null;
  };
  for (;;) {
    await completeStep(page, async () => (await done.isVisible()) || (await toMiss()) !== null);
    const key = await toMiss();
    if (key === null) break;
    left.delete(key);
    await page.locator('main button[data-code="KeyG"]').click();
    await expect(page.getByText(new RegExp(`^Not quite\\. ${key} is here`))).toBeVisible();
  }
  await expect(done).toBeVisible();
}

/** Types a little of a timed drill, and lets the rest of its minutes go by. */
async function typeForAWhile(page: Page, title: string): Promise<string> {
  await typingArea(page).locator("textarea").focus();
  const text = await pendingText(page, 12);
  await typeString(page, text);
  await page.clock.runFor(181_000);
  await expect(page.getByRole("region", { name: `${title}: result` })).toBeVisible();
  return text;
}

test.describe("Today's session", () => {
  test("a beginner meets the keyboard on two days, F and J on the third, and one pair of keys a day from there", async ({ page }) => {
    test.setTimeout(300_000);
    await page.clock.install({ time: MORNING });
    await restore(page, { profile: "new", onboardedAt: MORNING.getTime() });

    // Day 1: 5 + 3 + 4 minutes.
    await openToday(page);
    expect(await partNames(page)).toEqual(["Start the course", "One more unit", "One more unit", "Recap"]);
    await expect(page.getByText("About 12 minutes.")).toBeVisible();
    await learnFromCard(page, "Keyboard tour");
    await expect(part(page, "Next unit")).toContainText("learned today");
    await learnFromCard(page, "Home position and bumps");
    await learnFromCard(page, "Fingers and colour zones");
    await expect(page.getByRole("heading", { name: "How today went" })).toBeVisible();

    // With no letters yet there is nothing to practise on the practice pages: more is the next unit.
    await expect(page.getByText("Keep practising opens the next unit: Space, Enter and Backspace.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Keep practising" })).toHaveAttribute("href", "/learn/keyboard-space-enter-backspace/");

    // Day 2: 4 + 4 minutes. The unit after these has new keys, so it waits.
    await page.clock.fastForward("24:00:00");
    await openToday(page);
    expect(await partNames(page)).toEqual(["Next unit", "One more unit", "Recap"]);
    await learnFromCard(page, "Space, Enter and Backspace");
    await learnFromCard(page, "Posture and eyes on screen");

    // Day 3: the first letters. Learning them does not add reviews or drills to the same day.
    await page.clock.fastForward("24:00:00");
    await openToday(page);
    expect(await partNames(page)).toEqual(["New keys", "Recap"]);
    await expect(part(page, "New keys")).toContainText("F and J");
    await learnFromCard(page, "F and J");
    await expect(page.getByRole("heading", { name: "How today went" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Keep practising" })).toHaveAttribute("href", "/practice/");

    // Day 4: the review of those two, then the next two.
    await page.clock.fastForward("24:00:00");
    await openToday(page);
    expect(await partNames(page)).toEqual(["Reviews", "New keys", "Weak keys", "Recap"]);
    await expect(part(page, "Reviews")).toContainText("2 keys due");
    await expect(part(page, "New keys")).toContainText("D and K");
  });

  test("after ten days away it is an easy day, made of what was missed", async ({ page }) => {
    test.setTimeout(180_000);
    await page.clock.install({ time: MORNING });
    await restoreLearner(page, 10);

    await openToday(page);
    await expect(page.getByText("Welcome back! It has been 10 days, and forgetting a little is normal.")).toBeVisible();
    expect(await partNames(page)).toEqual(["Reviews", "Weak keys", "Real text", "Recap"]);
    await expect(part(page, "Reviews")).toContainText("8 keys due");
    await expect(page.getByRole("link", { name: "Learn new keys anyway" })).toHaveAttribute("href", "/learn/home-gh/?from=today");

    await page.getByRole("button", { name: "Start" }).click();
    await review(page, ["F", "K"]);
    await expect(page.getByText("6 of 8 remembered. ")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    // Every word of the drill has one of the two.
    await expect(page.getByRole("heading", { name: "Words with the keys you missed" })).toBeVisible();
    const words = (await typeForAWhile(page, "Weak keys")).trim().split(" ");
    expect(words.length).toBeGreaterThan(5);
    for (const word of words) expect(word).toMatch(/[fk]/);

    // It is still that day after a reload, although there has been practice today.
    await openToday(page);
    expect(await partNames(page)).toEqual(["Reviews", "Weak keys", "Real text", "Recap"]);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Skip this part" }).click();
    // The streak of before is lost, and today's practice began a new one.
    await expect(page.getByText("1-day streak. Come back tomorrow to make it 2.")).toBeVisible();
  });

  test("a lost streak is met with the best one there was", async ({ page }) => {
    await page.clock.install({ time: MORNING });
    await restoreLearner(page, 10);
    await openToday(page);
    for (let skipped = 0; skipped < 3; skipped++) {
      if (skipped === 0) await page.getByRole("button", { name: "Start" }).click();
      await page.getByRole("button", { name: "Skip this part" }).click();
    }
    await expect(page.locator("main").getByText("Your best is 15 days. Practise today to start a new one.")).toBeVisible();
  });

  test("when half of the reviews are missed, new keys wait", async ({ page }) => {
    test.setTimeout(180_000);
    await page.clock.install({ time: MORNING });
    await restoreLearner(page, 2);

    await openToday(page);
    expect(await partNames(page)).toEqual(["Reviews", "New keys", "Weak keys", "Real text", "Recap"]);
    await page.getByRole("button", { name: "Start" }).click();
    await review(page, ["F", "K", "S", "L"]);

    const result = page.getByRole("region", { name: "Reviews: result" });
    await expect(result.getByText("4/8")).toBeVisible();
    await expect(result.getByText("Some keys slipped away today. That happens to everyone, so new keys can wait for another day.")).toBeVisible();
    await expect(result.getByRole("link", { name: "Learn new keys anyway" })).toHaveAttribute("href", "/learn/home-gh/?from=today");
    await result.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Words that lean on your weak keys" })).toBeVisible();

    await openToday(page);
    expect(await partNames(page)).toEqual(["Reviews", "Weak keys", "Real text", "Recap"]);
  });

  test("someone who types already gets drills, and other ones the next day", async ({ page }) => {
    test.setTimeout(240_000);
    await page.clock.install({ time: MORNING });
    await restore(page, { profile: "experienced", onboardedAt: MORNING.getTime(), placementWpm: 64 });

    await openToday(page);
    expect(await partNames(page)).toEqual(["Weak keys", "Speed drill", "Steady drill", "Real text", "Recap"]);
    await expect(page.getByText("About 10 minutes of drills. This is a suggestion: skip any part you do not want.")).toBeVisible();
    // 2 March is 60 days after 1 January: 60 % 3 = 0 is the first speed drill, 60 % 2 = 0 the first steady one.
    await expect(part(page, "Speed drill")).toContainText("Top words. At about 64 WPM it helps to");
    await expect(part(page, "Steady drill")).toContainText("Read ahead. At about 64 WPM it helps to");

    await page.getByRole("button", { name: "Start" }).click();
    await typeForAWhile(page, "Weak keys");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Top words" })).toBeVisible();
    await typeForAWhile(page, "Speed drill");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "Read ahead" })).toBeVisible();
    await page.getByRole("button", { name: "Skip this part" }).click();
    await expect(page.getByRole("heading", { name: "A passage from a book" })).toBeVisible();
    const passage = await typeShownText(page);
    expect(passage).toMatch(/[A-Z]/);
    expect(passage).toMatch(/[.,;]/);
    const result = page.getByRole("region", { name: "Real text: result" });
    await expect(result.getByText(/^From .+ by .+\.$/)).toBeVisible();
    await result.getByRole("button", { name: "See the recap" }).click();
    await expect(page.getByRole("heading", { name: "How today went" })).toBeVisible();

    await page.clock.fastForward("24:00:00");
    await openToday(page);
    await expect(part(page, "Speed drill")).toContainText("Common letter pairs.");
    await expect(part(page, "Steady drill")).not.toContainText("Read ahead");
  });

  test("a day begun with last week's version of the site goes on the way it began", async ({ page }) => {
    await page.clock.install({ time: MORNING });
    // What that version saved: a unit and the parts done, and nothing on what kind of day it is.
    const unit = { id: "home-gh", title: "G and H", newKeys: ["g", "h"], minutes: 13 };
    const value = { day: MONDAY, review: null, unit, done: { weak: { at: MORNING.getTime(), skipped: false, wpm: 20, accuracy: 96 } } };
    await restoreLearner(page, 10, [{ key: `today.${MONDAY}`, value, updatedAt: MORNING.getTime() }]);
    await openToday(page);
    expect(await partNames(page)).toEqual(["Reviews", "New keys", "Weak keys", "Real text", "Recap"]);
    await expect(part(page, "Weak keys")).toContainText("20 wpm, 96% accuracy");
  });
});
