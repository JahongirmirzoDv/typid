// @vitest-environment jsdom
/**
 * The "Undo and redo" tasks, played in the real practice editor.
 *
 * jsdom has no undo of its own, so `edit` stands in for the browser: it puts
 * the box in the state a real browser leaves it in after each key (checked in
 * Chromium) and lets the editor judge it.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EditorExercise } from "@/features/editor-sim/EditorExercise";
import { useSettings } from "@/store/settings";
import { buildUnit } from "./build";
import type { EditorStep } from "./types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const step = buildUnit("editing-select-copy-paste").steps.find(
  (s): s is EditorStep => s.kind === "editor" && s.title === "Undo and redo",
) as EditorStep;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  useSettings.setState({ legends: "pc" });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<EditorExercise tasks={step.tasks} onDone={() => {}} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const box = () => host.querySelector("textarea") as HTMLTextAreaElement;
const status = () => host.querySelector('[role="status"]')?.textContent ?? "";
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement | undefined;

/** What the box holds after a key that changes the text. */
function edit(value: string, selectionStart: number, selectionEnd = selectionStart) {
  const el = box();
  el.value = value;
  el.setSelectionRange(selectionStart, selectionEnd);
  act(() => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** A key that only moves the cursor. */
function moveCursor(key: string, to: number) {
  const el = box();
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    el.setSelectionRange(to, to);
    el.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }));
  });
}

describe("the undo task", () => {
  const NOTE = "A very important note";

  it("starts with the note selected", () => {
    expect(box().value).toBe(NOTE);
    expect([box().selectionStart, box().selectionEnd]).toEqual([0, NOTE.length]);
  });

  it("is complete after delete and undo, with the note selected again as Chromium leaves it", () => {
    edit("", 0);
    expect(status()).toBe("");
    edit(NOTE, 0, NOTE.length);
    expect(status()).toContain("Task complete");
  });

  it("is complete after delete and undo when the cursor ends up after the note", () => {
    edit("", 0);
    edit(NOTE, NOTE.length);
    expect(status()).toContain("Task complete");
  });

  it("cannot be passed by moving the cursor, with nothing deleted and nothing undone", () => {
    moveCursor("ArrowRight", NOTE.length);
    expect(status()).toBe("");
    expect(button("Next task")).toBeUndefined();
  });
});

describe("the redo task", () => {
  beforeEach(() => {
    // Task 1: delete, undo, on to the next.
    edit("", 0);
    edit("A very important note", 0, 21);
    act(() => button("Next task")?.click());
  });

  it("stays open while eggs is typed, undone and redone, and ends when the list is finished", () => {
    expect(box().value).toBe("Shopping: milk");

    edit("Shopping: milk, eggs", 20);
    // Not complete yet, so the box still takes undo and redo.
    expect(status()).toBe("");
    expect(button("Reset")).toBeDefined();

    edit("Shopping: milk", 14);
    expect(status()).toBe("");
    edit("Shopping: milk, eggs", 20);
    expect(status()).toBe("");

    edit("Shopping: milk, eggs, tea", 25);
    expect(status()).toContain("Task complete");
  });
});
