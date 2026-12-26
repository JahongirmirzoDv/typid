import { list, p, steps, tip } from "./blocks";
import type { Guide } from "./types";

export const shiftKeys: Guide = {
  slug: "shift-keys",
  title: "Using both Shift keys",
  summary: "There are two Shift keys for a reason. Hold Shift with one hand and press the key with the other.",
  minutes: 2,
  tryIt: { href: "/learn/caps-left-shift/", label: "Practise left Shift" },
  sections: [
    {
      heading: "The rule: use the opposite hand",
      blocks: [
        p(
          "To type a capital letter, hold Shift with the pinky of one hand and press the letter with the other hand. The hand that types the letter never holds Shift.",
        ),
        list(
          "Capital `J` is typed by the right hand, so hold left Shift.",
          "Capital `F` is typed by the left hand, so hold right Shift.",
          "Capital `A` is typed by the left pinky, so hold right Shift.",
        ),
      ],
    },
    {
      heading: "Why not just use one",
      blocks: [
        p(
          "Many people only ever use left Shift. That works well for half the alphabet. For the other half, one hand has to hold Shift and stretch for a letter at the same time. The hand twists, the fingers leave the home row, and the next few letters are slower because the hand has to find its way back.",
        ),
        p(
          "With both Shift keys, every capital is the same easy move: one pinky goes down, one finger of the other hand taps the letter, and both hands are still at home.",
        ),
      ],
    },
    {
      heading: "The movement, step by step",
      blocks: [
        steps(
          "Reach your pinky down to Shift. Keep your other fingers close to the home row.",
          "Hold Shift down.",
          "Tap the letter with the other hand.",
          "Let go of Shift.",
          "Bring the pinky back to its home key: `A` on the left, `;` on the right.",
        ),
        p(
          "Two mistakes are common. If you let go of Shift too early you get a small letter. If you hold it too long, the second letter comes out as a capital too, as in \"THe\". Both go away when you slow down and say the steps to yourself: hold, tap, let go.",
        ),
      ],
    },
    {
      heading: "Symbols follow the same rule",
      blocks: [
        p("Punctuation and symbols that need Shift work in exactly the same way. Find which hand presses the key, then hold Shift with the other."),
        list(
          "`!` is on the `1` key under the left pinky, so hold right Shift.",
          "`?` is under the right pinky, so hold left Shift.",
          "`:` and `\"` are under the right pinky too. Hold left Shift.",
          "`@` is on the `2` key under the left ring finger, so hold right Shift.",
        ),
      ],
    },
    {
      heading: "What about Caps Lock",
      blocks: [
        p(
          "Caps Lock turns every letter into a capital until you press it again. It is useful for a whole heading or a long code name in capitals. For a single capital, Shift is quicker, and it cannot be left on by accident.",
        ),
      ],
    },
    {
      heading: "How Typid helps",
      blocks: [
        p(
          "A web page cannot see your fingers, but it can tell which of the two Shift keys you pressed. In the Shift lessons Typid checks this and tells you when you used the Shift key on the same side as the letter.",
        ),
        p(
          "The course teaches left Shift first, with capitals for the right hand. Then it teaches right Shift, with capitals for the left hand. After that it mixes the two in names and full sentences.",
        ),
        tip(
          "If you have used one Shift key for years, the other will feel strange for a few days. That is normal. Keep going and it soon becomes the easy one.",
        ),
      ],
    },
  ],
};
