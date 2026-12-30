import { test } from "@playwright/test";
import { expect } from "./helpers";

test.describe("Your own words", () => {
  test("a task, a few sentences, and a result without an accuracy", async ({ page }) => {
    await page.goto("/practice/your-words/");
    const text = page.getByRole("textbox");
    await expect(text).toBeFocused();
    const task = await page.locator("#writing-task").textContent();
    await expect(page.getByText("What you write stays on this page: it is not saved and not sent.")).toBeVisible();

    const sent: string[] = [];
    page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
    await page.keyboard.type("The walrus came to tea, and it broke two cupz", { delay: 20 });
    await page.keyboard.press("Backspace");
    await page.waitForTimeout(1300);
    await page.keyboard.type("s. We did not mind, because it washed up.", { delay: 20 });
    await page.keyboard.press("Shift+Enter");

    const figures = page.locator("dl");
    await expect(figures).toContainText("Speed");
    await expect(figures).toContainText("1 time");
    await expect(figures).toContainText(/Longest stop\s*1 s/);
    await expect(page.locator("main")).not.toContainText("%");
    await expect(page.locator("main")).toContainText("it broke two cups. We did not mind");
    // The minute counts for today.
    await expect(page.getByRole("banner")).toContainText("1");

    // Nothing of it is in storage, and nothing of it was sent.
    const stored = await page.evaluate(async () => {
      const out: unknown[] = [{ ...localStorage }];
      for (const { name } of await indexedDB.databases()) {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const ask = indexedDB.open(name!);
          ask.onsuccess = () => resolve(ask.result);
          ask.onerror = () => reject(ask.error);
        });
        for (const table of db.objectStoreNames) {
          out.push(
            await new Promise((resolve, reject) => {
              const ask = db.transaction(table).objectStore(table).getAll();
              ask.onsuccess = () => resolve(ask.result);
              ask.onerror = () => reject(ask.error);
            }),
          );
        }
        db.close();
      }
      return JSON.stringify(out);
    });
    expect(stored).toContain("practice-your-words");
    expect(stored).not.toContain("walrus");
    expect(sent.filter((line) => line.includes("walrus"))).toEqual([]);

    // Enter gives another task, with an empty page.
    await page.waitForTimeout(600);
    await page.keyboard.press("Enter");
    await expect(text).toBeFocused();
    await expect(text).toHaveValue("");
    expect(await page.locator("#writing-task").textContent()).not.toBe(task);
  });

  test("Tab, then Enter, gives another task", async ({ page }) => {
    await page.goto("/practice/your-words/");
    await expect(page.getByRole("textbox")).toBeFocused();
    const task = await page.locator("#writing-task").textContent();
    await page.keyboard.type("No");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Another task" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#writing-task")).not.toHaveText(task!);
    await expect(page.getByRole("textbox")).toBeFocused();
  });
});
