// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getValue, setValue, wipeData } from "@/store/db";
import { makeAssignment, readAssignment } from "./assignment";
import type { ResultsFile } from "./results";
import { TEACHER_KEY, readSavedList } from "./saved";
import { TeacherPage } from "./TeacherPage";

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
/** The field whose label starts with these words. */
function field<T extends HTMLElement = HTMLInputElement>(label: string): T {
  const found = [...host.querySelectorAll("label")].find((l) => nameOf(l).startsWith(label));
  const el = found && document.getElementById(found.htmlFor);
  if (!el) throw new Error(`no field ${label}`);
  return el as T;
}
/** Types into a field the way a browser reports it. */
function fill(label: string, value: string) {
  const el = field<HTMLInputElement | HTMLTextAreaElement>(label);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (el: HTMLElement | undefined) => act(async () => el!.click());
const alertText = () => host.querySelector('[role="alert"]')?.textContent;
/** A day that is half typed, or in no calendar: a browser says that the field is wrong and gives no value. */
const unreadable = (bad: boolean) =>
  Object.defineProperty(field("Finish by"), "validity", { configurable: true, value: { badInput: bad } });
const text = () => (host.textContent ?? "").replace(/\s+/g, " ");
const shownLink = () => field("Link to the assignment").value;
/** The assignment in the link on the page. */
function linked() {
  const read = readAssignment(new URL(shownLink()).hash);
  if (!read.ok) throw new Error(read.reason);
  return read.assignment;
}

async function show() {
  await act(async () => root.render(<TeacherPage />));
  await settle();
}

/** Fills in a title and two lessons and makes the link. */
async function makeWeek3() {
  fill("Title", "Week 3");
  await press(button("Lessons in Home row"));
  await press(field("6 F and J"));
  await press(field("7 D and K"));
  await press(button("Make the link"));
  await settle();
}

beforeEach(async () => {
  await wipeData();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete (navigator as { share?: unknown }).share;
  delete (navigator as { clipboard?: unknown }).clipboard;
});

const DUE_PROBLEM = "That day is not complete or not in the calendar. Check the day, the month and all four digits of the year.";

describe("TeacherPage: making an assignment", () => {
  it("is the same page when it is prerendered, with no link and no saved assignments", () => {
    const html = renderToStaticMarkup(<TeacherPage />);
    expect(html).toContain("Make the link");
    expect(html).not.toContain("Link to the assignment");
  });

  it("says what pupils on a shared computer do, in the words of their page", () => {
    const html = renderToStaticMarkup(<TeacherPage />);
    expect(html).toContain("Do pupils share a computer? On the assignment page the next pupil presses");
    const page = readFileSync("src/features/teacher/AssignmentPage.tsx", "utf8");
    for (const place of [html, page]) expect(place).toContain("I am someone else");
  });

  it("makes a link that holds what was filled in", async () => {
    await show();
    fill("Note for your pupils", "Ten minutes a day.");
    fill("Finish by", "2027-01-08");
    await press(named('[role="radio"]', "2 stars"));
    await makeWeek3();
    expect(new URL(shownLink()).pathname).toBe("/assignment/");
    expect(linked()).toMatchObject({
      title: "Week 3",
      note: "Ten minutes a day.",
      due: "2027-01-08",
      stars: 2,
      units: ["home-fj", "home-dk"],
    });
    expect(link("See it as a pupil (opens a new tab)")?.getAttribute("href")).toBe(`/assignment/${new URL(shownLink()).hash}`);
    expect(document.activeElement?.textContent).toBe("Your link is ready");
  });

  it("says how many lessons are picked and how long they take", async () => {
    await show();
    expect(text()).toContain("No lessons picked yet");
    await press(button("Lessons in Home row"));
    await press(field("6 F and J"));
    expect(text()).toContain("1 lesson, about 9 minutes");
    await press(field("7 D and K"));
    // 9 + 10 = 19 minutes.
    expect(text()).toContain("2 lessons, about 19 minutes");
  });

  it("picks and clears a whole stage with one checkbox, which shows when only some are picked", async () => {
    await show();
    const stage = field("Home row");
    await press(stage);
    // Stage 1 has seven lessons: 9 + 10 + 10 + 12 + 10 + 13 + 8 = 72 minutes.
    expect(text()).toContain("7 lessons, about 72 minutes");
    expect([stage.checked, stage.indeterminate]).toEqual([true, false]);

    await press(button("Lessons in Home row"));
    await press(field("6 F and J"));
    expect(text()).toContain("6 lessons, about 63 minutes");
    expect([stage.checked, stage.indeterminate]).toEqual([false, true]);

    await press(stage);
    expect(text()).toContain("7 lessons, about 72 minutes");
    await press(stage);
    expect(text()).toContain("No lessons picked yet");
    expect([stage.checked, stage.indeterminate]).toEqual([false, false]);
  });

  it("says what is missing instead of making a link, and goes to the title when that is it", async () => {
    await show();
    await press(button("Make the link"));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Give the assignment a title.");
    expect(document.activeElement).toBe(field("Title"));
    fill("Title", "Week 3");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await press(button("Make the link"));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Pick at least one lesson.");

    // The first six stages hold 5 + 7 + 8 + 8 + 8 + 7 = 43 lessons, three too many.
    for (const stage of ["Know your keyboard", "Home row", "Top row", "Bottom row", "Capitals and punctuation", "Editing keys"]) {
      await press(field(stage));
    }
    await press(button("Make the link"));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("Pick at most 40 lessons. You have 43.");
  });

  it("makes no link while the day is half typed or in no calendar, and goes to the day", async () => {
    await show();
    unreadable(true);
    await makeWeek3();
    expect(alertText()).toBe(DUE_PROBLEM);
    expect(document.activeElement).toBe(field("Finish by"));
    expect(field("Finish by").getAttribute("aria-invalid")).toBe("true");
    expect(text()).not.toContain("Your link is ready");
    expect(await getValue(TEACHER_KEY)).toBeUndefined();

    unreadable(false);
    fill("Finish by", "2027-01-08");
    expect(alertText()).toBeUndefined();
    await press(button("Make the link"));
    expect(linked().due).toBe("2027-01-08");
  });

  it("makes no link for a year typed with two digits, and goes to the day", async () => {
    await show();
    fill("Finish by", "0027-01-08");
    await makeWeek3();
    expect(alertText()).toBe(DUE_PROBLEM);
    expect(document.activeElement).toBe(field("Finish by"));
    expect(text()).not.toContain("Your link is ready");
  });

  it("takes the link away when a day is left half typed, which a browser does not report as a change", async () => {
    await show();
    await makeWeek3();
    act(() => field("Finish by").focus());
    unreadable(true);
    act(() => field("Title").focus());
    expect(text()).not.toContain("Your link is ready");
    expect(alertText()).toBe(DUE_PROBLEM);

    // Emptied again, it is no longer wrong.
    act(() => field("Finish by").focus());
    unreadable(false);
    act(() => field("Title").focus());
    expect(alertText()).toBeUndefined();
  });

  it("does not leave a half-typed day in the field when another assignment is opened", async () => {
    await show();
    await makeWeek3();
    const before = field("Finish by");
    await press(button("Open Week 3"));
    // Such a day has no value that could be set to empty, so the field itself is a new one.
    expect(field("Finish by")).not.toBe(before);
    expect(text()).toContain("Your link is ready");
  });

  it("takes the link away once something is changed, because it is no longer the link of this assignment", async () => {
    await show();
    await makeWeek3();
    const before = shownLink();
    fill("Title", "Week 4");
    expect(text()).not.toContain("Your link is ready");
    await press(button("Make the link"));
    expect(shownLink()).not.toBe(before);
    expect(linked().title).toBe("Week 4");
  });

  it("copies the link, and selects it where the browser does not allow copying", async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    await show();
    await makeWeek3();
    await press(button("Copy the link"));
    expect(writeText).toHaveBeenCalledWith(shownLink());

    writeText.mockRejectedValue(new Error("NotAllowedError"));
    await press(button("Copy the link"));
    const box = field("Link to the assignment");
    expect(document.activeElement).toBe(box);
    expect(box.value.slice(box.selectionStart!, box.selectionEnd!)).toBe(box.value);
  });

  it("offers Send only where the device can share, and gives it the title and the link", async () => {
    await show();
    await makeWeek3();
    expect(button("Send")).toBeUndefined();
    act(() => root.unmount());

    const share = vi.fn(async (_data: ShareData) => {});
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    root = createRoot(host);
    await show();
    await makeWeek3();
    await press(button("Send"));
    expect(share).toHaveBeenCalledWith({ title: "Week 3", text: "Your typing assignment: Week 3", url: shownLink() });
  });

  it("remembers the assignment, and opens it again with its link", async () => {
    await show();
    await makeWeek3();
    const first = shownLink();
    expect(readSavedList(await getValue(TEACHER_KEY)).map((s) => s.assignment.title)).toEqual(["Week 3"]);
    act(() => root.unmount());

    root = createRoot(host);
    await show();
    expect(text()).toContain("Your last assignments");
    await press(button("Open Week 3"));
    expect(field("Title").value).toBe("Week 3");
    expect(field("6 F and J").checked).toBe(true);
    expect(shownLink()).toBe(first);
  });
});

describe("TeacherPage: collecting the results", () => {
  function resultsOf(name: string, patch: Partial<ResultsFile> = {}): ResultsFile {
    const lesson = (id: string, stars: 0 | 3) => ({
      id,
      stars,
      learned: stars > 0,
      accuracy: stars > 0 ? 97.6 : null,
      wpm: null,
      lastAt: stars > 0 ? Date.UTC(2026, 11, 26) : null,
      minutes: stars > 0 ? 6.4 : 0,
    });
    return {
      what: "typid-assignment-results",
      version: 1,
      assignment: { id: "3k.1abc", title: "Week 3", stars: 1 },
      name,
      madeAt: Date.UTC(2026, 11, 27, 12),
      lessons: [lesson("home-fj", 3), lesson("home-dk", name === "Ada" ? 3 : 0)],
      ...patch,
    };
  }
  const fileOf = (name: string, body: string) => new File([body], name, { type: "application/json" });
  const pupil = (name: string, patch: Partial<ResultsFile> = {}) => fileOf(`typid-${name}.json`, JSON.stringify(resultsOf(name, patch)));

  async function choose(...files: File[]) {
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { configurable: true, value: files });
    await act(async () => void input.dispatchEvent(new Event("change", { bubbles: true })));
    await settle(50);
  }
  /** What a screen reader hears in each cell of a row. */
  const cells = (row: Element) =>
    [...row.querySelectorAll("th, td")].map((cell) => {
      const copy = cell.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((el) => el.remove());
      return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
    });
  const table = (title: string) => {
    const region = named('[role="region"]', `Results of ${title}`);
    if (!region) throw new Error(`no table ${title}`);
    return { region, rows: [...region.querySelectorAll("tbody tr")].map(cells), head: cells(region.querySelector("thead tr")!) };
  };

  it("takes many files at once", async () => {
    await show();
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.multiple).toBe(true);
    const clicked = vi.spyOn(input, "click").mockImplementation(() => {});
    await press(button("Choose files"));
    expect(clicked).toHaveBeenCalled();
  });

  it("shows one row for each pupil, and who is finished", async () => {
    await show();
    await choose(pupil("Sam"), pupil("Ada"));
    const { region, head, rows } = table("Week 3");
    expect(head.slice(0, 4)).toEqual(["Name", "Done", "6 F and J", "7 D and K"]);
    expect(rows.map((r) => r.slice(0, 4))).toEqual([
      ["Ada", "2 of 2", "3 stars97%", "3 stars97%"],
      ["Sam", "1 of 2", "3 stars97%", "Not done"],
    ]);
    // 6.4 + 6.4 = 12.8, shown as 13 whole minutes.
    expect(rows.map((r) => r[4])).toEqual(["13", "6"]);
    expect(rows[0][5]).toMatch(/^27 Dec 2026, \d\d:\d\d$/);
    expect(text()).toContain("Finished: 1 of 2 pupils.");
    expect(text()).toContain("These files are not proof: a pupil who knows how can change one.");
    // The table scrolls in its own box, which the keyboard can reach.
    expect(region.tabIndex).toBe(0);
    expect(region.querySelectorAll('tbody th[scope="row"]')).toHaveLength(2);
  });

  it("lists a file it cannot read by name, with the reason", async () => {
    await show();
    await choose(fileOf("holiday.txt", "hello"), pupil("Ada"));
    expect(text()).toContain("holiday.txt");
    expect(text()).toContain("This is not a results file from Typid.");
    expect(table("Week 3").rows).toHaveLength(1);
  });

  it("adds files to the ones that are open, and says when a newer one took the place of another", async () => {
    await show();
    await choose(pupil("Ada", { madeAt: Date.UTC(2026, 11, 20) }));
    await choose(pupil("Ada"), pupil("Sam"));
    expect(table("Week 3").rows).toHaveLength(2);
    expect(text()).toContain("There is more than one file from Ada. Only the newest one counts.");
  });

  it("shows the files of another assignment under their own title", async () => {
    await show();
    await choose(pupil("Ada"), pupil("Sam"), pupil("Kim", { assignment: { id: "2z.old", title: "Week 2", stars: 1 } }));
    expect(table("Week 3").rows.map((r) => r[0])).toEqual(["Ada", "Sam"]);
    expect(table("Week 2").rows.map((r) => r[0])).toEqual(["Kim"]);
  });

  it("takes files that are dropped on it, and keeps the browser from opening one dropped beside it", async () => {
    await show();
    const zone = button("Choose files")!.closest("[data-drop]")!;
    const drop = (target: EventTarget) => {
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: { files: [pupil("Ada")], types: ["Files"] } });
      target.dispatchEvent(event);
      return event;
    };
    await act(async () => void drop(zone));
    await settle(50);
    expect(table("Week 3").rows.map((r) => r[0])).toEqual(["Ada"]);
    expect(drop(document.body).defaultPrevented).toBe(true);
  });

  it("goes by the lessons of the assignment this browser made, whatever a file says", async () => {
    const made = makeAssignment({ title: "Week 3", note: "", due: null, units: ["home-fj", "home-dk", "home-sl"], stars: 1 });
    if (!made.ok) throw new Error(made.problem);
    await setValue(TEACHER_KEY, [{ code: made.code, at: 1 }], 1);
    await show();
    await choose(pupil("Ada", { assignment: { id: made.assignment.id, title: "Changed", stars: 1 } }));
    expect(table("Week 3").rows[0].slice(0, 2)).toEqual(["Ada", "2 of 3"]);
  });

  it("says when a lesson of the files is not in this copy of the site, and does not call that pupil finished", async () => {
    await show();
    const ada = resultsOf("Ada");
    const more = { ...ada.lessons[0], id: "brand-new-lesson", stars: 0 as const, learned: false, accuracy: null };
    await choose(pupil("Ada", { lessons: [...ada.lessons, more] }));
    expect(table("Week 3").rows[0].slice(0, 2)).toEqual(["Ada", "2 of 3"]);
    expect(text()).toContain("Finished: 0 of 1 pupil.");
    expect(text()).toContain("1 lesson of this assignment is not in this copy of Typid, so it has no column.");
  });

  it("says nothing about missing lessons when there are none", async () => {
    await show();
    await choose(pupil("Ada"));
    expect(text()).not.toContain("not in this copy");
  });

  it("clears the table when asked", async () => {
    await show();
    await choose(pupil("Ada"), fileOf("holiday.txt", "hello"));
    await press(button("Clear the table"));
    expect(named('[role="region"]', "Results of Week 3")).toBeUndefined();
    expect(text()).not.toContain("holiday.txt");
    // The button is gone with the table: the next thing to do is to choose files.
    expect(document.activeElement).toBe(button("Choose files"));
  });

  it("saves the table for a spreadsheet", async () => {
    let saved: Blob | null = null;
    let name = "";
    URL.createObjectURL = (blob: Blob) => ((saved = blob), "blob:x");
    URL.revokeObjectURL = () => {};
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    await show();
    await choose(pupil("Ada"));
    await press(button("Save as a spreadsheet"));
    click.mockRestore();
    expect(name).toBe("typid-week-3.csv");
    expect(await saved!.text()).toContain("\r\nAda,2,2,12.8,");
  });
});
