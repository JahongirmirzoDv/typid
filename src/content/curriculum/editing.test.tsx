// @vitest-environment jsdom
/**
 * The "Undo and redo" tasks, played in the real practice editor, and a check
 * that every task judged on a shortcut asks for that shortcut in its words.
 *
 * jsdom has no undo of its own, so `edit` stands in for the browser: it puts
 * the box in the state a real browser leaves it in after each key (checked in
 * Chromium), names the kind of change as a browser does, and lets the editor
 * judge it.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EditorExercise } from "@/features/editor-sim/EditorExercise";
import { taughtActions } from "@/features/editor-sim/keys";
import { useSettings } from "@/store/settings";
import { buildAllUnits, buildUnit } from "./build";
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

/** What the box holds after a key that changes the text, and the browser's name for that kind of change. */
function edit(value: string, selectionStart: number, selectionEnd = selectionStart, inputType = "insertText") {
  const el = box();
  el.value = value;
  el.setSelectionRange(selectionStart, selectionEnd);
  act(() => {
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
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
    edit("", 0, 0, "deleteContentBackward");
    expect(status()).toBe("");
    edit(NOTE, 0, NOTE.length, "historyUndo");
    expect(status()).toContain("Task complete");
  });

  it("is complete after delete and undo when the cursor ends up after the note", () => {
    edit("", 0, 0, "deleteContentBackward");
    edit(NOTE, NOTE.length, NOTE.length, "historyUndo");
    expect(status()).toContain("Task complete");
  });

  it("cannot be passed by typing the note again where undo was wanted", () => {
    edit("", 0, 0, "deleteContentBackward");
    edit(NOTE, NOTE.length);
    expect(status()).toBe("The text is right. Now use undo: press Reset and try again.");
    expect(button("Next task")).toBeUndefined();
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
    edit("", 0, 0, "deleteContentBackward");
    edit("A very important note", 0, 21, "historyUndo");
    act(() => button("Next task")?.click());
  });

  it("stays open while eggs is typed, undone and redone, and ends when the list is finished", () => {
    expect(box().value).toBe("Shopping: milk");

    edit("Shopping: milk, eggs", 20);
    // Not complete yet, so the box still takes undo and redo.
    expect(status()).toBe("");
    expect(button("Reset")).toBeDefined();

    edit("Shopping: milk", 14, 14, "historyUndo");
    expect(status()).toBe("");
    edit("Shopping: milk, eggs", 20, 20, "historyRedo");
    expect(status()).toBe("");

    edit("Shopping: milk, eggs, tea", 25);
    expect(status()).toContain("Task complete");
  });

  it("cannot be passed by typing the whole list, with nothing undone or redone", () => {
    edit("Shopping: milk, eggs, tea", 25);
    expect(status()).toBe("The text is right. Now use undo and redo: press Reset and try again.");
    expect(button("Next task")).toBeUndefined();
  });
});

describe("the third undo task", () => {
  const task = step.tasks[2];
  const WRONG_STATUS = "The text is right. Now use undo: press Reset and try again.";

  beforeEach(() => {
    // Task 1: delete, undo. Task 2: eggs, undo, redo, tea.
    edit("", 0, 0, "deleteContentBackward");
    edit("A very important note", 0, 21, "historyUndo");
    act(() => button("Next task")?.click());
    edit("Shopping: milk, eggs", 20);
    edit("Shopping: milk", 14, 14, "historyUndo");
    edit("Shopping: milk, eggs", 20, 20, "historyRedo");
    edit("Shopping: milk, eggs, tea", 25);
    act(() => button("Next task")?.click());
  });

  it("asks for the undo it is judged on, in the words the learner reads", () => {
    expect(box().value).toBe("Draft one");
    expect(taughtActions(task.keys)).toEqual(["undo"]);
    // Undo is one of the things to do, in order, and not a choice ("use undo if you go too far").
    expect(task.explain).toContain("Delete the whole line, then undo to bring it back.");
    expect(task.explain).toMatch(/press the right arrow, then change only the last word\.$/);
    expect(host.textContent).toContain(task.explain);
  });

  it("lists the keys in the order its words use them", () => {
    expect(task.keys).toEqual(["Backspace", "Mod", "Z", "→"]);
  });

  it("is complete when done as its words say, where undo brings the line back selected", () => {
    // Backspace from the end: nine characters go, one at a time.
    for (let n = 8; n >= 0; n--) edit("Draft one".slice(0, n), n, n, "deleteContentBackward");
    expect(box().value).toBe("");
    // One undo brings back the whole line. Chromium selects what came back.
    edit("Draft one", 0, 9, "historyUndo");
    expect(status()).toBe("");
    // The right arrow lets go of the selection and leaves the cursor at the end.
    moveCursor("ArrowRight", 9);
    expect(status()).toBe("");
    for (let n = 8; n >= 6; n--) edit("Draft one".slice(0, n), n, n, "deleteContentBackward");
    edit("Draft t", 7);
    edit("Draft tw", 8);
    expect(status()).toBe("");
    edit("Draft two", 9);
    expect(status()).toContain("Task complete");
  });

  it("is complete when done as its words say, where undo leaves the cursor after the line", () => {
    for (let n = 8; n >= 0; n--) edit("Draft one".slice(0, n), n, n, "deleteContentBackward");
    edit("Draft one", 9, 9, "historyUndo");
    // The right arrow has nowhere to go, and does no harm.
    moveCursor("ArrowRight", 9);
    for (let n = 8; n >= 6; n--) edit("Draft one".slice(0, n), n, n, "deleteContentBackward");
    edit("Draft two", 9);
    expect(status()).toContain("Task complete");
  });

  it("is complete when the line was deleted in one go with select all", () => {
    edit("", 0, 0, "deleteContentBackward");
    edit("Draft one", 0, 9, "historyUndo");
    moveCursor("ArrowRight", 9);
    for (let n = 8; n >= 6; n--) edit("Draft one".slice(0, n), n, n, "deleteContentBackward");
    edit("Draft two", 9);
    expect(status()).toContain("Task complete");
  });

  it("is not complete when the word is changed with no undo, which its words no longer allow", () => {
    for (let n = 8; n >= 6; n--) edit("Draft one".slice(0, n), n, n, "deleteContentBackward");
    edit("Draft two", 9);
    expect(status()).toBe(WRONG_STATUS);
    expect(button("Next task")).toBeUndefined();
  });
});

describe("every editing task that is judged on a shortcut", () => {
  const WORDS = { undo: "undo", redo: "redo", copy: "copy", cut: "cut", paste: "paste" } as const;
  const tasks = buildAllUnits()
    .filter((u) => u.stage === "editing")
    .flatMap((u) => u.steps)
    .filter((s): s is EditorStep => s.kind === "editor")
    .flatMap((s) => s.tasks);

  it("tells the learner to use it, and never leaves it as a choice", () => {
    let judged = 0;
    for (const t of tasks) {
      for (const action of taughtActions(t.keys)) {
        if (!(action in WORDS)) continue;
        judged++;
        const word = WORDS[action as keyof typeof WORDS];
        // The words name the action...
        expect(t.explain).toMatch(new RegExp(`\\b${word}\\b`, "i"));
        // ...and never as something to do only if it is needed ("use undo if you go too far").
        expect(t.explain).not.toMatch(new RegExp(`\\b${word}\\b[^.]*\\bif\\b`, "i"));
      }
    }
    // 2 + 2 + 2 for copy, cut and paste, then undo, undo + redo, undo: 10 in all.
    expect(judged).toBe(10);
  });
});
