import { describe, expect, it } from "vitest";
import type { VimTask } from "@/content/vim/types";
import { createVim, press, run } from "@/engine/vim/index";
import { startTask, whatIsMissing } from "@/engine/vim/task";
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
    ['E353: Nothing in register "', "There is nothing to paste yet."],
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
  it("names the unit about the keys that other editors add", () => {
    const told = (keys: string) => vimNote(run(createVim("▮one\ntwo"), keys).state, run(createVim("▮one\ntwo"), keys).events)?.text;
    for (const keys of ["gcc", "gcj", "Vjgc", "gd", "gD"]) expect(told(keys), keys).toBe("This box does not do that. You read about it in “Vim at work”.");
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
    expect(whatIsLeft("mode", edit, run(createVim("▮ld"), "io").state, true)).toBe("The text is right. Press Esc to finish.");
    expect(whatIsLeft("recording", edit, state({ recording: "a" }), true)).toBe("Still recording. Press q.");
    expect(whatIsLeft("cursor", edit, state(), true)).toBe("The text is right. Now put the cursor on the ring.");
    expect(whatIsLeft("saved", edit, state(), true)).toBe("The text is right. Now save it.");
    const leave = task({ quit: "saved", goal: "six" });
    expect(whatIsLeft("quit", leave, state({ lines: ["six"] }), true)).toBe("The text is right. Now save it and leave Vim.");
    expect(whatIsLeft("quit", leave, state({ lines: ["six"], modified: false }), true)).toBe("It is saved. Now leave Vim.");
    expect(whatIsLeft("quit", leave, state({ lines: ["sax"], modified: false }), true)).toBeNull();
    expect(whatIsLeft("quit", leave, state({ lines: ["sax"] }), true)).toBeNull();
    expect(whatIsLeft("text", edit, state(), true)).toBeNull();
    expect(whatIsLeft("pending", edit, state(), true)).toBeNull();
  });
  it("does not praise a text that was right from the start", () => {
    const move = task({ goal: "▮one" });
    expect(whatIsLeft("cursor", move, state(), false)).toBeNull();
    expect(whatIsLeft("mode", move, state({ mode: "insert" }), false)).toBe("Press Esc to go back to Normal mode.");
  });
  it("says shortly what is wrong with a copied text: what it should be stands above the box", () => {
    const held = (name: string, text: string, wanted: string) => whatIsLeft("registers", task({ registers: { [name]: wanted } }), state({ registers: { [name]: { text, kind: "char" } } }), false);
    expect(held("a", "one ", "one two")).toBe("Slot a has only a part: “one ”.");
    expect(held('"', "one two", "one")).toBe("Your copy now has too much: “one two”.");
    expect(held("a", "six", "one")).toBe("Slot a has “six”. That is not the right text.");
    // A space at the end cannot be seen.
    expect(held('"', "one ", "one")).toBe("Your copy now has “one” with a space too many.");
    expect(held('"', "one", "one ")).toBe("Your copy now has “one” without its space.");
    expect(held("a", "March\nJuly", "March\nMay\nJuly")).toBe("Slot a has 2 of the 3 lines.");
    expect(held('"', "March", "March\nMay\nJuly")).toBe("Your copy now has 1 of the 3 lines.");
    expect(held("a", "March\nMay\nJuly", "March\nMay")).toBe("Slot a has 3 lines. It should have 2.");
    expect(held('"', "March\nMay", "May")).toBe("Your copy now has 2 lines. It should have 1.");
    expect(held("a", "June\nMay", "March\nMay")).toBe("Slot a has 2 lines, but not the right ones.");
    expect(held("a", "June and all the other months of the year", "March")).toBe("Slot a has “June and all the other…”. That is not the right text.");
    expect(whatIsLeft("registers", task({ registers: { a: "one" } }), state(), false)).toBeNull();
  });

  /** After these keys, as the box asks it. */
  const left = (t: VimTask, keys: string) => {
    const { state: now, events } = run(startTask(t), keys);
    const missing = whatIsMissing(t, now, events);
    return missing && whatIsLeft(missing, t, now, true);
  };

  it("does not promise the end while a number waits for the Esc", () => {
    const nine = task({ start: "Room: ▮5 euros", goal: "Room: 95 euros", best: "i9<Esc>" });
    expect(left(nine, "i9")).toBe("The text is right. Press Esc to finish.");
    expect(left(nine, "9i9")).toBe("The 9 before the i writes it nine times. Press Esc, then u.");
    expect(left(nine, "2i9")).toBe("The 2 before the i writes it twice. Press Esc, then u.");
    expect(left(nine, "45i9")).toBe("The 45 before the i writes it 45 times. Press Esc, then u.");
    // A 1 changes nothing.
    expect(left(nine, "1i9")).toBe("The text is right. Press Esc to finish.");
    // I on a box of two lines types on the second one at the Esc.
    const box = task({ start: "▮a\nb", goal: "xa\nb", best: "ix<Esc>" });
    expect(left(box, "<C-v>jIx")).toBe("Esc will change more lines. Press Esc, then u.");
  });

  it("names the space when only spaces are wrong", () => {
    const flour = task({ start: "▮500 flour\n2 eggs", goal: "flour: 500\neggs: 2", best: "x" });
    expect(left(flour, "dwA: <Esc>pj0dwA: <Esc>p")).toBe("There is one space too many at the end of lines 1 and 2.");
    expect(left(flour, "dwA: <Esc>pxj0dwA: <Esc>p")).toBe("There is one space too many at the end of line 2.");
    const one = task({ start: "▮one", goal: "one two cat", best: "A two cat<Esc>" });
    expect(left(one, "A two  cat<Esc>")).toBe("There is one space too many before “cat”.");
    expect(left(one, "A twocat<Esc>")).toBe("A space is missing before “cat”.");
    expect(left(one, "A two cat  <Esc>")).toBe("There are 2 spaces too many at the end of the line.");
    expect(left(one, "I <Esc>A two cat<Esc>")).toBe("There is one space too many at the start of the line.");
    const list = task({ start: "▮a\nb\nc", goal: "a x, y\nb\nc", best: "A x, y<Esc>" });
    expect(left(list, "A x,y<Esc>")).toBe("A space is missing before “y” on line 1.");
    expect(left(list, "A x, y<Esc>jA<CR><Esc>")).toBeNull();
  });

  it("waits with it until the learner has finished typing, and is quiet when the task is about spaces", () => {
    const one = task({ start: "▮one", goal: "one two", best: "A two<Esc>" });
    expect(left(one, "A two ")).toBeNull();
    expect(left(one, "A two <Esc>d")).toBeNull();
    const indent = task({ start: "a▮b\nc", goal: "  ab\nc", best: ">>" });
    expect(left(indent, "l")).toBeNull();
    expect(left(indent, ">>>>")).toBeNull();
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
    expect(endOf(task({ registers: { a: "one", b: "two" } }))).toBe("At the end slot a holds “one” and slot b holds “two”.");
    expect(endOf(task({ registers: { a: "one", b: "two", c: "six" } }))).toBe("At the end slot a holds “one”, slot b holds “two” and slot c holds “six”.");
    // Slots have no name yet when copying is taught.
    expect(endOf(task({ registers: { '"': "one" } }))).toBe("At the end you have copied “one”.");
    expect(endOf(task({ registers: { '"': "one\ntwo\nsix" } }))).toBe("At the end you have copied 3 lines, from “one” to “six”.");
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
  it("says why a recording does not play while it is still made", () => {
    const play = (keys: string) => {
      const before = run(createVim("▮one\ntwo"), keys).state;
      const { state: now, events } = press(before, "a");
      return vimNote(now, events);
    };
    expect(play("qaA:<Esc>j@")).toEqual({ tone: "error", text: "You are still recording. Press q first, then @a." });
    // There is an older recording in the slot, which is played.
    expect(play("qaxqqaj@")?.text).toBe("You are still recording. Press q first, then @a.");
    // A recording that ends with itself: the slot was emptied for it on purpose.
    expect(play("qaqqaA:<Esc>j@")).toBeNull();
    expect(play("qaA:<Esc>jq@")).toBeNull();
  });
  it("explains a number that has written the text many times", () => {
    const after = (keys: string) => {
      const { state: now, events } = run(createVim("▮5"), keys);
      return vimNote(now, events)?.text ?? null;
    };
    expect(after("9i9<Esc>")).toBe("The 9 before the i wrote it nine times. u takes it back.");
    expect(after("i9<Esc>")).toBeNull();
    expect(after("9i<Esc>")).toBeNull();
    expect(after("2cwx<Esc>")).toBeNull();
  });
  it("says what u and Ctrl-r did, where Vim only counts lines", () => {
    const after = (keys: string) => {
      const { state: now, events } = run(createVim("▮one two\nthree\nfour"), keys);
      return vimNote(now, events)?.text ?? null;
    };
    expect(after("xu")).toBe("One change taken back.");
    expect(after("ddu")).toBe("One change taken back.");
    expect(after("xxx2u")).toBe("2 changes taken back.");
    expect(after("xu<C-r>")).toBe("One change brought back.");
    // More than there was.
    expect(after("x5u")).toBe("There is nothing more to undo.");
    expect(after("u")).toBe("There is nothing more to undo.");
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
    expect(successWords(3, 3, true)).toBe("3 keys, without the change you took back. That is the short way.");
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
