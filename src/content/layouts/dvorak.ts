import type { Layout } from "../types";

/**
 * US Dvorak (the "Dvorak Simplified Keyboard" as shipped by Windows, macOS and
 * Linux). The vowels sit on the left home row, the brackets move up to the
 * number row, and `- _` sits at the right end of the home row.
 * Each entry is physical key code -> [character, character with Shift].
 */
export const dvorak: Layout = {
  id: "dvorak",
  name: "Dvorak",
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
    Minus: ["[", "{"],
    Equal: ["]", "}"],
    // top row
    KeyQ: ["'", '"'],
    KeyW: [",", "<"],
    KeyE: [".", ">"],
    KeyR: ["p", "P"],
    KeyT: ["y", "Y"],
    KeyY: ["f", "F"],
    KeyU: ["g", "G"],
    KeyI: ["c", "C"],
    KeyO: ["r", "R"],
    KeyP: ["l", "L"],
    BracketLeft: ["/", "?"],
    BracketRight: ["=", "+"],
    Backslash: ["\\", "|"],
    // home row
    KeyA: ["a", "A"],
    KeyS: ["o", "O"],
    KeyD: ["e", "E"],
    KeyF: ["u", "U"],
    KeyG: ["i", "I"],
    KeyH: ["d", "D"],
    KeyJ: ["h", "H"],
    KeyK: ["t", "T"],
    KeyL: ["n", "N"],
    Semicolon: ["s", "S"],
    Quote: ["-", "_"],
    // bottom row
    KeyZ: [";", ":"],
    KeyX: ["q", "Q"],
    KeyC: ["j", "J"],
    KeyV: ["k", "K"],
    KeyB: ["x", "X"],
    KeyN: ["b", "B"],
    KeyM: ["m", "M"],
    Comma: ["w", "W"],
    Period: ["v", "V"],
    Slash: ["z", "Z"],
  },
};
