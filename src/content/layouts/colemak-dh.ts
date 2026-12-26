import type { Layout } from "../types";

/**
 * Colemak-DH, ANSI variant (the current standard, with M on the home row).
 * It is Colemak with D and H moved out of the centre column: G takes the
 * centre of the left home row and M the centre of the right one, B moves up
 * beside P, and K and H sit on the right bottom row. On an ANSI keyboard the
 * left bottom row reads X C D V, with Z in the middle (the QWERTY B position).
 *
 * The designers pair this bottom row with an "angle" fingering (X with the
 * ring finger, C with the middle, D with the index). Typid's fingers come from
 * the physical key in `keys.ts`, so it teaches the standard column fingering.
 * Each entry is physical key code -> [character, character with Shift].
 */
export const colemakDh: Layout = {
  id: "colemak-dh",
  name: "Colemak-DH",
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
    KeyT: ["b", "B"],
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
    KeyG: ["g", "G"],
    KeyH: ["m", "M"],
    KeyJ: ["n", "N"],
    KeyK: ["e", "E"],
    KeyL: ["i", "I"],
    Semicolon: ["o", "O"],
    Quote: ["'", '"'],
    // bottom row
    KeyZ: ["x", "X"],
    KeyX: ["c", "C"],
    KeyC: ["d", "D"],
    KeyV: ["v", "V"],
    KeyB: ["z", "Z"],
    KeyN: ["k", "K"],
    KeyM: ["h", "H"],
    Comma: [",", "<"],
    Period: [".", ">"],
    Slash: ["/", "?"],
  },
};
