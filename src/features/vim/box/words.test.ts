import { describe, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import type { CommandEvent, Mode, VimState } from "@/engine/vim/types";
import { announcement, asideWords, describeMarked, describePlace, endOf, metModes, modeWords, plainMessage, refusal, restOfKeys, successWords, unmetNote, vimNote, Voice, whatIsLeft } from "./words";

const state = (more: Partial<VimState> = {}) =>
  ({ lines: ["one two", "three"], cursor: { line: 0, col: 0 }, mode: "normal", anchor: null, pending: "", prompt: "", message: "", recording: null, registers: {}, top: 0, quit: null, ...more }) as VimState;
const event = (more: Partial<CommandEvent>) => ({ type: "command", keys: [], operator: null, name: "x", arg: null, failed: false, unknown: false, changed: false, ...more }) as CommandEvent;
const task = (more: Partial<VimTask>): VimTask => ({ say: "", start: "one", goal: "one", best: "x", skills: [], ...more });

describe("modeWords", () => {
  it("says every mode in words", () => {
    const modes: Mode[] = ["normal", "insert-normal", "insert", "replace", "visual", "visual-line", "visual-block", "command", "search"];
    for (const mode of modes) expect(modeWords(mode)).toMatch(/^[A-Z][a-z]/);
    expect(modeWords("normal")).toBe("Normal mode");
    expect(modeWords("insert")).toBe("Insert mode: you are typing");
    expect(modeWords("visual")).toBe("Visual mode: selecting");
  });
});

describe("plainMessage", () => {
  it.each([
    ["E486: Pattern not found: total", "Not found: total"],
    ["E37: No write since last change (add ! to override)", "The text is not saved. :w saves it, :q! leaves without saving."],
    ["E492: Not an editor command: foo", "Vim does not know this command: foo"],
    ["E353: Nothing in register b", "Slot b is empty."],
    ["Already at oldest change", "There is nothing more to undo."],
    ["Already at newest change", "There is nothing more to redo."],
    ["3 fewer lines", "3 lines are gone."],
    ["3 more lines", "3 new lines."],
    ["4 lines yanked", "4 lines copied."],
    ["3 substitutions on 2 lines", "3 places changed on 2 lines."],
    ["search hit BOTTOM, continuing at TOP", "That was the end of the text. The search went on from the top."],
  ])("%s", (vim, plain) => {
    expect(plainMessage(vim)?.text).toBe(plain);
  });

  it("keeps Vim's own words beside an error, to know them again later", () => {
    expect(plainMessage("E486: Pattern not found: total")).toEqual({ tone: "error", text: "Not found: total", vim: "E486: Pattern not found: total" });
    expect(plainMessage("E999: Something else")).toEqual({ tone: "error", text: "Something else", vim: "E999: Something else" });
    expect(plainMessage("")).toBeNull();
    expect(plainMessage("That would never end, so it was stopped.")).toEqual({ tone: "info", text: "That would never end, so it was stopped." });
  });
});

describe("refusal", () => {
  it("names the unit that explains the command", () => {
    expect(refusal(event({ unknown: true, name: "gq" }))).toMatch(/^This box does not do that\. You read about it in “.+”\.$/);
    expect(refusal(event({ unknown: true, operator: "=", name: "line" }))).toMatch(/You read about it/);
    expect(refusal(event({ unknown: true, name: "<C-z>" }))).toMatch(/You read about it/);
  });
  it("says so when no unit does", () => {
    expect(refusal(event({ unknown: true, name: "gs" }))).toBe("This practice box does not know that command yet.");
  });
});

describe("unmetNote", () => {
  const met = new Set(["insert", "save-quit"]);
  it("explains a mode that comes later", () => {
    expect(unmetNote(state({ mode: "visual" }), met)).toBe("Visual mode. You learn this later. Press Esc.");
    expect(unmetNote(state({ recording: "a" }), met)).toBe("Vim records your keys. You learn this later. Press q to stop.");
  });
  it("is quiet about modes the learner knows, and when nobody says what they know", () => {
    expect(unmetNote(state({ mode: "insert" }), met)).toBeNull();
    expect(unmetNote(state({ mode: "command" }), met)).toBeNull();
    expect(unmetNote(state({ mode: "visual" }), undefined)).toBeNull();
  });
  it("counts the commands of the task as met", () => {
    const about = metModes(met, task({ skills: ["visual-act"] }));
    expect(unmetNote(state({ mode: "visual-line" }), about)).toBeNull();
    expect(unmetNote(state({ mode: "replace" }), about)).not.toBeNull();
  });
  it("never says that a mode comes later when an answer to the task goes through it", () => {
    const nothing = new Set<string>();
    const change = metModes(nothing, task({ start: "a re▮d car", best: "ciwblue<Esc>", skills: ["change-word"] }));
    expect(unmetNote(state({ mode: "insert" }), change)).toBeNull();
    expect(unmetNote(state({ mode: "visual" }), change)).not.toBeNull();
    // Another good answer, and the keys that were pressed before the learner came.
    expect(unmetNote(state({ mode: "visual" }), metModes(nothing, task({ best: "x", also: ["vd"] })))).toBeNull();
    expect(unmetNote(state({ mode: "insert" }), metModes(nothing, task({ before: "i", best: "<Esc>" })))).toBeNull();
    expect(unmetNote(state({ recording: "a" }), metModes(nothing, task({ best: "qaxq" })))).toBeNull();
    // A name after : is found out while it is typed.
    expect(unmetNote(state({ mode: "command" }), metModes(nothing, task({ best: ":w<CR>" })))).toBeNull();
  });
});

describe("whatIsLeft", () => {
  it("says the one thing that is left when the text is right", () => {
    const edit = task({ goal: "o▮ld" });
    expect(whatIsLeft("mode", edit, state({ mode: "insert" }), true)).toBe("The text is right. Press Esc to finish.");
    expect(whatIsLeft("recording", edit, state({ recording: "a" }), true)).toBe("Still recording. Press q.");
    expect(whatIsLeft("cursor", edit, state(), true)).toBe("The text is right. Now put the cursor on the ring.");
    expect(whatIsLeft("saved", edit, state(), true)).toBe("The text is right. Now save it.");
    const leave = task({ quit: "saved", goal: "six" });
    expect(whatIsLeft("quit", leave, state({ lines: ["six"] }), true)).toBe("The text is right. Now save it and leave Vim.");
    expect(whatIsLeft("quit", leave, state({ lines: ["sax"] }), true)).toBeNull();
    expect(whatIsLeft("text", edit, state(), true)).toBeNull();
    expect(whatIsLeft("pending", edit, state(), true)).toBeNull();
  });
  it("does not praise a text that was right from the start", () => {
    const move = task({ goal: "▮one" });
    expect(whatIsLeft("cursor", move, state(), false)).toBeNull();
    expect(whatIsLeft("mode", move, state({ mode: "insert" }), false)).toBe("Press Esc to go back to Normal mode.");
  });
  it("compares what a slot holds with what it should hold", () => {
    const copy = task({ registers: { a: "one two" } });
    expect(whatIsLeft("registers", copy, state({ registers: { a: { text: "one ", kind: "char" } } }), false)).toBe("Slot a holds “one ”. It should hold “one two”.");
    expect(whatIsLeft("registers", copy, state(), false)).toBeNull();
    const plain = task({ registers: { '"': "x\ny" } });
    expect(whatIsLeft("registers", plain, state({ registers: { '"': { text: "x", kind: "line" } } }), false)).toBe("You copied “x”. It should be 2 lines, from “x” to “y”.");
  });
  it("names the line at the top", () => {
    expect(whatIsLeft("top", task({ top: 12 }), state({ top: 13 }), false)).toBe("Line 14 is at the top now. It should be line 12.");
  });
});

describe("endOf", () => {
  it("says how a task ends when it is not with a text", () => {
    expect(endOf(task({}))).toBeNull();
    expect(endOf(task({ mode: "visual" }))).toBe("Keep it selected at the end.");
    expect(endOf(task({ quit: "saved", goal: "two" }))).toBe("At the end the text is saved and Vim is closed.");
    expect(endOf(task({ quit: "saved" }))).toBe("At the end Vim is closed.");
    expect(endOf(task({ quit: "unsaved" }))).toBe("At the end Vim is closed and nothing is saved.");
    expect(endOf(task({ saved: true }))).toBe("At the end the text is saved and Vim is still open.");
    expect(endOf(task({ registers: { a: "one" } }))).toBe("At the end slot a holds “one”.");
    expect(endOf(task({ top: 12 }))).toBe("At the end line 12 is the first line in the box.");
  });
});

describe("vimNote", () => {
  it("answers a command that does nothing", () => {
    expect(vimNote(state(), [event({ name: "f", arg: "z", failed: true })])).toEqual({ tone: "info", text: "There is no “z” after the cursor on this line." });
    expect(vimNote(state(), [event({ operator: "d", name: "i(", failed: true })])?.text).toBe("The cursor is not inside one of those here.");
    expect(vimNote(state(), [event({ name: "h", failed: true })])).toBeNull();
  });
  it("refuses aloud what the box does not know", () => {
    expect(vimNote(state({ message: "anything" }), [event({ name: "gs", failed: true, unknown: true })])).toEqual({ tone: "error", text: "This practice box does not know that command yet." });
  });
  it("passes on what Vim says", () => {
    expect(vimNote(state({ message: "3 fewer lines" }), [event({ name: "line", operator: "d" })])?.text).toBe("3 lines are gone.");
  });
});

describe("successWords", () => {
  it("counts against the short way", () => {
    expect(successWords(7, 7)).toBe("7 keys. That is the short way.");
    expect(successWords(1, 1)).toBe("1 key. That is the short way.");
    expect(successWords(14, 7)).toBe("14 keys. The short way has 7.");
    expect(successWords(5, 7)).toBe("5 keys. That is even shorter than our way, which has 7.");
  });
});

describe("asideWords", () => {
  it("is kind and names the way back", () => {
    expect(asideWords("j", 1, ["k"])).toBe("That was j. Press k to go back, or go your own way.");
    expect(asideWords("x", 1, ["u"])).toBe("That was x. Press u to take it back, or go your own way.");
    expect(asideWords("c", 3, ["<BS>", "<BS>", "<BS>"])).toBe("Your own way is fine too. Press Backspace 3 times to take it back, or go on.");
    expect(asideWords("a", 1, ["<Esc>", "u"])).toBe("That was a. Press Esc and then u to take it back, or go your own way.");
    expect(asideWords(null, 1, null)).toBe("You are on your own way. That is fine. Press Start again to follow the keys, or go on.");
  });
});

describe("for a screen reader", () => {
  it("says where the cursor is", () => {
    expect(describePlace(["one two"], { line: 0, col: 5 })).toBe("The cursor is on w in “two”.");
    expect(describePlace(["one two"], { line: 0, col: 3 })).toBe("The cursor is on the space after “one”.");
    expect(describePlace(["a", ""], { line: 1, col: 0 })).toBe("The cursor is on line 2, which is empty.");
    expect(describePlace(["a", "b(c"], { line: 1, col: 1 })).toBe("The cursor is on line 2, left bracket.");
    expect(describePlace(["ab"], { line: 0, col: 2 })).toBe("The cursor is at the end of the line.");
  });

  it("reads a marked text with its cursor or its selection", () => {
    expect(describeMarked("one ▮two")).toEqual(["one two", "The cursor is on t in “two”."]);
    expect(describeMarked("o▯ne\ntw▮o")).toEqual(["Line 1: one", "Line 2: two", "Selected from line 1, n in “one”, to line 2, o in “two”."]);
    expect(describeMarked("one two")).toEqual(["one two"]);
  });

  const at = (line: number, col: number, more: Partial<VimState> = {}) => state({ cursor: { line, col }, ...more });

  it("names a new mode once, and does not repeat what is typed", () => {
    expect(announcement(state(), state({ mode: "insert" }), [])).toBe("Insert mode.");
    expect(announcement(state({ mode: "insert" }), state(), [])).toBe("Normal mode.");
    expect(announcement(at(0, 0, { mode: "insert" }), at(0, 1, { mode: "insert", lines: ["xone two", "three"] }), [])).toBe("");
    // The word goes away with the w of ciw. What comes of it is heard at the Esc.
    expect(announcement(state(), state({ mode: "insert", lines: [" two", "three"] }), [])).toBe("Insert mode.");
    expect(announcement(state({ mode: "insert" }), state(), [event({ operator: "c", name: "iw", changed: true })])).toBe("Normal mode. Line 1: one two");
  });

  it("says the new line after a change", () => {
    expect(announcement(at(0, 0), at(0, 0), [event({ operator: "d", name: "w", changed: true })])).toBe("Line 1: one two");
    expect(announcement(at(0, 0), at(0, 0, { lines: ["two"] }), [event({ changed: true })])).toBe("two");
    expect(announcement(at(0, 0, { mode: "visual" }), at(1, 0), [event({ operator: "d", name: "selection", changed: true })])).toBe("Normal mode. Line 2: three");
  });

  it("says the line after a move to another one, and the word first when it is not at its start", () => {
    expect(announcement(at(0, 0), at(1, 0), [event({ name: "j" })])).toBe("Line 2: three");
    expect(announcement(at(1, 0), at(0, 4), [event({ name: "b" })])).toBe("two. Line 1: one two");
    expect(announcement(at(1, 0, { mode: "search" }), at(0, 4), [event({ name: "/" })])).toBe("Normal mode. two. Line 1: one two");
  });

  it("says the word or the character after a move on the line", () => {
    const heard = (from: number, to: number, line = "one two, Ana") => announcement(state({ lines: [line], cursor: { line: 0, col: from } }), state({ lines: [line], cursor: { line: 0, col: to } }), [event({})]);
    expect(heard(0, 4)).toBe("two");
    expect(heard(4, 6)).toBe("o in “two”");
    // One step is one character.
    expect(heard(0, 1)).toBe("n");
    expect(heard(4, 3)).toBe("space");
    expect(heard(6, 7)).toBe("comma");
    expect(heard(10, 9)).toBe("Ana");
    expect(heard(4, 4)).toBe("");
    expect(announcement(at(0, 0, { mode: "visual" }), at(0, 4, { mode: "visual" }), [])).toBe("two");
  });

  it("puts a note between the mode and the text, once for as long as it stands, and never says the mode twice", () => {
    const voice = new Voice();
    const later = { tone: "next" as const, text: "Visual mode. You learn this later. Press Esc." };
    expect(voice.after(state(), state({ mode: "visual" }), [], later)).toBe(later.text);
    expect(voice.after(at(0, 0, { mode: "visual" }), at(0, 4, { mode: "visual" }), [], later)).toBe("two");
    const left = { tone: "next" as const, text: "The text is right. Now save it." };
    expect(voice.after(state({ mode: "insert" }), state(), [event({ changed: true })], left)).toBe("Normal mode. The text is right. Now save it. Line 1: one two");
    expect(voice.after(state(), state(), [], left)).toBe("");
    expect(voice.after(state(), state(), [], null)).toBe("");
    expect(voice.after(state(), state(), [], left)).toBe(left.text);
    // What Vim says ends without a full stop.
    expect(voice.after(state(), state(), [event({ name: "u", changed: true })], { tone: "info", text: "1 change" })).toBe("1 change. Line 1: one two");
  });

  it("names the keys that are still to press", () => {
    expect(restOfKeys("ciwblue<Esc>")).toBe("c, i, w, type “blue”, Esc");
    expect(restOfKeys("ciwblue<Esc>", 2)).toBe("w, type “blue”, Esc");
    expect(restOfKeys("old<Esc>", 0, "insert")).toBe("type “old”, Esc");
    // Two letters of the word are there already.
    expect(restOfKeys("ciwblue<Esc>", 5)).toBe("type “ue”, Esc");
  });
});
