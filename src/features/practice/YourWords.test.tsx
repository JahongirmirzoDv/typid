// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WRITING_TASKS } from "@/content/writing-tasks";
import { db, getMissedWords, localDay, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress } from "@/store/progress";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { isWritingField } from "@/features/palette/shortcut";
import { RESTART_EVENT } from "./useEnter";
import { YourWords } from "./YourWords";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

// The real check waits for the browser's saved settings; here they count as read.
vi.mock("@/features/test/useTestData", () => ({ useSettingsReady: () => true }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
let now = 0;

const box = () => host.querySelector("textarea") as HTMLTextAreaElement;
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(name)) as HTMLButtonElement;
const task = () => host.querySelector("h2")!.textContent!;
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

/** One change of the box, `after` ms later, the way a browser reports it. */
function change(text: string, after: number, inputType = "insertText") {
  now += after;
  act(() => {
    box().value = text;
    box().dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
  });
}

function key(name: string, init: KeyboardEventInit = {}) {
  act(() => void box().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })));
}

beforeEach(async () => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  await wipeData();
  useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  // A run that is still being saved must not land in the next test.
  await settle();
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

async function open() {
  act(() => root.render(<YourWords />));
  await settle();
}

describe("Your own words", () => {
  it("gives a task and a place to write, and says that the text stays here", async () => {
    await open();
    expect(WRITING_TASKS).toContain(task());
    expect(document.activeElement).toBe(box());
    expect(host.textContent).toContain("What you write stays on this page: it is not saved and not sent.");
    // The browser's own helpers would send words out, or type for the learner.
    expect(box().getAttribute("spellcheck")).toBe("false");
    expect(button("Finish").disabled).toBe(true);
  });

  it("gives another task, and an empty page with it", async () => {
    await open();
    const first = task();
    change("I will be late", 100);
    act(() => button("Another task").click());
    expect(task()).not.toBe(first);
    expect(box().value).toBe("");
    expect(document.activeElement).toBe(box());
    // Restart in the search box does the same.
    const second = task();
    act(() => void window.dispatchEvent(new Event(RESTART_EVENT)));
    expect(task()).not.toBe(second);
  });

  it("shows speed, Backspace and the longest stop, and no accuracy", async () => {
    await open();
    const text = "Sorry, I will be late today. The bus did not come, so I am walking now.";
    change("S", 0);
    change("So", 200);
    // Held down, Backspace repeats: one press, however much it takes away.
    key("Backspace");
    change("S", 300, "deleteContentBackward");
    key("Backspace", { repeat: true });
    change("", 50, "deleteContentBackward");
    key("Backspace");
    // Nothing is left to delete, so the browser reports no change and nothing is counted.
    change(text.slice(0, 40), 4450);
    // 71 characters in 25 seconds: 71 / 5 / (25 / 60) = 34.08 wpm. The longest stop is 20 seconds.
    change(text, 20_000);
    key("Enter", { shiftKey: true });

    expect(host.textContent).toContain("34");
    expect(host.textContent).toContain("20 s");
    const figures = [...host.querySelectorAll("dl > div")].map((d) => [d.querySelector("dt")!.textContent, d.querySelector("dd")!.textContent]);
    expect(figures).toEqual([
      ["Speed", "34 wpm"],
      ["Backspace", "1 time"],
      ["Longest stop", "20 s"],
    ]);
    expect(host.textContent).toContain("Your longest stop was 20 seconds.");
    expect(host.textContent).toContain("There is no accuracy here: only you know what you wanted to write.");
    expect(host.textContent).not.toContain("%");
    // What was written is still there to read, and only there.
    expect(host.textContent).toContain(text);
    expect(document.activeElement?.textContent).toContain("34 words per minute");
  });

  it("brings the numbers into view, for a page that was scrolled down to the end of a long text", async () => {
    const seen: (string | null)[] = [];
    Element.prototype.scrollIntoView = function (this: Element, how) {
      if (typeof how === "object" && how.block === "nearest") seen.push(this.textContent);
    };
    try {
      await open();
      change("I am at home.", 0);
      change("I am at home now.", 2000);
      key("Enter", { shiftKey: true });
      expect(seen).toHaveLength(1);
      expect(seen[0]).toContain("Speed");
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("leaves Esc to the search box, as the foot of the page says", async () => {
    await open();
    expect(isWritingField(box())).toBe(false);
  });

  it("sets the usual copying speed beside it", async () => {
    await db().results.add({
      id: "earlier",
      kind: "test",
      mode: "time-30",
      at: 1,
      wpm: 48,
      raw: 48,
      accuracy: 97,
      consistency: null,
      durationMs: 30_000,
      chars: [120, 0, 0, 0],
      updatedAt: 1,
    });
    await open();
    change("a", 0);
    change("abc def", 1000);
    act(() => button("Finish").click());
    expect([...host.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["Speed", "When you copy a text", "Backspace", "Longest stop"]);
    expect(host.querySelectorAll("dd")[1].textContent).toBe("48 wpm");
  });

  it("saves the time and the speed, and never the words", async () => {
    await open();
    change("P", 0);
    change("Purple walrus", 60_000);
    act(() => button("Finish").click());
    await settle();
    const rows = await db().results.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "practice", mode: "practice-your-words", durationMs: 60_000 });
    expect((await db().days.get(localDay(Date.now())))?.activeMs).toBe(60_000);
    expect(await getMissedWords(5)).toEqual([]);
    const tables = await Promise.all(db().tables.map((table) => table.toArray()));
    expect(JSON.stringify(tables)).not.toMatch(/walrus/i);
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/walrus/i);
  });

  it("keeps work that waits away from busy hands", async () => {
    await open();
    change("a", 0);
    expect(useUi.getState().handsOn).toBe(true);
    act(() => box().blur());
    expect(useUi.getState().handsOn).toBe(false);
  });
});
