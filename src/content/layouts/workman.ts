import type { Layout } from "../types";

/**
 * Workman (OJ Bucao, 2010, https://workmanlayout.org). The home row reads A S H T G Y N E O I; the number
 * row and the punctuation keys stay where QWERTY has them, and `; :` moves to
 * the QWERTY P position.
 * Each entry is physical key code -> [character, character with Shift].
 */
export const workman: Layout = {
  id: "workman",
  name: "Workman",
  chars: {
    // number row
    Backquote: ["`", "~"],
    Digit1: ["1", "!"],
    Digit2: ["2", "@"],
    Digit3: ["3", "#"],
    Digit4: ["4", "$"],
    Digit5: ["5", "%"],
    Digit6: ["6", "^"],
    Digit7: ["7", "&"],
    Digit8: ["8", "*"],
    Digit9: ["9", "("],
    Digit0: ["0", ")"],
    Minus: ["-", "_"],
    Equal: ["=", "+"],
    // top row
    KeyQ: ["q", "Q"],
    KeyW: ["d", "D"],
    KeyE: ["r", "R"],
    KeyR: ["w", "W"],
    KeyT: ["b", "B"],
    KeyY: ["j", "J"],
    KeyU: ["f", "F"],
    KeyI: ["u", "U"],
    KeyO: ["p", "P"],
    KeyP: [";", ":"],
    BracketLeft: ["[", "{"],
    BracketRight: ["]", "}"],
    Backslash: ["\\", "|"],
    // home row
    KeyA: ["a", "A"],
    KeyS: ["s", "S"],
    KeyD: ["h", "H"],
    KeyF: ["t", "T"],
    KeyG: ["g", "G"],
    KeyH: ["y", "Y"],
    KeyJ: ["n", "N"],
    KeyK: ["e", "E"],
    KeyL: ["o", "O"],
    Semicolon: ["i", "I"],
    Quote: ["'", '"'],
    // bottom row
    KeyZ: ["z", "Z"],
    KeyX: ["x", "X"],
    KeyC: ["m", "M"],
    KeyV: ["c", "C"],
    KeyB: ["v", "V"],
    KeyN: ["k", "K"],
    KeyM: ["l", "L"],
    Comma: [",", "<"],
    Period: [".", ">"],
    Slash: ["/", "?"],
  },
};
