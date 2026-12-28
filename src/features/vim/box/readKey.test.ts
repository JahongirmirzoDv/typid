import { describe, expect, it } from "vitest";
import { dvorak } from "@/content/layouts";
import type { Mode } from "@/engine/vim/types";
import { KeyReader, MAX_PASTE, type KeyDown, type Read } from "./readKey";

const down = (key: string, more: Partial<KeyDown> = {}): KeyDown => ({
  key,
  code: "",
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  shiftKey: false,
  altGraph: false,
  isComposing: false,
  repeat: false,
  ...more,
});
const ctrl = (key: string, more: Partial<KeyDown> = {}) => down(key, { ctrlKey: true, ...more });
const letter = (key: string, more: Partial<KeyDown> = {}) => down(key, { code: `Key${key.toUpperCase()}`, ...more });

const keys = (...list: string[]): Read => ({ do: "keys", keys: list });
const WAIT: Read = { do: "wait" };
const NOTHING: Read = { do: "nothing" };
const BROWSER: Read = { do: "browser" };

const press = (mode: Mode, e: KeyDown) => new KeyReader().keyDown(e, mode);
const input = (mode: Mode, inputType: string, data: string | null = null) => new KeyReader().beforeInput({ inputType, data }, mode);

describe("characters", () => {
  it("come with the text, not with the key", () => {
    const reader = new KeyReader();
    expect(reader.keyDown(letter("d"), "normal")).toEqual(WAIT);
    expect(reader.beforeInput({ inputType: "insertText", data: "d" }, "normal")).toEqual(keys("d"));
    expect(press("insert", down("$", { shiftKey: true, code: "Digit4" }))).toEqual(WAIT);
    expect(input("normal", "insertText", "<")).toEqual(keys("<"));
    expect(input("insert", "insertText", " ")).toEqual(keys(" "));
  });

  it("follow the character typed, whatever key it is on", () => {
    // d is on the H key of a Dvorak keyboard.
    const reader = new KeyReader();
    expect(reader.keyDown(down("d", { code: "KeyH" }), "normal")).toEqual(WAIT);
    expect(reader.beforeInput({ inputType: "insertText", data: "d" }, "normal")).toEqual(keys("d"));
  });

  it("are looked up in the layout of a learner whose system does not know it", () => {
    const reader = new KeyReader();
    reader.emulate = dvorak;
    expect(reader.keyDown(down("h", { code: "KeyH" }), "normal")).toEqual(keys("d"));
    expect(reader.keyDown(down("H", { code: "KeyH", shiftKey: true }), "insert")).toEqual(keys("D"));
    // Ctrl-r is on the O key there.
    expect(reader.keyDown(ctrl("o", { code: "KeyO" }), "normal")).toEqual(keys("<C-r>"));
    expect(reader.keyDown(down(" ", { code: "Space" }), "normal")).toEqual(WAIT);
  });

  it("come one by one when a held key repeats", () => {
    const reader = new KeyReader();
    expect(reader.keyDown(letter("j"), "normal")).toEqual(WAIT);
    // A Mac sends no text for a held letter, so in Normal mode the press itself is read.
    expect(reader.keyDown(letter("j", { repeat: true }), "normal")).toEqual(keys("j"));
    expect(reader.keyDown(letter("j", { repeat: true }), "visual")).toEqual(keys("j"));
    expect(reader.keyDown(letter("j", { repeat: true }), "insert")).toEqual(WAIT);
  });

  it("are not run as commands when a phone offers a whole word", () => {
    expect(input("normal", "insertText", "delete")).toEqual(NOTHING);
    expect(input("insert", "insertText", "hey")).toEqual(keys("h", "e", "y"));
  });
});

describe("named keys", () => {
  it.each([
    ["Escape", "<Esc>"],
    ["Enter", "<CR>"],
    ["Backspace", "<BS>"],
    ["Delete", "<Del>"],
    ["ArrowUp", "<Up>"],
    ["ArrowDown", "<Down>"],
    ["ArrowLeft", "<Left>"],
    ["ArrowRight", "<Right>"],
    ["Home", "<Home>"],
    ["End", "<End>"],
  ])("%s is %s", (key, vim) => {
    expect(press("normal", down(key))).toEqual(keys(vim));
    expect(press("insert", down(key))).toEqual(keys(vim));
  });

  it("take Page Down as Vim does, but not while typing", () => {
    expect(press("normal", down("PageDown"))).toEqual(keys("<C-f>"));
    expect(press("visual", down("PageUp"))).toEqual(keys("<C-b>"));
    expect(press("insert", down("PageUp"))).toEqual(NOTHING);
  });

  it("never let an arrow with Alt or Ctrl turn the page of the browser", () => {
    expect(press("normal", down("ArrowLeft", { altKey: true }))).toEqual(NOTHING);
    expect(press("insert", ctrl("ArrowRight"))).toEqual(NOTHING);
  });

  it("are left out when they mean nothing here", () => {
    for (const key of ["Shift", "Control", "CapsLock", "Alt", "Meta", "ContextMenu"]) expect(press("normal", down(key))).toEqual(BROWSER);
    expect(press("normal", down("Insert"))).toEqual(NOTHING);
  });
});

describe("Tab", () => {
  it("leaves the box, and types spaces in Insert mode", () => {
    for (const mode of ["normal", "visual", "visual-line", "visual-block", "command", "search"] as const) {
      expect(press(mode, down("Tab"))).toEqual({ do: "leave" });
    }
    expect(press("insert", down("Tab"))).toEqual(keys("<Tab>"));
    expect(press("replace", down("Tab"))).toEqual(keys("<Tab>"));
  });

  it("goes back with Shift from every mode, and belongs to the browser with Ctrl", () => {
    expect(press("insert", down("Tab", { shiftKey: true }))).toEqual({ do: "leave" });
    expect(press("insert", ctrl("Tab"))).toEqual(BROWSER);
  });
});

describe("chords with Ctrl", () => {
  it("are Vim's", () => {
    expect(press("normal", ctrl("r", { code: "KeyR" }))).toEqual(keys("<C-r>"));
    expect(press("normal", ctrl("i", { code: "KeyI" }))).toEqual(keys("<C-i>"));
    expect(press("insert", ctrl("w", { code: "KeyW" }))).toEqual(keys("<C-w>"));
    expect(press("normal", ctrl("]", { code: "BracketRight" }))).toEqual(keys("<C-]>"));
    expect(press("normal", ctrl("^", { code: "Digit6", shiftKey: true }))).toEqual(keys("<C-^>"));
  });

  it("do not mind Caps Lock", () => {
    expect(press("normal", ctrl("R", { code: "KeyR" }))).toEqual(keys("<C-r>"));
  });

  it("have second names, as in Vim", () => {
    expect(press("insert", ctrl("[", { code: "BracketLeft" }))).toEqual(keys("<Esc>"));
    expect(press("normal", ctrl("m", { code: "KeyM" }))).toEqual(keys("<CR>"));
    expect(press("insert", ctrl("h", { code: "KeyH" }))).toEqual(keys("<BS>"));
    // Ctrl-j is a new line while typing, and j everywhere else.
    expect(press("insert", ctrl("j", { code: "KeyJ" }))).toEqual(keys("<CR>"));
    expect(press("command", ctrl("j", { code: "KeyJ" }))).toEqual(keys("<CR>"));
    expect(press("normal", ctrl("j", { code: "KeyJ" }))).toEqual(keys("j"));
    // For browsers that paste with Ctrl-v.
    expect(press("normal", ctrl("q", { code: "KeyQ" }))).toEqual(keys("<C-v>"));
  });

  it("paste with Ctrl-v while typing", () => {
    expect(press("normal", ctrl("v", { code: "KeyV" }))).toEqual(keys("<C-v>"));
    expect(press("insert", ctrl("v", { code: "KeyV" }))).toEqual(BROWSER);
  });

  it("are read from the key when the letters are not English", () => {
    expect(press("normal", ctrl("к", { code: "KeyR" }))).toEqual(keys("<C-r>"));
  });

  it("stay the browser's for zoom, tabs and its own tools", () => {
    for (const key of ["1", "0", "=", "-", "+"]) expect(press("normal", ctrl(key))).toEqual(BROWSER);
    expect(press("normal", ctrl("P", { code: "KeyP", shiftKey: true }))).toEqual(BROWSER);
    expect(press("normal", ctrl("I", { code: "KeyI", shiftKey: true }))).toEqual(BROWSER);
  });
});

describe("keys that are never the box's", () => {
  it("are Cmd chords, F keys and Alt with a letter", () => {
    expect(press("normal", down("r", { metaKey: true, code: "KeyR" }))).toEqual(BROWSER);
    expect(press("insert", down("v", { metaKey: true, code: "KeyV" }))).toEqual(BROWSER);
    expect(press("normal", down("F5", { code: "F5" }))).toEqual(BROWSER);
    expect(press("normal", down("f", { altKey: true, code: "KeyF" }))).toEqual(WAIT);
  });
});

describe("AltGr", () => {
  it("makes a character and never a chord", () => {
    expect(press("normal", down("{", { code: "Digit7", altGraph: true }))).toEqual(WAIT);
    // Windows says Ctrl and Alt for it.
    expect(press("normal", down("[", { code: "Digit8", ctrlKey: true, altKey: true }))).toEqual(WAIT);
    expect(press("normal", down("@", { code: "KeyQ", ctrlKey: true, altKey: true, altGraph: true }))).toEqual(WAIT);
    // Option on a Mac.
    expect(press("normal", down("]", { code: "Digit6", altKey: true }))).toEqual(WAIT);
  });
});

describe("deleting a word", () => {
  it("is Ctrl-w while typing, with Option on a Mac and Ctrl elsewhere", () => {
    expect(press("insert", down("Backspace", { altKey: true }))).toEqual(keys("<C-w>"));
    expect(press("insert", ctrl("Backspace"))).toEqual(keys("<C-w>"));
    expect(press("command", ctrl("Backspace"))).toEqual(keys("<C-w>"));
    expect(press("normal", ctrl("Backspace"))).toEqual(keys("<BS>"));
    expect(input("insert", "deleteWordBackward")).toEqual(keys("<C-w>"));
    expect(input("normal", "deleteWordBackward")).toEqual(keys("<BS>"));
  });
});

describe("dead keys", () => {
  it("say that one more key is wanted, then count as one key", () => {
    const reader = new KeyReader();
    expect(reader.keyDown(down("Dead", { code: "Backquote" }), "normal")).toEqual({ do: "wait", note: "dead" });
    // Windows: the finished character comes as text.
    expect(reader.beforeInput({ inputType: "insertText", data: "^" }, "normal")).toEqual(keys("^"));
  });

  it("finish as a composition on a Mac", () => {
    const reader = new KeyReader();
    reader.keyDown(down("Dead", { code: "KeyI", altKey: true }), "normal");
    reader.compositionStart();
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "^" }, "normal")).toEqual(WAIT);
    reader.keyDown(down(" ", { code: "Space", isComposing: true }), "normal");
    expect(reader.compositionEnd("^", "normal")).toEqual(keys("^"));
  });

  it("come apart in Normal mode when a letter followed too soon", () => {
    // ^ and then a gives one letter, but ^ and a were meant.
    const reader = new KeyReader();
    reader.keyDown(down("Dead", { code: "BracketLeft" }), "normal");
    reader.keyDown(down("â", { code: "KeyA" }), "normal");
    expect(reader.beforeInput({ inputType: "insertText", data: "â" }, "normal")).toEqual(keys("^", "a"));
  });

  it("give the letter with its accent while typing", () => {
    const reader = new KeyReader();
    reader.keyDown(down("Dead", { code: "BracketLeft" }), "insert");
    reader.keyDown(down("â", { code: "KeyA" }), "insert");
    expect(reader.beforeInput({ inputType: "insertText", data: "â" }, "insert")).toEqual(keys("â"));
  });
});

describe("other alphabets", () => {
  it("are read by the place of the key in Normal and Visual mode", () => {
    expect(press("normal", down("о", { code: "KeyJ" }))).toEqual({ do: "keys", keys: ["j"], note: "alphabet" });
    expect(press("visual", down("Ц", { code: "KeyW", shiftKey: true }))).toEqual({ do: "keys", keys: ["W"], note: "alphabet" });
    // ж is on the ; key.
    expect(press("normal", down("ж", { code: "Semicolon" }))).toEqual({ do: "keys", keys: [";"], note: "alphabet" });
  });

  it("say it another way for a letter of a Latin alphabet", () => {
    expect(press("normal", down("ö", { code: "Semicolon" }))).toEqual({ do: "keys", keys: [";"], note: "place" });
  });

  it("type what was typed in Insert mode and after : or /", () => {
    expect(press("insert", down("о", { code: "KeyJ" }))).toEqual(WAIT);
    expect(press("search", down("о", { code: "KeyJ" }))).toEqual(WAIT);
    expect(input("insert", "insertText", "о")).toEqual(keys("о"));
  });
});

describe("compositions", () => {
  const phone = (reader: KeyReader) => reader.keyDown(down("Unidentified"), "insert");

  it("type letter by letter on a phone", () => {
    const reader = new KeyReader();
    expect(phone(reader)).toEqual(WAIT);
    reader.compositionStart();
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "h" }, "insert")).toEqual(keys("h"));
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "he" }, "insert")).toEqual(keys("e"));
    // The keyboard changed its mind about a letter.
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "hi" }, "insert")).toEqual(keys("<BS>", "i"));
    expect(reader.compositionEnd("hi", "insert")).toEqual(NOTHING);
  });

  it("work with no keydown at all", () => {
    const reader = new KeyReader();
    reader.compositionStart();
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "j" }, "normal")).toEqual(keys("j"));
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "jj" }, "normal")).toEqual(keys("j"));
    // Taking letters back is no command.
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "j" }, "normal")).toEqual(NOTHING);
    expect(reader.compositionEnd("j", "normal")).toEqual(NOTHING);
    expect(reader.beforeInput({ inputType: "deleteContentBackward", data: null }, "insert")).toEqual(keys("<BS>"));
    expect(reader.beforeInput({ inputType: "insertLineBreak", data: null }, "insert")).toEqual(keys("<CR>"));
  });

  it("wait for the end when an input method builds a word", () => {
    const reader = new KeyReader();
    expect(reader.keyDown(down("Process", { code: "KeyK" }), "insert")).toEqual(WAIT);
    reader.compositionStart();
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "k" }, "insert")).toEqual(WAIT);
    // Enter and Esc belong to the list of the input method.
    expect(reader.keyDown(down("Enter", { isComposing: true }), "insert")).toEqual(WAIT);
    expect(reader.beforeInput({ inputType: "insertCompositionText", data: "か" }, "insert")).toEqual(WAIT);
    expect(reader.compositionEnd("か", "insert")).toEqual(keys("か"));
    // Some browsers send the finished text once more.
    expect(reader.beforeInput({ inputType: "insertFromComposition", data: "か" }, "insert")).toEqual(NOTHING);
  });

  it("have no place in Normal mode", () => {
    const reader = new KeyReader();
    reader.keyDown(down("Process", { code: "KeyK" }), "normal");
    reader.compositionStart();
    expect(reader.compositionEnd("か", "normal")).toEqual({ do: "nothing", note: "method" });
  });
});

describe("paste", () => {
  it("is typed in Insert mode only", () => {
    expect(input("insert", "insertFromPaste", "a\r\nb")).toEqual(keys("a", "<CR>", "b"));
    expect(input("normal", "insertFromPaste", "dd")).toEqual({ do: "nothing", note: "paste" });
    expect(input("command", "insertFromPaste", "q!")).toEqual({ do: "nothing", note: "paste" });
  });

  it("stops at two thousand characters", () => {
    const read = input("insert", "insertFromPaste", "x".repeat(MAX_PASTE + 50));
    expect(read.do === "keys" && read.keys.length).toBe(2000);
  });
});

it("does nothing with drops, the browser's undo and corrections", () => {
  for (const type of ["insertFromDrop", "historyUndo", "historyRedo", "insertReplacementText", "formatBold", "deleteByCut"]) {
    expect(input("insert", type, "text")).toEqual(NOTHING);
  }
});
