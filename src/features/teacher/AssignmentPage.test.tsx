// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, getValue, setValue, wipeData } from "@/store/db";
import { DEFAULT_PROGRESS, useProgress, type UnitProgress } from "@/store/progress";
import { makeAssignment, type AssignmentDraft } from "./assignment";
import { AssignmentPage } from "./AssignmentPage";
import { readResults } from "./files";
import { PUPIL_KEY, readSaved } from "./saved";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const settle = (ms = 25) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))));
const nameOf = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
const named = (selector: string, name: string) => [...host.querySelectorAll<HTMLElement>(selector)].find((el) => nameOf(el) === name);
const button = (name: string) => named("button", name) as HTMLButtonElement | undefined;
const link = (name: string) => named("a", name) as HTMLAnchorElement | undefined;
const heading = (name: string) => named("h1, h2, h3", name);
const press = (el: HTMLElement | undefined) => act(async () => el!.click());
const text = () => (host.textContent ?? "").replace(/\s+/g, " ");
const nameBox = () => host.querySelector<HTMLInputElement>('input[type="text"]')!;
function typeName(value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(nameBox(), value);
    nameBox().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function codeOf(patch: Partial<AssignmentDraft> = {}) {
  const made = makeAssignment({
    title: "Week 3",
    note: "Ten minutes a day.",
    due: "2027-01-08",
    units: ["home-fj", "home-dk", "home-sl"],
    stars: 1,
    ...patch,
  });
  if (!made.ok) throw new Error(made.problem);
  return made.code;
}

const learned = (patch: Partial<UnitProgress> = {}): UnitProgress => ({
  stars: 2,
  checkPassed: true,
  bestAccuracy: 96.5,
  bestWpm: 20,
  attempts: 1,
  completedAt: 1_790_000_000_000,
  ...patch,
});

/** Opens the page at an address, as the browser does before the page runs. */
async function open(hash: string) {
  window.history.replaceState(null, "", `/assignment/${hash}`);
  await act(async () => root.render(<AssignmentPage />));
  await settle();
}
/** The list of lessons as it reads: [text, address]. */
const lessons = () =>
  [...host.querySelectorAll('ol[aria-label="Lessons"] li')].map((li) => [
    (li.textContent ?? "").replace(/\s+/g, " ").trim(),
    li.querySelector("a")?.getAttribute("href"),
  ]);

beforeEach(async () => {
  await wipeData();
  act(() => useProgress.setState({ ...DEFAULT_PROGRESS, hydrated: true }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  window.history.replaceState(null, "", "/");
  delete (navigator as { share?: unknown }).share;
  delete (navigator as { canShare?: unknown }).canShare;
});

describe("AssignmentPage: opening a link", () => {
  it("is prerendered with nothing but its title", () => {
    const html = renderToStaticMarkup(<AssignmentPage />);
    expect(html).toContain("Your assignment");
    expect(html).not.toContain("Ask your teacher");
  });

  it("shows the title, the note, the day and the lessons, with the pupil's own progress", async () => {
    act(() =>
      useProgress.setState({
        units: { "home-fj": learned(), "home-dk": learned({ stars: 0, checkPassed: false, bestAccuracy: 71 }) },
      }),
    );
    await open(`#${codeOf()}`);
    expect(heading("Week 3")).toBeDefined();
    expect(text()).toContain("Ten minutes a day.");
    expect(text()).toContain("Finish by Friday 8 January 2027");
    expect(text()).toContain("1 of 3 lessons done");
    const list = lessons();
    expect(list.map(([, href]) => href)).toEqual([
      "/learn/home-fj/?from=assignment",
      "/learn/home-dk/?from=assignment",
      "/learn/home-sl/?from=assignment",
    ]);
    expect(list[0][0]).toMatch(/F and J.*2 of 3 stars.*Learned.*best accuracy 96%/);
    expect(list[1][0]).toMatch(/D and K.*Not learned yet.*best accuracy 71%/);
    expect(list[2][0]).toMatch(/S and L.*Not started/);
    // The next lesson is the first one that is not done.
    expect(link("Go on with D and K")?.getAttribute("href")).toBe("/learn/home-dk/?from=assignment");
  });

  it("gives no accuracy for a lesson whose scored steps were skipped", async () => {
    act(() => useProgress.setState({ units: { "home-fj": learned({ stars: 0, checkPassed: false, bestAccuracy: 0, bestWpm: 0 }) } }));
    await open(`#${codeOf()}`);
    expect(lessons()[0][0]).toMatch(/F and J.*Not learned yet/);
    expect(text()).not.toContain("best accuracy");
  });

  it("asks for more stars where the teacher did", async () => {
    act(() => useProgress.setState({ units: { "home-fj": learned({ stars: 1 }), "home-dk": learned({ stars: 3 }) } }));
    await open(`#${codeOf({ units: ["home-fj", "home-dk"], stars: 2 })}`);
    expect(text()).toContain("A lesson is done when you have 2 stars in it.");
    expect(text()).toContain("1 of 2 lessons done");
    expect(lessons()[0][0]).toMatch(/Learned, 1 more star to go/);
    expect(link("Go on with F and J")).toBeDefined();
  });

  it("says so when every lesson is done", async () => {
    act(() => useProgress.setState({ units: { "home-fj": learned() } }));
    await open(`#${codeOf({ units: ["home-fj"] })}`);
    expect(text()).toContain("1 of 1 lesson done");
    expect(text()).toContain("You have done every lesson. Now hand in your results.");
  });

  it("remembers the assignment, so the page without a link shows it again", async () => {
    await open(`#${codeOf()}`);
    // Opening a page moves the focus nowhere.
    expect(document.activeElement).toBe(document.body);
    expect(readSaved(await getValue(PUPIL_KEY))?.assignment.title).toBe("Week 3");
    act(() => root.unmount());
    root = createRoot(host);
    await open("");
    expect(heading("Week 3")).toBeDefined();
  });

  it("says to open the teacher's link when there is none", async () => {
    await open("");
    expect(text()).toContain("Open the link your teacher gave you");
    expect(link("Go to the course")?.getAttribute("href")).toBe("/learn/");
  });

  it("says when a link is damaged, and still offers the last assignment", async () => {
    await setValue(PUPIL_KEY, { code: codeOf({ title: "Week 2" }), at: 1 }, 1);
    await open(`#${codeOf().slice(0, -9)}`);
    expect(text()).toContain("This link is not complete");
    expect(heading("Week 3")).toBeUndefined();
    await press(button("Open Week 2 again"));
    // The button is gone: whoever pressed it goes on from the title of what it opened.
    expect(heading("Week 2")).toBeDefined();
    expect(document.activeElement).toBe(heading("Week 2"));
    expect(window.location.hash).toBe("");
    expect(readSaved(await getValue(PUPIL_KEY))?.assignment.title).toBe("Week 2");
  });

  it("says when a link comes from a newer version of the site", async () => {
    await open(`#${codeOf().replace(/^1\./, "2.")}`);
    expect(text()).toContain("This link was made by a newer version of Typid");
  });

  it("opens another link that is put in the address while the page is open", async () => {
    await open(`#${codeOf()}`);
    typeName("Ada");
    await act(async () => {
      window.location.hash = codeOf({ title: "Week 4" });
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await settle();
    expect(heading("Week 4")).toBeDefined();
    // The form starts afresh: what it says about a saved file was about the other assignment.
    expect(nameBox().value).toBe("");
  });

  it("does not take a jump within the page for a damaged link", async () => {
    const main = document.createElement("div");
    main.id = "main";
    document.body.append(main);
    await open(`#${codeOf()}`);
    await act(async () => {
      window.location.hash = "main";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await settle();
    expect(heading("Week 3")).toBeDefined();
    // Nor when the page is loaded again at that address.
    act(() => root.unmount());
    root = createRoot(host);
    await open("#main");
    expect(heading("Week 3")).toBeDefined();
    main.remove();
  });
});

describe("AssignmentPage: handing in", () => {
  let saved: { name: string; blob: Blob }[];
  let click: { mockRestore(): void };

  beforeEach(() => {
    saved = [];
    let blob: Blob | null = null;
    URL.createObjectURL = (made: Blob) => ((blob = made), "blob:x");
    URL.revokeObjectURL = () => {};
    click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      if (this.download && blob) saved.push({ name: this.download, blob });
    });
  });
  afterEach(() => click.mockRestore());

  it("saves a file with the lessons of the assignment and nothing else", async () => {
    act(() => useProgress.setState({ units: { "home-fj": learned(), "top-ei": learned() }, certificateName: "Ada Lovelace" }));
    await db().results.bulkPut([
      { id: "a", at: 1_790_000_000_000, kind: "lesson", mode: "home-fj.3", wpm: 9, raw: 9, accuracy: 96, consistency: null, durationMs: 120_000, chars: [1, 0, 0, 0], info: { unit: "home-fj" }, updatedAt: 1 },
      { id: "b", at: 1_790_000_100_000, kind: "test", mode: "time-30", wpm: 40, raw: 41, accuracy: 96, consistency: null, durationMs: 30_000, chars: [1, 0, 0, 0], updatedAt: 1 },
    ]);
    await open(`#${codeOf({ units: ["home-fj", "home-dk"] })}`);
    typeName("Ada");
    await press(button("Save my results"));
    await settle();

    expect(saved.map((s) => s.name)).toEqual(["typid-ada-week-3.json"]);
    const body = await saved[0].blob.text();
    const read = readResults(body);
    if (!read.ok) throw new Error(read.reason);
    expect(read.file).toMatchObject({ name: "Ada", assignment: { title: "Week 3", stars: 1 } });
    expect(read.file.lessons).toEqual([
      // 120 s = 2 minutes.
      { id: "home-fj", stars: 2, learned: true, accuracy: 96.5, wpm: null, lastAt: 1_790_000_000_000, minutes: 2 },
      { id: "home-dk", stars: 0, learned: false, accuracy: null, wpm: null, lastAt: null, minutes: 0 },
    ]);
    for (const other of ["Lovelace", "top-ei", "time-30", "Ten minutes a day."]) expect(body).not.toContain(other);
    expect(host.querySelector('[role="status"]')?.textContent).toContain("typid-ada-week-3.json");
  });

  it("asks for a name first", async () => {
    await open(`#${codeOf()}`);
    typeName(" \u200b ");
    await press(button("Save my results"));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Type your name first.");
    expect(document.activeElement).toBe(nameBox());
    expect(saved).toEqual([]);
    expect(nameBox().maxLength).toBe(40);
  });

  it("says that a full name is not needed, and what the file holds", async () => {
    await open(`#${codeOf()}`);
    expect(text()).toContain("Type a name your teacher will know. A first name or a nickname is enough: your full name is not needed.");
    expect(text()).toContain(
      "The file holds the name you type here, the title of this assignment, and your stars, accuracy, speed, minutes and dates in its lessons, and nothing else from this browser.",
    );
  });

  it("opens the share sheet where a file can be shared, with saving as the other way", async () => {
    const share = vi.fn(async (_data: ShareData) => {});
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    await open(`#${codeOf()}`);
    typeName("Ada");
    await press(button("Save my results"));
    await settle();
    const file = share.mock.calls[0][0].files![0];
    expect(file.name).toBe("typid-ada-week-3.json");
    expect(readResults(await file.text()).ok).toBe(true);
    expect(saved).toEqual([]);

    await press(button("Save it on this device instead"));
    await settle();
    expect(saved.map((s) => s.name)).toEqual(["typid-ada-week-3.json"]);
  });

  it("saves the file when the share sheet will not take it, and does nothing when it is closed", async () => {
    const share = vi.fn(async (_data: ShareData) => {
      throw new DOMException("no", "NotAllowedError");
    });
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    await open(`#${codeOf()}`);
    typeName("Ada");
    await press(button("Save my results"));
    await settle();
    expect(saved).toHaveLength(1);

    share.mockRejectedValue(new DOMException("closed", "AbortError"));
    await press(button("Save my results"));
    await settle();
    expect(saved).toHaveLength(1);
  });
});
