import { describe, expect, it } from "vitest";
import {
  actionOfInput,
  describeActions,
  describeKeys,
  formatChords,
  formatKeys,
  isMacPlatform,
  resolveIsMac,
  tabIsTaught,
  taughtActions,
} from "./keys";

describe("formatKeys on Windows and Linux", () => {
  it("shows Mod as Ctrl", () => {
    expect(formatKeys(["Mod", "C"], false)).toEqual(["Ctrl", "C"]);
  });

  it("uses Ctrl for moving and deleting by word", () => {
    expect(formatKeys(["Mod", "Backspace"], false)).toEqual(["Ctrl", "Backspace"]);
    expect(formatKeys(["Mod", "←"], false)).toEqual(["Ctrl", "←"]);
  });

  it("leaves plain keys alone", () => {
    expect(formatKeys(["Backspace", "Delete", "Home", "End", "Enter", "Tab"], false)).toEqual([
      "Backspace",
      "Delete",
      "Home",
      "End",
      "Enter",
      "Tab",
    ]);
  });

  it("uses PC names for keys written the Mac way", () => {
    expect(formatKeys(["Option", "Return"], false)).toEqual(["Alt", "Enter"]);
  });

  it("draws arrows written as words", () => {
    expect(formatKeys(["Left", "ArrowRight", "up", "Down"], false)).toEqual(["←", "→", "↑", "↓"]);
  });

  it("writes letters as capitals", () => {
    expect(formatKeys(["mod", "v"], false)).toEqual(["Ctrl", "V"]);
  });
});

describe("formatKeys on a Mac", () => {
  it("shows Mod as the Cmd symbol with the word", () => {
    expect(formatKeys(["Mod", "C"], true)).toEqual(["⌘ Cmd", "C"]);
    expect(formatKeys(["Mod", "A", "Mod", "C", "Mod", "V"], true)).toEqual([
      "⌘ Cmd",
      "A",
      "⌘ Cmd",
      "C",
      "⌘ Cmd",
      "V",
    ]);
  });

  it("uses Option to move by word", () => {
    expect(formatKeys(["Mod", "←"], true)).toEqual(["⌥ Option", "←"]);
    expect(formatKeys(["Mod", "Shift", "→"], true)).toEqual(["⌥ Option", "Shift", "→"]);
  });

  it("uses Option and Delete to delete a word", () => {
    expect(formatKeys(["Mod", "Backspace"], true)).toEqual(["⌥ Option", "Delete"]);
  });

  it("calls Backspace Delete, and reaches forward delete with Fn", () => {
    expect(formatKeys(["Backspace"], true)).toEqual(["Delete"]);
    expect(formatKeys(["Delete"], true)).toEqual(["Fn", "Delete"]);
    expect(formatKeys(["Mod", "Delete"], true)).toEqual(["⌥ Option", "Fn", "Delete"]);
  });

  it("replaces Home and End, which a Mac laptop does not have", () => {
    expect(formatKeys(["Home"], true)).toEqual(["⌘ Cmd", "←"]);
    expect(formatKeys(["End"], true)).toEqual(["⌘ Cmd", "→"]);
    expect(formatKeys(["Shift", "End"], true)).toEqual(["Shift", "⌘ Cmd", "→"]);
    // Ctrl + Home is the top of the text on a PC; on a Mac that is Cmd + up.
    expect(formatKeys(["Mod", "Home"], true)).toEqual(["⌘ Cmd", "↑"]);
    expect(formatKeys(["Mod", "End"], true)).toEqual(["⌘ Cmd", "↓"]);
  });

  it("uses Cmd + Shift + Z for redo", () => {
    expect(formatKeys(["Mod", "Y"], true)).toEqual(["⌘ Cmd", "Shift", "Z"]);
    expect(formatKeys(["Mod", "Shift", "Z"], true)).toEqual(["⌘ Cmd", "Shift", "Z"]);
  });

  it("uses Mac names for Enter and Alt", () => {
    expect(formatKeys(["Enter", "Alt", "Tab"], true)).toEqual(["Return", "⌥ Option", "Tab"]);
  });

  it("decides each shortcut on its own", () => {
    expect(formatKeys(["Mod", "A", "Mod", "→"], true)).toEqual(["⌘ Cmd", "A", "⌥ Option", "→"]);
  });
});

describe("formatChords", () => {
  it("groups each held key with the key it is pressed with", () => {
    expect(formatChords(["Mod", "A", "Mod", "C", "→", "Mod", "V"], false)).toEqual([
      ["Ctrl", "A"],
      ["Ctrl", "C"],
      ["→"],
      ["Ctrl", "V"],
    ]);
  });

  it("keeps single keys apart", () => {
    expect(formatChords(["Backspace", "Delete"], false)).toEqual([["Backspace"], ["Delete"]]);
    expect(formatChords(["Backspace", "Delete"], true)).toEqual([["Delete"], ["Fn", "Delete"]]);
  });

  it("keeps a held key that has nothing after it", () => {
    expect(formatChords(["Shift"], false)).toEqual([["Shift"]]);
  });

  it("returns nothing for no keys", () => {
    expect(formatChords([], false)).toEqual([]);
    expect(formatKeys([], true)).toEqual([]);
  });
});

describe("describeKeys", () => {
  it("puts a single key into words", () => {
    expect(describeKeys(["Backspace"], false)).toEqual(["Press Backspace."]);
    expect(describeKeys(["End"], false)).toEqual(["Press End."]);
  });

  it("puts a shortcut into words", () => {
    expect(describeKeys(["Mod", "Backspace"], false)).toEqual(["Hold Ctrl and press Backspace."]);
    expect(describeKeys(["Mod", "Backspace"], true)).toEqual(["Hold Option and press Delete."]);
    expect(describeKeys(["End"], true)).toEqual(["Hold Cmd and press the right arrow."]);
  });

  it("names both held keys", () => {
    expect(describeKeys(["Mod", "Shift", "←"], false)).toEqual(["Hold Ctrl and Shift, then press the left arrow."]);
  });

  it("gives one sentence for each step", () => {
    expect(describeKeys(["Mod", "A", "Mod", "C", "→", "Mod", "V"], false)).toEqual([
      "Hold Ctrl and press A.",
      "Hold Ctrl and press C.",
      "Press the right arrow.",
      "Hold Ctrl and press V.",
    ]);
  });

  it("describes a held key on its own", () => {
    expect(describeKeys(["Shift"], false)).toEqual(["Hold Shift."]);
  });
});

describe("tabIsTaught", () => {
  it("is true only when the task's keys include Tab", () => {
    expect(tabIsTaught(["Tab"])).toBe(true);
    expect(tabIsTaught(["Enter", "tab"])).toBe(true);
    expect(tabIsTaught(["Mod", "C"])).toBe(false);
    expect(tabIsTaught([])).toBe(false);
  });
});

describe("isMacPlatform", () => {
  it("recognises Apple devices", () => {
    expect(isMacPlatform("MacIntel")).toBe(true);
    expect(isMacPlatform("macOS")).toBe(true);
    expect(isMacPlatform("iPhone")).toBe(true);
    expect(isMacPlatform("iPad")).toBe(true);
  });

  it("says no for everything else", () => {
    expect(isMacPlatform("Win32")).toBe(false);
    expect(isMacPlatform("Windows")).toBe(false);
    expect(isMacPlatform("Linux x86_64")).toBe(false);
    expect(isMacPlatform("")).toBe(false);
  });
});

describe("resolveIsMac", () => {
  it("follows the device when the setting is auto", () => {
    expect(resolveIsMac("auto", "MacIntel")).toBe(true);
    expect(resolveIsMac("auto", "Win32")).toBe(false);
  });

  it("follows the setting otherwise", () => {
    expect(resolveIsMac("mac", "Win32")).toBe(true);
    expect(resolveIsMac("pc", "MacIntel")).toBe(false);
  });
});

describe("taughtActions", () => {
  it("finds undo and redo, however redo is written", () => {
    expect(taughtActions(["Backspace", "Mod", "Z"])).toEqual(["undo"]);
    expect(taughtActions(["Mod", "Z", "Mod", "Y"])).toEqual(["undo", "redo"]);
    expect(taughtActions(["Mod", "Shift", "Z"])).toEqual(["redo"]);
    expect(taughtActions(["cmd", "z"])).toEqual(["undo"]);
  });

  it("finds copy, cut and paste among the other keys of a task", () => {
    expect(taughtActions(["Mod", "C", "→", "Mod", "V"])).toEqual(["copy", "paste"]);
    expect(taughtActions(["Mod", "X", "→", "Mod", "V"])).toEqual(["cut", "paste"]);
    expect(taughtActions(["Mod", "A", "Mod", "C", "→", "Enter", "Mod", "V"])).toEqual(["copy", "paste"]);
  });

  it("finds deleting by word, to the left and to the right", () => {
    expect(taughtActions(["Mod", "Backspace"])).toEqual(["deleteWordBack"]);
    expect(taughtActions(["Mod", "Delete"])).toEqual(["deleteWordForward"]);
    expect(taughtActions(["Mod", "←", "Mod", "Backspace"])).toEqual(["deleteWordBack"]);
  });

  it("names each action once", () => {
    expect(taughtActions(["Mod", "V", "Mod", "V"])).toEqual(["paste"]);
  });

  it("finds nothing in keys that only type, move or select", () => {
    expect(taughtActions(["Backspace", "Delete"])).toEqual([]);
    expect(taughtActions(["Home", "Mod", "→"])).toEqual([]);
    expect(taughtActions(["Shift", "→"])).toEqual([]);
    expect(taughtActions(["Mod", "Shift", "→"])).toEqual([]);
    expect(taughtActions(["Mod", "A"])).toEqual([]);
    // A plain letter is typing, not a shortcut.
    expect(taughtActions(["Z", "C", "V"])).toEqual([]);
    expect(taughtActions([])).toEqual([]);
  });
});

describe("actionOfInput", () => {
  it("reads the browser's name for a change to the text", () => {
    expect(actionOfInput("historyUndo")).toBe("undo");
    expect(actionOfInput("historyRedo")).toBe("redo");
    expect(actionOfInput("deleteByCut")).toBe("cut");
    expect(actionOfInput("insertFromPaste")).toBe("paste");
    expect(actionOfInput("deleteWordBackward")).toBe("deleteWordBack");
    expect(actionOfInput("deleteWordForward")).toBe("deleteWordForward");
  });

  it("is nothing for typing and plain deleting", () => {
    expect(actionOfInput("insertText")).toBeNull();
    expect(actionOfInput("deleteContentBackward")).toBeNull();
    expect(actionOfInput("")).toBeNull();
  });
});

describe("describeActions", () => {
  it("names one action, two, and three", () => {
    expect(describeActions(["undo"])).toBe("undo");
    expect(describeActions(["undo", "redo"])).toBe("undo and redo");
    expect(describeActions(["copy", "cut", "paste"])).toBe("copy, cut and paste");
  });

  it("says what the word keys do, once for both directions", () => {
    expect(describeActions(["deleteWordBack"])).toBe("the keys that delete a whole word");
    expect(describeActions(["deleteWordBack", "deleteWordForward"])).toBe("the keys that delete a whole word");
  });
});
