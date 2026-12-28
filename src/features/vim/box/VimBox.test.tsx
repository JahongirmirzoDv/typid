// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { vimSkill } from "@/content/vim/skills";
import type { VimTask } from "@/content/vim/types";
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey } from "@/engine/vim/types";
import { DEFAULT_SETTINGS, useSettings } from "@/store/settings";
import { useUi } from "@/store/ui";
import { isFirstTry, type VimTry } from "../types";
import { VimBox, VimFreeBox } from "./index";
import { forgetOtherPlaces } from "./otherPlaces";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
/** What the clock and the keys say: `performance.now()` and the time stamp of the events. */
let now: number;

beforeEach(() => {
  now = 1000;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"] });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useUi.setState({ paletteOpen: false });
  forgetOtherPlaces();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const show = (node: ReactNode) => act(() => root.render(node));
const field = () => host.querySelector("textarea")!;
const $ = (selector: string) => host.querySelector<HTMLElement>(selector)!;
const textOf = (selector: string) => $(selector)?.textContent ?? "";
/** The text in the box, without its line numbers. */
const lines = () => [...$(".vb-window .vb-text").querySelectorAll(".vb-code")].map((el) => el.textContent);
const says = () => textOf(".vb-says > span");
const live = () => textOf("[role=status]").replace("\u00a0", "");
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent!.startsWith(name))!;
const click = (name: string) => act(() => button(name).click());
const help = () => [...host.querySelectorAll("p")].map((p) => p.textContent ?? "");

const DOM_KEYS: Record<string, string> = { "<Esc>": "Escape", "<CR>": "Enter", "<BS>": "Backspace", "<Tab>": "Tab", "<Down>": "ArrowDown" };

/** One key as a browser sends it: keydown, and beforeinput when nobody took the keydown. Returns whether it was taken. */
function press(key: VimKey, more: KeyboardEventInit = {}, target: EventTarget = document.activeElement ?? document.body): boolean {
  const chord = /^<C-(.)>$/.exec(key)?.[1];
  const down = new KeyboardEvent("keydown", { key: chord ?? DOM_KEYS[key] ?? key, ctrlKey: chord !== undefined, bubbles: true, cancelable: true, ...more });
  Object.defineProperty(down, "timeStamp", { value: now });
  act(() => {
    target.dispatchEvent(down);
  });
  if (down.defaultPrevented) return true;
  const inputType = key === "<BS>" ? "deleteContentBackward" : key === "<CR>" ? "insertLineBreak" : [...key].length === 1 ? "insertText" : null;
  // A browser types into what has the focus after the keydown, which may have moved it.
  if (!inputType || chord || more.ctrlKey || document.activeElement !== field()) return false;
  const input = new InputEvent("beforeinput", { inputType, data: inputType === "insertText" ? key : null, bubbles: true, cancelable: true });
  act(() => {
    field().dispatchEvent(input);
  });
  return input.defaultPrevented;
}

/** Keys one after the other, 100 ms apart. */
function type(keys: string) {
  for (const key of parseKeys(keys)) {
    now += 100;
    press(key);
  }
  drawn();
}

/** The help follows once the text is on the screen. */
const drawn = () => act(() => void vi.advanceTimersByTime(40));

const task = (more: Partial<VimTask> = {}): VimTask => ({
  say: "Change red to blue.",
  start: "a re▮d car",
  goal: "a blue car",
  best: "ciwblue<Esc>",
  skills: ["change-word"],
  ...more,
});

function box(more: Partial<Parameters<typeof VimBox>[0]> = {}) {
  const tries: VimTry[] = [];
  const onNext = vi.fn();
  const props = { task: task(), hint: "unaided" as const, autoFocus: true, onTry: (t: VimTry) => void tries.push(t), onNext, ...more };
  show(<VimBox {...props} />);
  return { tries, onNext, props };
}

describe("doing a task", () => {
  it("takes a whole task from real keys and gives the try in the same turn as the last one", () => {
    const { tries } = box();
    expect(document.activeElement).toBe(field());
    expect(lines()).toEqual(["a red car"]);
    expect(textOf(".vb-mode")).toBe("Normal mode");

    type("ci");
    expect(textOf(".vb-pending")).toBe("ci");
    type("wblue");
    expect(lines()).toEqual(["a blue car"]);
    expect(textOf(".vb-mode")).toBe("Insert mode: you are typing");
    expect(says()).toBe("The text is right. Press Esc to finish.");
    expect(tries).toHaveLength(0);

    type("<Esc>");
    expect(tries).toHaveLength(1);
    // Eight keys, 100 ms apart, the first one 100 ms after the task appeared.
    expect(tries[0]).toMatchObject({ reached: true, proved: true, helped: false, restarts: 0, hint: "unaided", waitMs: 100, ms: 700 });
    expect(tries[0].keys.join("")).toBe("ciwblue<Esc>");
    expect(isFirstTry(tries[0])).toBe(true);
    expect(says()).toBe("8 keys. That is the short way.");
    expect(live()).toContain("Done. 8 keys.");
  });

  it("rings the place to go to when only the cursor has to move", () => {
    const { tries } = box({ task: task({ start: "▮one two", goal: "one ▮two", best: "w" }) });
    expect(textOf(".vb-ring")).toBe("t");
    // The text says it all, so there is no second one.
    expect(host.querySelectorAll("figure")).toHaveLength(0);
    type("w");
    expect(tries).toHaveLength(1);
  });

  it("shows the text to reach, and the ring once the text is right", () => {
    box({ task: task({ start: "▮one\nred two", goal: "▮one\ntwo", best: "jdwk", say: "Take out red." }) });
    expect(host.querySelector("figure figcaption")?.textContent).toBe("Make it look like this");
    expect($(".vb-ring")).toBeNull();
    type("jdw");
    expect(says()).toBe("The text is right. Now put the cursor on the ring.");
    expect(textOf(".vb-ring")).toBe("o");
  });

  it("marks the line that has to move in the text to reach, not the one it passes", () => {
    box({ task: task({ start: "bags\n▮shoes\nsocks", goal: "bags\nsocks\nshoes", best: "ddp", say: "Put shoes under socks." }) });
    const marked = [...host.querySelectorAll("figure .vb-row")].filter((row) => /new/.test(row.className)).map((row) => row.querySelector(".vb-code")?.textContent);
    expect(marked).toEqual(["shoes"]);
  });

  it("says that a recording is still on", () => {
    box({ task: task({ start: "▮aab", goal: "ab", best: "x" }) });
    type("qa");
    expect(textOf(".vb-recording")).toBe("recording @a");
    type("x");
    expect(says()).toBe("Still recording. Press q.");
    type("q");
    expect(says()).toBe("4 keys. The short way has 1.");
  });

  it("brings the text back when Vim was closed", () => {
    const { tries } = box();
    type("x:q!<CR>");
    expect(tries).toHaveLength(0);
    expect(lines()).toEqual(["a re car"]);
    expect(says()).toMatch(/text/i);
    expect(live()).toContain(says());
  });

  it("says what was wrong with the way of leaving, in a task that ends by leaving", () => {
    const { tries } = box({ task: task({ start: "▮aab", goal: "ab", best: "x:wq<CR>", quit: "saved" }) });
    type("$");
    // Still to change, so there is nothing to say about leaving yet.
    expect(says()).toBe("");
    type("0:wq<CR>");
    expect(says()).toBe("You left before the text was right. Here it is again.");
    type("x");
    expect(says()).toBe("The text is right. Now save it and leave Vim.");
    type(":q!<CR>");
    expect(says()).toBe("That did not save the text. Here it is again: save it and leave.");
    expect(lines()).toEqual(["ab"]);
    type(":wq<CR>");
    expect(tries).toHaveLength(1);

    box({ task: task({ start: "▮aab", before: "x", goal: "aab", best: ":q!<CR>", quit: "unsaved" }) });
    type(":wq<CR>");
    expect(says()).toBe("This time, leave without saving. Here is your text again.");
    type(":w<CR>:q!<CR>");
    expect(says()).toBe("This time, leave without saving. Here is your text again.");
  });

  it("knows that the text is saved when only leaving is left", () => {
    const { tries } = box({ task: task({ start: "▮aab", goal: "ab", best: "x:wq<CR>", quit: "saved" }) });
    type("x:w<CR>");
    expect(says()).toBe("It is saved. Now leave Vim.");
    type("$x");
    expect(says()).toBe("");
    type("u:q<CR>");
    expect(tries).toHaveLength(1);
  });

  it("never says to save a text that is not right", () => {
    box({ task: task({ start: "▮aab", goal: "ab", best: "x:wq<CR>", quit: "saved" }) });
    type("$x:q!<CR>");
    expect(says()).toBe("You left before the text was right. Here it is again.");
    expect(lines()).toEqual(["aa"]);

    const { tries } = box({ task: task({ start: "open ▮at 9", goal: "open at 9", best: ":q<CR>", quit: "saved", say: "Leave Vim." }) });
    type("x:q!<CR>");
    expect(says()).toBe("The text had a change in it. Here it is as it was. Now leave.");
    expect(lines()).toEqual(["open at 9"]);
    type(":q<CR>");
    expect(tries).toHaveLength(1);
  });

  it("keeps the advice about a word typed in Normal mode when one of its letters is an error in Vim", () => {
    box({ task: task({ start: "my ▮house", goal: "my garden", best: "ciwgarden<Esc>", say: "Change house to garden." }) });
    type("garden");
    // The n looks for the next find, and there was none.
    expect(says()).toContain("letters are commands");
    expect(textOf(".vb-says small")).toBe("");
  });

  it("puts what Vim says in plain words, with Vim's own beside it", () => {
    box();
    type("/zebra");
    expect($(".vb-says").dataset.tone).toBe("prompt");
    expect(says()).toBe("/zebra ");
    type("<CR>");
    expect(says()).toBe("Not found: zebra");
    expect(textOf(".vb-says small")).toContain("E486");
    expect($(".vb-says").dataset.tone).toBe("error");
    expect(live()).toContain("Not found: zebra");
  });

  it("does not call a mode later that the task itself goes through", () => {
    box({ met: new Set() });
    type("ciw");
    expect(says()).not.toContain("later");
    expect(live()).toBe("Insert mode.");
  });

  it("explains a mode that comes later", () => {
    box({ met: new Set(["change-word"]) });
    type("v");
    expect(says()).toBe("Visual mode. You learn this later. Press Esc.");
  });

  it("draws spaces that are too many, once nothing else is wrong", () => {
    box({ task: task({ start: "▮ab", goal: "ab cd", best: "A cd<Esc>" }) });
    type("A  c");
    expect(host.querySelector(".vb-window .vb-space")).toBeNull();
    type("d<Esc>");
    expect(says()).toBe("There is one space too many before “cd”.");
    expect(host.querySelectorAll(".vb-window .vb-space")).toHaveLength(1);
  });

  it("shows the last keys as caps", () => {
    box();
    type("wbw<Esc>");
    expect([...$(".vb-last").children].map((el) => el.textContent)).toEqual(["w", "b", "w", "Esc"]);
  });
});

describe("when it is done", () => {
  const finish = (more = {}) => {
    const made = box(more);
    type("ciwblue<Esc>");
    return made;
  };

  it("swallows every key for half a second, and then Enter goes on", () => {
    const { onNext, tries } = finish();
    now += 499;
    expect(press("<CR>")).toBe(true);
    expect(press("<Tab>")).toBe(true);
    expect(onNext).not.toHaveBeenCalled();
    now += 1;
    expect(press("x")).toBe(true);
    expect(press("<CR>", { repeat: true })).toBe(true);
    expect(onNext).not.toHaveBeenCalled();
    expect(press("<Tab>")).toBe(false);
    press("<CR>");
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(tries).toHaveLength(1);
    expect(lines()).toEqual(["a blue car"]);
  });

  it("does it again with 1", () => {
    const { tries } = finish();
    now += 600;
    press("1");
    expect(lines()).toEqual(["a red car"]);
    expect(document.activeElement).toBe(field());
    expect($(".vb-last").childElementCount).toBe(0);
    type("ciwblue<Esc>");
    expect(tries).toHaveLength(2);
    // It is not a first try any more.
    expect(tries[1]).toMatchObject({ reached: true, restarts: 1, helped: false });
    expect(isFirstTry(tries[1])).toBe(false);
  });

  it("plays the short way with 2, and a new go after it is done alone", () => {
    const { tries, onNext } = finish();
    now += 600;
    press("2");
    expect($(".vb").closest("[hidden]")).not.toBeNull();
    expect(button("Play") ?? button("Pause")).toBeDefined();
    expect(document.activeElement?.textContent).toContain("Next");
    press("1");
    expect(document.activeElement).toBe(field());
    type("ciwblue<Esc>");
    // The keys are not on the screen any more. It is no first try either.
    expect(tries[1]).toMatchObject({ helped: false, restarts: 1 });
    expect(onNext).not.toHaveBeenCalled();
  });

  it("closes the help for a new go, and keeps it for a start in the middle of one", () => {
    const { tries } = box({ hint: "unaided" });
    click("Show me the keys");
    type("x");
    click("Start again");
    expect(host.querySelector("[data-turn]")).not.toBeNull();
    type("ciwblue<Esc>");
    expect(tries[0].helped).toBe(true);
    now += 600;
    press("1");
    expect(host.querySelector("[data-turn]")).toBeNull();
    expect(button("Show me the keys")).toBeDefined();
    type("ciwblue<Esc>");
    expect(tries[1].helped).toBe(false);
  });

  it("says that a change was left out of the count", () => {
    box();
    type("xuciwblue<Esc>");
    expect(says()).toBe("8 keys, without the change you took back. That is the short way.");
  });

  it("counts no keys for somebody who was shown all of them", () => {
    box({ hint: "guided" });
    type("ciwblue<Esc>");
    expect(says()).toBe("That is it.");
    expect(live()).toContain("Done. That is it.");
  });

  it("lets the learner scroll to what stands under the text, and zoom", () => {
    const scrolled = vi.fn();
    vi.stubGlobal("scrollBy", scrolled);
    vi.stubGlobal("innerHeight", 700);
    finish();
    press("<Down>");
    // Right after the last key it can be one key too many.
    expect(scrolled).not.toHaveBeenCalled();
    now += 600;
    press("<Down>");
    press(" ");
    expect(scrolled.mock.calls.map(([to]) => to.top)).toEqual([70, 595]);
    expect(press("+", { ctrlKey: true })).toBe(false);
    expect(press("<C-r>")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("has a button for each", () => {
    const { onNext } = finish({ nextLabel: "See your result" });
    click("See your result");
    expect(onNext).toHaveBeenCalledTimes(1);
    click("Do it again");
    expect(lines()).toEqual(["a red car"]);
  });

  it("does not press a button twice with the same Enter", () => {
    const { onNext } = finish();
    now += 600;
    act(() => button("Next").focus());
    // The browser clicks a button that has the focus itself.
    expect(press("<CR>")).toBe(false);
    expect(onNext).not.toHaveBeenCalled();
  });

  it("shows the advice, and why the short way works when it took longer", () => {
    const why = "ciw takes the whole word.";
    const { props } = box({ task: task({ why }) });
    type("hhxxxiblue<Esc>");
    expect(says()).toMatch(/^11 keys\. The short way has 8\.$/);
    expect(help()).toContain(why);
    show(<VimBox {...props} advice={{ kind: "shorter", say: "One command does it.", keys: "ciwblue<Esc>" }} />);
    expect(help()).toContain("One command does it.");
    expect([...host.querySelectorAll("kbd[data-turn]")].map((k) => k.textContent)).toEqual(["c", "i", "w", "blue", "Esc"]);
  });

  it("says why only once, and draws keys in it as caps", () => {
    const why = "`ciw` takes the whole word.";
    const { props } = box({ task: task({ why }) });
    type("hhxxxiblue<Esc>");
    expect(help()).toContain("ciw takes the whole word.");
    expect([...host.querySelectorAll("p kbd")].map((k) => k.textContent)).toEqual(["ciw"]);
    show(<VimBox {...props} advice={{ kind: "shorter", say: why, keys: "ciwblue<Esc>" }} />);
    expect(help().filter((p) => p === "ciw takes the whole word.")).toHaveLength(1);
  });

  it("does not call its own way the short one when the learner's was shorter", () => {
    box({ task: task({ best: "0wciwblue<Esc>" }) });
    type("ciwblue<Esc>");
    expect(button("Show our way")).toBeDefined();
    expect(button("Show the short way")).toBeUndefined();
  });

  it("says nothing about why when it was as short as it can be", () => {
    finish({ task: task({ why: "ciw takes the whole word." }) });
    expect(help()).not.toContain("ciw takes the whole word.");
  });
});

describe("once more with the command the task is about", () => {
  const aim = vimSkill("change-word")!;
  /** Done in another way that is just as good, and the player says which command was left out. */
  const another = (more = {}) => {
    const made = box(more);
    type("bcwblue<Esc>");
    show(<VimBox {...made.props} aim={aim} {...more} />);
    now += 600;
    return made;
  };

  it("asks for it, and Enter begins the same task with it", () => {
    const { tries, onNext, props } = another();
    expect(tries[0].asked).toBeUndefined();
    expect(help()).toContain("That works. This task is about ciw: Change a word. Do it once more, now that way.");
    expect(live()).toContain("This task is about ciw");
    press("<CR>");
    expect(onNext).not.toHaveBeenCalled();
    expect(lines()).toEqual(["a red car"]);
    expect(document.activeElement).toBe(field());
    expect(help()).toContain("This time with ciw: Change a word.");

    type("ciwblue<Esc>");
    // A new try of its own, not one that was started again.
    expect(tries[1]).toMatchObject({ asked: "change-word", reached: true, restarts: 0, helped: false });
    show(<VimBox {...props} aim={null} />);
    now += 600;
    press("<CR>");
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("shows every key of a command that has a backtick in its own", () => {
    const { props } = box();
    type("bcwblue<Esc>");
    show(<VimBox {...props} aim={vimSkill("marks")!} />);
    expect([...host.querySelectorAll("p kbd")].map((k) => k.textContent)).toEqual(["ma", "`a", "'a"]);
    now += 600;
    press("<CR>");
    expect([...host.querySelectorAll("p kbd")].map((k) => k.textContent)).toEqual(["ma", "`a", "'a"]);
  });

  it("begins it with 1 as well, the key for once more everywhere else", () => {
    const { tries } = another();
    press("1");
    expect(help()).toContain("This time with ciw: Change a word.");
    type("ciwblue<Esc>");
    expect(tries[1]).toMatchObject({ asked: "change-word", reached: true, restarts: 0 });
  });

  it("lets the learner go on without it", () => {
    const { onNext, tries } = another();
    click("Next");
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(tries).toHaveLength(1);
  });

  it("asks only once", () => {
    const { tries, onNext } = another();
    press("<CR>");
    type("bcwblue<Esc>");
    expect(tries[1]).toMatchObject({ asked: "change-word", reached: true });
    expect(help()).toContain("That works too. Press 2 to see it with ciw.");
    now += 600;
    press("<CR>");
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("knows a start from the beginning in the middle of it, and a skip", () => {
    const { tries } = another();
    press("<CR>");
    type("x");
    click("Start again");
    expect(help()).toContain("This time with ciw: Change a word.");
    click("Skip this one");
    expect(tries[1]).toMatchObject({ asked: "change-word", reached: false, restarts: 1 });
  });

  it("counts as help when the coach has just shown the keys", () => {
    const { tries } = another({ advice: { kind: "shorter", say: "One command does it.", keys: "ciwblue<Esc>" } });
    press("<CR>");
    type("ciwblue<Esc>");
    expect(tries[1]).toMatchObject({ asked: "change-word", helped: true });
  });
});

describe("a second text that must come out right too", () => {
  const proof = { start: "a r▮ed cat", goal: "a blue cat", say: "Here is another line." };
  const both = task({ start: "▮a red car", goal: "a blue car", best: "wciwblue<Esc>", proof });

  it("lets the learner try again when it does not", () => {
    // On the second text the cursor starts on red already, and w goes past it.
    const { tries, onNext } = box({ task: both });
    type("wciwblue<Esc>");
    expect(tries[0]).toMatchObject({ reached: true, proved: false });
    expect(says()).toBe("It works here, but not yet on the second text.");
    expect(help().join(" ")).toContain("Here is another line.");
    expect([...host.querySelectorAll("figure figcaption")].map((c) => c.textContent)).toEqual(["Make it look like this", "Your keys made this", "It has to look like this"]);
    expect(host.textContent).toContain("a red blue");
    now += 600;
    press("<CR>");
    expect(onNext).not.toHaveBeenCalled();
    expect(lines()).toEqual(["a red car"]);
  });

  it("is quiet when it does", () => {
    const { tries } = box({ task: { ...both, proof: { ...proof, start: "▮a red cat" } } });
    type("wciwblue<Esc>");
    expect(tries[0].proved).toBe(true);
    expect(button("Next")).toBeDefined();
  });
});

describe("help", () => {
  const caps = () => [...host.querySelectorAll<HTMLElement>("kbd[data-turn]")].map((k) => `${k.textContent}:${k.dataset.turn}`);

  it("shows the keys from the start when guided, with the next one lit", () => {
    const { tries } = box({ hint: "guided" });
    expect(caps()).toEqual(["c:next", "i:later", "w:later", "blue:later", "Esc:later"]);
    expect(help()).toContain("Press c with your left middle finger.");
    type("ciwb");
    expect(caps()).toEqual(["c:done", "i:done", "w:done", "blue:next", "Esc:later"]);
    type("lue<Esc>");
    expect(tries[0].helped).toBe(true);
  });

  it("is kind to a step aside and takes any way that leads to the goal", () => {
    const { tries } = box({ hint: "guided" });
    type("x");
    expect(help()).toContain("That was x. Press u to take it back, or go your own way.");
    type("u");
    expect(help()).toContain("Press c with your left middle finger.");
    type("hhxxxiblue<Esc>");
    expect(tries[0]).toMatchObject({ reached: true, proved: true });
  });

  it("does not call a slip a way of one's own, when the box has just said what it was", () => {
    box({ hint: "guided", task: task({ start: "▮car", goal: "blue car", best: "iblue <Esc>" }) });
    type("blu");
    expect(says()).toMatch(/^You are in/);
    expect(help().join(" ")).not.toContain("own way");
    expect(caps().filter((cap) => cap.endsWith(":next"))).toEqual([]);
    box({ hint: "guided", met: new Set(["change-word"]) });
    type("v");
    expect(says()).toBe("Visual mode. You learn this later. Press Esc.");
    expect(help().join(" ")).not.toContain("That was v");
  });

  it("shows one key at a time, or all", () => {
    const { tries } = box({ hint: "prompted" });
    expect(caps()).toEqual([]);
    click("Show me the keys");
    expect(caps()).toEqual(["c:next"]);
    expect(document.activeElement).toBe(field());
    type("c");
    expect(help().join(" ")).toContain("ask for it");
    click("Show the next key");
    expect(caps()).toEqual(["c:done", "i:next"]);
    click("Show all the keys");
    expect(caps()).toHaveLength(5);
    type("iwblue<Esc>");
    expect(tries[0]).toMatchObject({ hint: "prompted", helped: true });
  });

  it("says that it counts as help when the task should be done alone", () => {
    box({ hint: "unaided" });
    expect(button("Show me the keys").textContent).toContain("This counts as help");
  });

  it("shows no finger for a key that is somewhere else on this keyboard", () => {
    box({ hint: "guided", task: task({ start: "a re▮d car", goal: "a re▮d car", best: "$0" }) });
    expect(help().join(" ")).toContain("Hold the right Shift, then press 4");
    // A German keyboard has the " on the 2.
    press('"', { code: "Digit2", shiftKey: true });
    press("<Esc>");
    drawn();
    expect(help().join(" ")).not.toContain("Hold the right Shift");
  });

  it("shows the keys of a UK keyboard, and forgets what did not fit the layout before", () => {
    box({ hint: "guided", task: task({ start: "a re▮d car", goal: "a re▮ car", best: '"ax' }) });
    expect(help().join(" ")).toContain("Hold the left Shift, then press '");
    press('"', { code: "Digit2", shiftKey: true });
    press("<Esc>");
    drawn();
    expect(help().join(" ")).not.toContain("Shift, then press");

    act(() => useSettings.setState({ layout: "qwerty-uk" }));
    expect(help().join(" ")).toContain("Hold the right Shift, then press 2 with your left ring finger.");
    expect($('[data-code="IntlBackslash"]')).not.toBeNull();
    // On this keyboard " is where the picture has it, so the picture stays.
    press('"', { code: "Digit2", shiftKey: true });
    press("<Esc>");
    drawn();
    expect(help().join(" ")).toContain("Hold the right Shift, then press 2");
  });
});

describe("starting again and leaving", () => {
  it("starts again with the first text", () => {
    const { tries } = box();
    type("xx");
    click("Start again");
    expect(lines()).toEqual(["a red car"]);
    expect(document.activeElement).toBe(field());
    type("ciwblue<Esc>");
    expect(tries[0]).toMatchObject({ restarts: 1, helped: false });
    expect(tries[0].keys.join("")).toBe("ciwblue<Esc>");
  });

  it("does not count a start with nothing to take back", () => {
    const { tries } = box();
    click("Start again");
    type("ciwblue<Esc>");
    expect(tries[0].restarts).toBe(0);
  });

  it("goes on when it is skipped", () => {
    const { tries, onNext } = box();
    type("x");
    click("Skip this one");
    expect(tries[0]).toMatchObject({ reached: false, helped: false });
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("begins afresh with another task", () => {
    const { props, tries } = box();
    type("ciwblue<Esc>");
    show(<VimBox {...props} task={task({ start: "▮one two", goal: "one ▮two", best: "w" })} />);
    expect(lines()).toEqual(["one two"]);
    type("w");
    expect(tries).toHaveLength(2);
    expect(tries[1].keys).toEqual(["w"]);
  });
});

describe("the focus", () => {
  it("lets Tab out in Normal mode and types with it in Insert mode", () => {
    box();
    expect(press("<Tab>")).toBe(false);
    type("i");
    expect(press("<Tab>")).toBe(true);
    // Shift and Tab leads out of every mode.
    expect(press("<Tab>", { shiftKey: true })).toBe(false);
  });

  it("says before a check what starting again costs", () => {
    box({ check: true });
    expect(button("Start again").textContent).toBe("Start againThis counts as a miss");
    box({ check: false });
    expect(button("Start again").textContent).toBe("Start again");
  });

  it("shows the keys to press right under the text, and above the buttons, when they are there from the start", () => {
    const placeOf = (el: Element) => [...host.querySelectorAll("*")].indexOf(el);
    box({ hint: "guided" });
    const cap = host.querySelector("[data-turn]")!;
    expect(placeOf($(".vb"))).toBeLessThan(placeOf(cap));
    expect(placeOf(cap)).toBeLessThan(placeOf(button("Start again")));
    // Asked for, they come under the buttons, so that no button moves away from the hand.
    box({ hint: "prompted" });
    click("Show me the keys");
    expect(placeOf(host.querySelector("[data-turn]")!)).toBeGreaterThan(placeOf(button("Show the next key")));
  });

  it("wants the place of Next in sight: the row under the box, or the keys to press that stand there", () => {
    const needed = () => [...host.querySelectorAll("[data-see]")].map((el) => el.textContent);
    box({ hint: "prompted" });
    expect(needed()).toHaveLength(1);
    expect(needed()[0]).toContain("Start again");
    box({ hint: "guided" });
    expect(needed()).toEqual(["Press c with your left middle finger."]);
  });

  it("draws a long text smaller, so that it fits in the window", () => {
    const long = Array.from({ length: 14 }, (_, i) => `line ${i}`).join("\n");
    box({ task: task({ start: long, goal: long.replace("line 3", "lime 3"), best: "3Gfnrm" }) });
    expect($(".vb").dataset.small).toBe("half");
    expect($(".vb-still").dataset.size).toBe("sm");
    // Six lines that each need two rows beside the goal.
    const wide = Array.from({ length: 7 }, () => "a line of sixty letters does not fit in half of the page, no").join("\n");
    box({ task: task({ start: wide, goal: wide.replace("no", "yes"), best: "x" }) });
    expect($(".vb").dataset.small).toBe("half");
    box();
    expect($(".vb").dataset.small).toBeUndefined();
  });

  it("has the ways on in their order after the text", () => {
    box({ hint: "prompted" });
    const order = [...host.querySelectorAll("textarea, button")].map((el) => el.textContent || el.tagName);
    expect(order).toEqual(["TEXTAREA", "Back to the text", "Show me the keys", "Start again", "Skip this one"]);
  });

  it("says when the keys go nowhere, and comes back with the button, a click, Enter or the first key of a command", () => {
    box();
    act(() => field().blur());
    expect($(".vb").dataset.focused).toBe("false");
    expect(textOf(".vb-away")).toBe("The keys do not go here now. Click here or press Enter.");
    // It stands in the line for notes, where it covers nothing of the text.
    expect($(".vb-away").closest(".vb-status")).not.toBeNull();

    press("<CR>");
    expect(document.activeElement).toBe(field());
    expect(textOf(".vb-last")).toBe("");
    act(() => field().blur());
    type("x");
    expect(document.activeElement).toBe(field());
    expect(lines()).toEqual(["a re car"]);

    act(() => field().blur());
    click("Back to the text");
    expect(document.activeElement).toBe(field());

    act(() => field().blur());
    act(() => void $(".vb-window").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })));
    expect(document.activeElement).toBe(field());
    expect(lines()).toEqual(["a re car"]);

    act(() => field().blur());
    // The browser would load the page again.
    expect(press("<C-r>")).toBe(true);
    expect(document.activeElement).toBe(field());
    act(() => field().blur());
    // These scroll the page or belong to the browser.
    expect(press(" ")).toBe(false);
    expect(press("<Down>")).toBe(false);
    expect(press("<C-t>")).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("takes Esc from somebody who was typing in it, and from nobody else", () => {
    box();
    type("ciwblu");
    act(() => field().blur());
    expect(press("<Esc>")).toBe(true);
    expect(document.activeElement).toBe(field());
    expect(textOf(".vb-mode")).toContain("Normal mode");

    // Who has not been in the box yet means the page: there Esc opens the list of commands.
    act(() => root.unmount());
    root = createRoot(host);
    box({ autoFocus: false });
    act(() => field().blur());
    expect(press("<Esc>")).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("loses no key of a command that is typed without the focus", () => {
    const { tries } = box();
    act(() => field().blur());
    // Without its first key, ciw would write a w into the text.
    type("ciwblue<Esc>");
    expect(tries[0]).toMatchObject({ reached: true, restarts: 0 });
    expect(tries[0].keys).toHaveLength(8);
  });

  it.each([":s/r/b/<CR>", "2x", "$x", "/car<CR>"])("begins with any character: %s", (keys) => {
    box();
    act(() => field().blur());
    type(keys);
    expect(document.activeElement).toBe(field());
    expect(textOf(".vb-last")).toHaveLength(parseKeys(keys).map((k) => (k === "<CR>" ? "Enter" : k)).join("").length);
  });

  it("says that Caps Lock is on, for as long as it is", () => {
    box();
    expect($(".vb-caps").hidden).toBe(true);
    press("J", { modifierCapsLock: true });
    expect($(".vb-caps").hidden).toBe(false);
    expect(textOf(".vb-caps")).toBe("Caps Lock is on");
    press("j");
    expect($(".vb-caps").hidden).toBe(true);
  });

  it("does not send anybody back to a text that takes no more keys", () => {
    box();
    expect($(".vb").dataset.frozen).toBe("false");
    type("ciwblue<Esc>");
    expect($(".vb").dataset.frozen).toBe("true");
    now += 600;
    press("1");
    expect($(".vb").dataset.frozen).toBe("false");
  });

  describe("in a low window", () => {
    const scrolled = vi.fn();
    /** Where the cursor and the line under the text are, from the top of a window of 360 px. */
    let cursor: [top: number, bottom: number];
    let line: [top: number, bottom: number];
    /** What Vim lists under the text. */
    let list: [top: number, bottom: number];
    let status: number;
    beforeEach(() => {
      status = 0;
      list = [0, 0];
      cursor = [100, 120];
      line = [500, 536];
      scrolled.mockClear();
      vi.stubGlobal("innerHeight", 360);
      vi.stubGlobal("scrollBy", scrolled);
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        const [top, bottom] = this.classList.contains("vb-says") ? line : this.classList.contains("vb-output") ? list : this.classList.contains("vb-block") ? cursor : [0, 0];
        return { top, bottom, height: this.classList.contains("vb-status") ? status : bottom - top } as DOMRect;
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("stays where it is while the cursor is in sight", () => {
      box();
      type("wb");
      expect(scrolled).not.toHaveBeenCalled();
    });

    it("follows the cursor by what is missing, down and up", () => {
      box();
      cursor = [497, 516];
      type("w");
      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(scrolled.mock.calls[0][0]).toMatchObject({ top: 516 + 16 - 360 });
      cursor = [-40, -20];
      type("b");
      expect(scrolled.mock.calls[1][0]).toMatchObject({ top: -40 - 16 });
    });

    it("does not leave the cursor behind the status line, which stays at the edge of the window", () => {
      status = 90;
      box();
      cursor = [240, 260];
      type("w");
      expect(scrolled).not.toHaveBeenCalled();
      // 285 is above the edge, and still under the status line that begins at 360 - 90 = 270.
      cursor = [265, 285];
      type("w");
      expect(scrolled.mock.calls[0][0]).toMatchObject({ top: 285 + 16 - 270 });
    });

    it("shows the : line while it is typed", () => {
      box();
      type(":");
      expect(scrolled.mock.calls[0][0]).toMatchObject({ top: 536 + 16 - 360 });
    });

    it("shows the whole list of slots, and does not move for a list that is empty", () => {
      status = 90;
      box({ task: task({ start: "a re▮d car" }) });
      // An empty list takes no room, so its place says nothing.
      list = [-300, -300];
      type("yiw");
      expect(scrolled).not.toHaveBeenCalled();
      type(":reg");
      scrolled.mockClear();
      list = [200, 300];
      type("<CR>");
      expect(textOf(".vb-output")).toContain("red");
      // The status line begins at 360 - 90 = 270.
      expect(scrolled.mock.calls.map(([to]) => to.top)).toEqual([300 + 16 - 270]);
    });

    it("leaves Esc to the page while the cursor is out of sight", () => {
      box();
      cursor = [497, 516];
      act(() => field().blur());
      expect(press("<Esc>")).toBe(false);
      expect(document.activeElement).toBe(document.body);
    });

    it("comes back to the cursor with the focus, but not for a click", () => {
      box();
      cursor = [497, 516];
      act(() => field().blur());
      act(() => void $(".vb-window").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })));
      expect(scrolled).not.toHaveBeenCalled();
      act(() => field().blur());
      press("x");
      expect(scrolled).toHaveBeenCalledTimes(1);
      click("Back to the text");
      expect(scrolled).toHaveBeenCalledTimes(2);
    });
  });

  it("leaves the keys to an open dialog", () => {
    box();
    act(() => field().blur());
    act(() => useUi.setState({ paletteOpen: true }));
    expect(press("x")).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("says that hands are on the keys, and lets go", () => {
    box();
    const hands = () => useUi.getState().handsOn;
    expect(hands()).toBe(false);
    type("w");
    expect(hands()).toBe(true);
    act(() => field().blur());
    expect(hands()).toBe(false);
    act(() => field().focus());
    type("bciwblue<Esc>");
    expect(hands()).toBe(false);
  });

  it("does not take a key that was held down before the text appeared", () => {
    box();
    expect(press("x", { repeat: true })).toBe(true);
    expect(lines()).toEqual(["a red car"]);
    type("x");
    press("x", { repeat: true });
    expect(lines()).toEqual(["a recar"]);
  });

  it("takes a paste as typing, and in Normal mode not at all", () => {
    box();
    const paste = () => {
      const e = new InputEvent("beforeinput", { inputType: "insertFromPaste", data: "blue", bubbles: true, cancelable: true });
      act(() => void field().dispatchEvent(e));
      return e.defaultPrevented;
    };
    expect(paste()).toBe(true);
    expect(lines()).toEqual(["a red car"]);
    expect(says()).not.toBe("");
    type("ciw");
    paste();
    expect(lines()).toEqual(["a blue car"]);
  });
});

describe("for a screen reader", () => {
  it("names the box after its task and lets the text be read", () => {
    box({ task: task({ start: "▮one\ntwo red", goal: "one\ntwo", best: "jwD", say: "Take out red." }) });
    expect(field().getAttribute("aria-label")).toContain("Take out red.");
    expect($(".vb-text").getAttribute("aria-hidden")).toBe("true");
    const readable = $(".vb > .sr-only").textContent!;
    expect(readable).toContain("Line 1: one");
    expect(readable).toContain("Line 2: two red");
    type("x");
    act(() => void vi.advanceTimersByTime(200));
    expect($(".vb > .sr-only").textContent).toContain("Line 1: ne");
  });

  it("says the mode, the word and the new line, and not every letter", () => {
    box({ task: task({ start: "▮one red\ntwo", goal: "six", best: "ggdGisix<Esc>" }) });
    type("w");
    expect(live()).toBe("red");
    type("j");
    expect(live()).toMatch(/Line 2: two$/);
    type("i");
    expect(live()).toBe("Insert mode.");
    type("ab");
    expect(live()).toBe("Insert mode.");
    type("<Esc>");
    expect(live()).toBe("Normal mode. Line 2: twabo");
    type("0x");
    expect(live()).toBe("Line 2: wabo");
  });

  it("says how to leave the box", () => {
    box();
    const id = field().getAttribute("aria-describedby")!;
    expect(document.getElementById(id)?.textContent).toBe("Tab leaves the box. While you type text, press Esc first and then Tab.");
  });

  it("says the keys to press where they are shown to everybody else", () => {
    box({ hint: "guided" });
    expect(field().getAttribute("aria-label")).toContain("Press c, i, w, type “blue”, Esc.");
  });

  it("does not say them before they are asked for", () => {
    box({ hint: "prompted" });
    expect(field().getAttribute("aria-label")).not.toContain("Press");
    click("Show me the keys");
    expect(live()).toBe("The next key: c.");
    type("ciwbl");
    click("Show all the keys");
    expect(live()).toBe("The keys: type “ue”, Esc.");
  });

  it("says the way back when the keys do not fit here", () => {
    box({ hint: "prompted" });
    type("x");
    click("Show me the keys");
    expect(live()).toBe("You are on your own way. That is fine. Press u to take it back, or go on. The next key: c.");
  });
});

describe("VimFreeBox", () => {
  it("takes keys with no goal and tells about each", () => {
    const onKey = vi.fn();
    const onRestart = vi.fn();
    show(<VimFreeBox start={"on▮e two"} autoFocus onKey={onKey} onRestart={onRestart} />);
    type("x");
    expect(lines()).toEqual(["on two"]);
    expect(onKey).toHaveBeenCalledTimes(1);
    const [key, pressed, before] = onKey.mock.calls[0];
    expect(key).toBe("x");
    expect(pressed.state.lines).toEqual(["on two"]);
    expect(before.lines).toEqual(["one two"]);
    type(":q!<CR>");
    expect(lines()).toEqual(["on two"]);
    expect(onRestart).not.toHaveBeenCalled();
    click("Start again");
    expect(lines()).toEqual(["one two"]);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it("says a note once and a mode once", () => {
    show(<VimFreeBox start={"on▮e two"} autoFocus met={new Set()} />);
    type("v");
    expect(live()).toBe("Visual mode. You learn this later. Press Esc.");
    type("w");
    expect(live()).toBe("two");
  });
});
