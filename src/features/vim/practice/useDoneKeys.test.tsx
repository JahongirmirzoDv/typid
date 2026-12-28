// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VimJob } from "@/content/vim/types";
import type { SayItem } from "@/engine/vim/generate.types";
import { FingersView } from "../learn/FingersView";
import { JobView } from "../learn/JobView";
import { SayView } from "./SayView";
import { TestPage } from "./testPage";
import { useDoneKeys } from "./useDoneKeys";

let page: TestPage;
const onNext = vi.fn();
beforeEach(async () => {
  onNext.mockClear();
  page = await TestPage.fresh();
});
afterEach(() => page.close());

/** A key as the browser sends it, repeated when it is held down. True when the page keeps it from the browser. */
function down(key: string, more: KeyboardEventInit = {}): boolean {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  act(() => void (document.activeElement ?? document.body).dispatchEvent(e));
  return e.defaultPrevented;
}
const ctrl = (key: string, more: KeyboardEventInit = {}) => down(key, { ctrlKey: true, ...more });

describe("one key too many at the end, with the focus still in the text", () => {
  const drill = (skills: string[]) =>
    page.show(<FingersView step={{ kind: "fingers", id: "drill", title: "Fingers", instruction: "Press the keys.", skills, times: 2 }} from={0} met={new Set()} leave="Next" onDone={() => {}} onEnd={onNext} />);

  it("keeps the Ctrl chords of Vim from the browser after a drill, and nothing else", () => {
    drill(["half-page"]);
    page.type("<C-d><C-u><C-d><C-u>");
    expect(page.text).toContain("Your fingers know the way now.");
    for (const key of ["d", "u", "r", "f", "o"]) expect(ctrl(key)).toBe(true);
    expect(ctrl("d", { repeat: true })).toBe(true);

    expect(ctrl("r", { shiftKey: true })).toBe(false);
    expect(down("r", { metaKey: true })).toBe(false);
    expect(down("F5")).toBe(false);
    expect(down("Tab")).toBe(false);
  });

  // The palette opens on every Esc that nobody has cancelled.
  it("does not open the palette with one more Esc after a drill", () => {
    drill(["change-word"]);
    page.type("ciwx<Esc>ciwx<Esc>");
    expect(page.text).toContain("Your fingers know the way now.");
    expect(down("Escape")).toBe(true);
    page.now += 900;
    expect(down("Escape")).toBe(true);
    page.goOn();
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("does not open it after a job either", () => {
    const job: VimJob = { id: "a-job", title: "A job", language: "text", start: "a re▮d car", goal: "a blue car", notes: [{ say: "Make it blue.", has: ["blue"], best: "ciwblue<Esc>", skills: ["change-word"] }] };
    page.show(<JobView job={job} met={new Set()} nextLabel="Next" onNote={() => {}} onNext={onNext} />);
    page.type("ciwblue<Esc>");
    expect(page.text).toContain("Every note is done");
    expect(down("Escape")).toBe(true);
  });

  it("does not load the page again when Ctrl-r was the answer", () => {
    const item: SayItem = { say: "Do it again.", start: "▮one two", before: "xu", best: "<C-r>", skills: ["redo"] };
    page.show(<SayView item={item} onDone={() => {}} onNote={() => {}} onNext={onNext} />);
    expect(ctrl("r")).toBe(true);
    expect(page.text).toContain("Yes. This is what it does.");
    expect(ctrl("r", { repeat: true })).toBe(true);
    expect(ctrl("r")).toBe(true);
  });
});

describe("Enter that is held down", () => {
  function Reading() {
    useDoneKeys({ Enter: onNext });
    return <button onClick={onNext}>Next</button>;
  }

  it("presses the button that has the focus only once it goes down anew", () => {
    page.show(<Reading />);
    act(() => page.button("Next")!.focus());
    page.now += 1000;
    expect(down("Enter", { repeat: true })).toBe(true);
    expect(down(" ", { repeat: true })).toBe(true);
    // The browser clicks the button for this one.
    expect(down("Enter")).toBe(false);
    expect(onNext).not.toHaveBeenCalled();
  });
});
