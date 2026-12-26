// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorTask } from "@/content/curriculum/types";
import { useSettings } from "@/store/settings";
import { EditorExercise } from "./EditorExercise";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WORD: EditorTask = {
  start: "one two|",
  goal: "one |",
  keys: ["Mod", "Backspace"],
  explain: "Delete the last word.",
};
const END: EditorTask = { start: "|abc", goal: "abc|", keys: ["End"], explain: "Go to the end." };
const TAB: EditorTask = { start: "|x", goal: "\t|x", keys: ["Tab"], explain: "Indent the line." };
const UNDO: EditorTask = { start: "keep|", goal: "keep|", keys: ["Mod", "Z"], explain: "Change it, then undo." };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // The test machine may be a Mac; the keys shown must not depend on it.
  useSettings.setState({ legends: "pc" });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function mount(tasks: EditorTask[]) {
  const onDone = vi.fn();
  act(() => root.render(<EditorExercise tasks={tasks} onDone={onDone} />));
  return onDone;
}

const box = () => host.querySelector("textarea") as HTMLTextAreaElement;
const status = () => host.querySelector('[role="status"]')?.textContent ?? "";
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement | undefined;

function press(type: "keydown" | "keyup", init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
  act(() => {
    box().dispatchEvent(event);
  });
  return event;
}

/** Stands in for the browser's own editing: puts the box in a state and reports it. */
function edit(value: string, selectionStart: number, selectionEnd = selectionStart) {
  const el = box();
  el.value = value;
  el.setSelectionRange(selectionStart, selectionEnd);
  act(() => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function click(name: string) {
  act(() => button(name)?.click());
}

describe("EditorExercise", () => {
  it("fills the box from the task's start and puts the cursor there", () => {
    mount([WORD]);
    expect(box().value).toBe("one two");
    expect([box().selectionStart, box().selectionEnd]).toEqual([7, 7]);
    expect(document.activeElement).toBe(box());
  });

  it("selects what the start marks as selected", () => {
    mount([{ ...WORD, start: "one [two]" }]);
    expect([box().selectionStart, box().selectionEnd]).toEqual([4, 7]);
  });

  it("labels the box and describes the goal for screen readers", () => {
    mount([WORD]);
    expect(box().labels?.[0]?.textContent).toBe("Practice box");
    const ids = box().getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(document.getElementById(ids[0])?.textContent).toBe('Goal. The text reads "one ". The cursor is at the end.');
  });

  it("shows the keys for the device", () => {
    mount([WORD]);
    const keys = [...host.querySelectorAll("kbd")].map((k) => k.textContent);
    expect(keys.slice(0, 2)).toEqual(["Ctrl", "Backspace"]);
  });

  it("announces the task as complete when text and cursor match the goal", () => {
    mount([WORD, END]);
    expect(status()).toBe("");
    edit("one ", 4);
    expect(status()).toContain("Task complete");
    expect(button("Next task")).toBeDefined();
    expect(button("Skip")).toBeUndefined();
  });

  it("is not complete while the cursor is in the wrong place", () => {
    mount([WORD]);
    edit("one ", 0);
    expect(status()).toBe("The text is right. Now move the cursor to the same place.");
  });

  it("moves to the next task on Enter once the task is solved", () => {
    mount([WORD, END]);
    edit("one ", 4);
    const enter = press("keydown", { key: "Enter" });
    expect(enter.defaultPrevented).toBe(true);
    expect(box().value).toBe("abc");
    expect(document.activeElement).toBe(box());
    expect(host.textContent).toContain("Task 2 of 2");
  });

  it("leaves Enter alone until the task is solved", () => {
    mount([WORD, END]);
    expect(press("keydown", { key: "Enter" }).defaultPrevented).toBe(false);
    expect(host.textContent).toContain("Task 1 of 2");
  });

  it("does not move on for an Enter that is still held down", () => {
    mount([WORD, END]);
    edit("one ", 4);
    press("keydown", { key: "Enter", repeat: true });
    expect(host.textContent).toContain("Task 1 of 2");
  });

  it("reports how many tasks were solved, once", () => {
    const onDone = mount([WORD, END]);
    edit("one ", 4);
    click("Next task");
    click("Skip");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ completed: 1, total: 2 });
    expect(host.textContent).toContain("You finished 1 of 2 tasks.");
  });

  it("names the last button Finish", () => {
    const onDone = mount([WORD]);
    edit("one ", 4);
    click("Finish");
    expect(onDone).toHaveBeenCalledWith({ completed: 1, total: 1 });
  });

  it("reports straight away when there are no tasks", () => {
    const onDone = mount([]);
    expect(onDone).toHaveBeenCalledWith({ completed: 0, total: 0 });
  });

  it("restores the start on Reset", () => {
    mount([WORD]);
    edit("on", 2);
    click("Reset");
    expect(box().value).toBe("one two");
    expect([box().selectionStart, box().selectionEnd]).toEqual([7, 7]);
    expect(document.activeElement).toBe(box());
  });

  it("puts the keys in words on Show me, and goes back to the box", () => {
    mount([WORD]);
    click("Show me");
    expect(host.textContent).toContain("Hold Ctrl and press Backspace.");
    expect(button("Show me")?.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(box());
  });

  it("types a tab on Tab when the task teaches Tab", () => {
    mount([TAB]);
    const tab = press("keydown", { key: "Tab" });
    expect(tab.defaultPrevented).toBe(true);
    expect(box().value).toBe("\tx");
    expect(status()).toContain("Task complete");
    expect(host.textContent).toContain("types a tab in this box");
  });

  it("lets Shift + Tab move focus even in a Tab task", () => {
    mount([TAB]);
    expect(press("keydown", { key: "Tab", shiftKey: true }).defaultPrevented).toBe(false);
    expect(box().value).toBe("x");
  });

  it("lets Tab move focus in every other task", () => {
    mount([WORD]);
    expect(press("keydown", { key: "Tab" }).defaultPrevented).toBe(false);
    expect(box().value).toBe("one two");
  });

  it("lets Tab move focus once a Tab task is solved", () => {
    mount([TAB]);
    press("keydown", { key: "Tab" });
    expect(press("keydown", { key: "Tab" }).defaultPrevented).toBe(false);
    expect(box().value).toBe("\tx");
  });

  it("leaves the box on Esc and keeps the key to itself", () => {
    mount([WORD]);
    const outside = vi.fn();
    document.addEventListener("keydown", outside);
    press("keydown", { key: "Escape" });
    document.removeEventListener("keydown", outside);
    expect(document.activeElement).not.toBe(box());
    expect(outside).not.toHaveBeenCalled();
    expect(host.textContent).toContain("to leave the box");
  });

  it("stops Cmd + arrow on a button from going back a page, and returns to the box", () => {
    mount([WORD]);
    const reset = button("Reset") as HTMLButtonElement;
    reset.focus();
    const back = new KeyboardEvent("keydown", { key: "ArrowLeft", metaKey: true, bubbles: true, cancelable: true });
    act(() => {
      reset.dispatchEvent(back);
    });
    expect(back.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(box());
  });

  it("leaves Cmd + arrow alone inside the box, where it moves the cursor", () => {
    mount([WORD]);
    expect(press("keydown", { key: "ArrowLeft", metaKey: true }).defaultPrevented).toBe(false);
  });

  it("judges a cursor move when the key comes up", () => {
    mount([END]);
    box().setSelectionRange(3, 3);
    press("keydown", { key: "ArrowRight" });
    expect(status()).toBe("");
    press("keyup", { key: "ArrowRight" });
    expect(status()).toContain("Task complete");
  });

  it("waits for a held key to come up before judging a selection", () => {
    mount([{ ...END, goal: "[abc]" }]);
    press("keydown", { key: "ArrowRight", shiftKey: true });
    box().setSelectionRange(0, 3);
    act(() => {
      box().dispatchEvent(new Event("select", { bubbles: true }));
    });
    expect(status()).toBe("");
    press("keyup", { key: "ArrowRight", shiftKey: true });
    expect(status()).toContain("Task complete");
  });

  it("judges a click", () => {
    mount([END]);
    box().setSelectionRange(3, 3);
    act(() => box().click());
    expect(status()).toContain("Task complete");
  });

  it("does not count a goal equal to the start until the box has changed", () => {
    mount([UNDO]);
    act(() => box().click());
    expect(status()).toBe("");
    edit("kee", 3);
    expect(status()).toBe("");
    edit("keep", 4);
    expect(status()).toContain("Task complete");
  });
});
