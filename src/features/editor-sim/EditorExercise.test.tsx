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

/**
 * Stands in for the browser's own editing: puts the box in a state and reports it, with
 * the browser's name for the kind of change (`inputType`). Plain typing unless told otherwise.
 */
function edit(value: string, selectionStart: number, inputType = "insertText", selectionEnd = selectionStart) {
  const el = box();
  el.value = value;
  el.setSelectionRange(selectionStart, selectionEnd);
  act(() => {
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
  });
}

/** What Ctrl + Backspace does to the box of the WORD task, as a browser reports it. */
const deleteWord = () => edit("one ", 4, "deleteWordBackward");

/** Copy, cut or paste, however it was asked for. A cut or a paste then changes the text. */
function clipboard(type: "copy" | "cut" | "paste") {
  act(() => {
    box().dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
  });
}

/** An edit the learner tries to make; cancelled when the box takes no more changes. */
function tryToEdit(): boolean {
  const event = new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertText", data: "x" });
  act(() => {
    box().dispatchEvent(event);
  });
  return !event.defaultPrevented;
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

  it("brings the way on into view when a task is solved, above buttons that stay at the foot of the window", () => {
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element, how) {
      if (typeof how === "object" && how.block === "nearest") seen.push(this.textContent ?? "");
    };
    try {
      mount([WORD, END]);
      expect(seen).toEqual([]);
      deleteWord();
      expect(seen).toHaveLength(1);
      expect(seen[0]).toContain("Next task");
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it("announces the task as complete when text and cursor match the goal", () => {
    mount([WORD, END]);
    expect(status()).toBe("");
    deleteWord();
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
    deleteWord();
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
    deleteWord();
    press("keydown", { key: "Enter", repeat: true });
    expect(host.textContent).toContain("Task 1 of 2");
  });

  it("reports how many tasks were solved, once", () => {
    const onDone = mount([WORD, END]);
    deleteWord();
    click("Next task");
    click("Skip");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ completed: 1, total: 2 });
    expect(host.textContent).toContain("You finished 1 of 2 tasks.");
  });

  it("names the last button Finish", () => {
    const onDone = mount([WORD]);
    deleteWord();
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
    edit("kee", 3, "deleteContentBackward");
    expect(status()).toBe("");
    edit("keep", 4, "historyUndo");
    expect(status()).toContain("Task complete");
  });
});

describe("EditorExercise shortcuts that must really be used", () => {
  const NOTE: EditorTask = { start: "[note]", goal: "note", keys: ["Backspace", "Mod", "Z"], explain: "Delete it, then undo." };
  const LIST: EditorTask = { start: "a|", goal: "a, b, c", keys: ["Mod", "Z", "Mod", "Y"], explain: "Add b, undo, redo, add c." };
  const COPY: EditorTask = { start: "[ha ]", goal: "ha ha |", keys: ["Mod", "C", "→", "Mod", "V"], explain: "Copy and paste." };
  const CUT: EditorTask = { start: "[b ]a", goal: "a b |", keys: ["Mod", "X", "→", "Mod", "V"], explain: "Cut and paste." };

  it("does not pass an undo task when the text is typed back by hand", () => {
    mount([NOTE, END]);
    edit("", 0, "deleteContentBackward");
    edit("note", 4);
    expect(status()).toBe("The text is right. Now use undo: press Reset and try again.");
    expect(button("Next task")).toBeUndefined();
    expect(button("Reset")).toBeDefined();
  });

  it("passes an undo task once undo has brought the text back", () => {
    mount([NOTE, END]);
    edit("", 0, "deleteContentBackward");
    expect(status()).toBe("");
    edit("note", 0, "historyUndo", 4);
    expect(status()).toContain("Task complete");
    expect(button("Next task")).toBeDefined();
  });

  it("does not pass an undo and redo task when the whole goal is typed", () => {
    mount([LIST]);
    edit("a, b, c", 7);
    expect(status()).toBe("The text is right. Now use undo and redo: press Reset and try again.");
    expect(button("Finish")).toBeUndefined();
  });

  it("keeps the box open for undo and redo after the text is right, and passes once both are used", () => {
    mount([LIST]);
    edit("a, b, c", 7);
    // Not solved, so the box still takes changes.
    expect(tryToEdit()).toBe(true);
    edit("a", 1, "historyUndo");
    expect(status()).toBe("");
    edit("a, b, c", 7, "historyRedo");
    expect(status()).toContain("Task complete");
  });

  it("asks only for the shortcut that is still missing", () => {
    mount([LIST]);
    edit("a, b", 4);
    edit("a", 1, "historyUndo");
    // Typed again by hand where redo was wanted.
    edit("a, b, c", 7);
    expect(status()).toBe("The text is right. Now use redo: press Reset and try again.");
  });

  it("passes the undo and redo task done as it says: add, undo, redo, add", () => {
    mount([LIST]);
    edit("a, b", 4);
    edit("a", 1, "historyUndo");
    edit("a, b", 4, "historyRedo");
    expect(status()).toBe("");
    edit("a, b, c", 7);
    expect(status()).toContain("Task complete");
  });

  it("does not pass a copy and paste task when the text is typed", () => {
    mount([COPY]);
    edit("ha ha ", 6);
    expect(status()).toBe("The text is right. Now use copy and paste: press Reset and try again.");
  });

  it("passes a copy and paste task once both were used", () => {
    mount([COPY]);
    clipboard("copy");
    box().setSelectionRange(3, 3);
    clipboard("paste");
    edit("ha ha ", 6, "insertFromPaste");
    expect(status()).toContain("Task complete");
  });

  it("wants cut, not copy, in a task that teaches cut", () => {
    mount([CUT]);
    clipboard("copy");
    edit("a", 0, "deleteContentBackward");
    clipboard("paste");
    edit("a b ", 4, "insertFromPaste");
    expect(status()).toBe("The text is right. Now use cut: press Reset and try again.");
  });

  it("passes a cut and paste task once both were used", () => {
    mount([CUT]);
    clipboard("cut");
    edit("a", 0, "deleteByCut");
    clipboard("paste");
    edit("a b ", 4, "insertFromPaste");
    expect(status()).toContain("Task complete");
  });

  it("is solved by a copy that comes last, when everything else is already right", () => {
    mount([COPY]);
    clipboard("paste");
    edit("ha ha ", 6, "insertFromPaste");
    expect(status()).toBe("The text is right. Now use copy: press Reset and try again.");
    clipboard("copy");
    expect(status()).toContain("Task complete");
  });

  it("does not pass a delete-by-word task done one letter at a time", () => {
    mount([WORD]);
    edit("one tw", 6, "deleteContentBackward");
    edit("one t", 5, "deleteContentBackward");
    edit("one ", 4, "deleteContentBackward");
    expect(status()).toBe("The text is right. Now use the keys that delete a whole word: press Reset and try again.");
    expect(button("Finish")).toBeUndefined();
  });

  it("says where the cursor goes before it asks for the shortcut", () => {
    mount([WORD]);
    edit("one ", 0, "deleteContentBackward");
    expect(status()).toBe("The text is right. Now move the cursor to the same place.");
  });

  it("forgets what was used when the task is reset", () => {
    mount([NOTE]);
    edit("", 0, "deleteContentBackward");
    edit("no", 0, "historyUndo");
    click("Reset");
    expect(status()).toBe("");
    edit("", 0, "deleteContentBackward");
    edit("note", 4);
    expect(status()).toBe("The text is right. Now use undo: press Reset and try again.");
  });

  it("takes no more changes once the task is solved", () => {
    mount([NOTE]);
    edit("", 0, "deleteContentBackward");
    expect(tryToEdit()).toBe(true);
    edit("note", 4, "historyUndo");
    expect(tryToEdit()).toBe(false);
  });

  it("still judges a task with no shortcut by its result alone", () => {
    mount([{ start: "teaa|", goal: "tea|", keys: ["Backspace"], explain: "Take one a away." }]);
    edit("tea", 3, "deleteContentBackward");
    expect(status()).toContain("Task complete");
  });

  it("judges by the result alone in a browser that does not name the kind of change", () => {
    // Without `inputType` an undo looks like any other change, so asking for one could never be met.
    const real = Object.getOwnPropertyDescriptor(InputEvent.prototype, "inputType")!;
    delete (InputEvent.prototype as { inputType?: string }).inputType;
    try {
      mount([NOTE]);
      act(() => {
        box().value = "";
        box().dispatchEvent(new Event("input", { bubbles: true }));
        box().value = "note";
        box().setSelectionRange(4, 4);
        box().dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(status()).toContain("Task complete");
    } finally {
      Object.defineProperty(InputEvent.prototype, "inputType", real);
    }
  });

  it("still asks for copy and paste in such a browser, which it reports another way", () => {
    const real = Object.getOwnPropertyDescriptor(InputEvent.prototype, "inputType")!;
    delete (InputEvent.prototype as { inputType?: string }).inputType;
    try {
      mount([COPY]);
      act(() => {
        box().value = "ha ha ";
        box().setSelectionRange(6, 6);
        box().dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(status()).toBe("The text is right. Now use copy and paste: press Reset and try again.");
    } finally {
      Object.defineProperty(InputEvent.prototype, "inputType", real);
    }
  });
});

describe("EditorExercise and the browser's undo", () => {
  /**
   * A change the way a browser makes one: the text goes into the box underneath the `value`
   * property that React watches, so React takes it for the learner's typing, as it does in a browser.
   * (`edit` above writes through that property, and React then looks away.)
   */
  function type(value: string, at: number, inputType = "insertText") {
    const el = box();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.setSelectionRange(at, at);
    act(() => {
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType }));
    });
  }

  /** Every change made to the box's own nodes while `run` runs. */
  function changesToTheBox(run: () => void): MutationRecord[] {
    const observer = new MutationObserver(() => {});
    observer.observe(box(), { childList: true, characterData: true, subtree: true });
    run();
    const records = observer.takeRecords();
    observer.disconnect();
    return records;
  }

  it("writes nothing into the box after a change, so the browser undoes a run of keys in one go", () => {
    // After every change React writes a text box's default text again. In Chromium that write ends
    // the browser's undo group: nine presses of Backspace would need nine presses of undo.
    mount([{ start: "Draft one|", goal: "Draft two|", keys: ["Backspace", "Mod", "Z"], explain: "Delete the line, undo, change the word." }]);
    const records = changesToTheBox(() => {
      type("Draft on", 8, "deleteContentBackward");
      type("Draft o", 7, "deleteContentBackward");
      type("Draft ", 6, "deleteContentBackward");
    });
    expect(records).toEqual([]);
    expect(box().value).toBe("Draft ");
  });

  it("still judges a change that is made that way", () => {
    mount([WORD]);
    type("one ", 4, "deleteWordBackward");
    expect(status()).toContain("Task complete");
  });

  it("gives the box of the next attempt and of the next task its own start text", () => {
    mount([WORD, END]);
    type("one tw", 6, "deleteContentBackward");
    click("Reset");
    expect(box().value).toBe("one two");
    expect(changesToTheBox(() => type("one tw", 6, "deleteContentBackward"))).toEqual([]);
    click("Skip");
    expect(box().value).toBe("abc");
    expect(box().defaultValue).toBe("abc");
  });
});

