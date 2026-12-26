import type { Layout } from "../types";

/**
 * Colemak (Shai Coleman, 2006). Seventeen keys move from QWERTY; the number
 * row, the bottom-left shortcuts (Z X C V) and most punctuation stay put, and
 * `; :` moves to the QWERTY P position.
 *
 * Colemak also turns Caps Lock into a second Backspace. That is a change to an
 * action key, not a character, so it is not part of this table.
 * Each entry is physical key code -> [character, character with Shift].
 */
export const colemak: Layout = {
  id: "colemak",
  name: "Colemak",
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
    KeyW: ["w", "W"],
    KeyE: ["f", "F"],
    KeyR: ["p", "P"],
    KeyT: ["g", "G"],
    KeyY: ["j", "J"],
    KeyU: ["l", "L"],
    KeyI: ["u", "U"],
    KeyO: ["y", "Y"],
    KeyP: [";", ":"],
    BracketLeft: ["[", "{"],
    BracketRight: ["]", "}"],
    Backslash: ["\\", "|"],
    // home row
    KeyA: ["a", "A"],
    KeyS: ["r", "R"],
    KeyD: ["s", "S"],
    KeyF: ["t", "T"],
    KeyG: ["d", "D"],
    KeyH: ["h", "H"],
    KeyJ: ["n", "N"],
    KeyK: ["e", "E"],
    KeyL: ["i", "I"],
    Semicolon: ["o", "O"],
    Quote: ["'", '"'],
    // bottom row
    KeyZ: ["z", "Z"],
    KeyX: ["x", "X"],
    KeyC: ["c", "C"],
    KeyV: ["v", "V"],
    KeyB: ["b", "B"],
    KeyN: ["k", "K"],
    KeyM: ["m", "M"],
    Comma: [",", "<"],
    Period: [".", ">"],
    Slash: ["/", "?"],
  },
};
