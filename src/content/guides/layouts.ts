import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const layouts: Guide = {
  slug: "layouts",
  title: "Alternative layouts",
  summary: "Dvorak, Colemak, Colemak-DH and Workman: what each one changes, what it costs to switch, and why QWERTY is fine.",
  minutes: 3,
  tryIt: { href: "/settings/", label: "Choose a layout" },
  sections: [
    {
      heading: "What a layout is",
      blocks: [
        p(
          "A layout decides which letter each key types. The keys do not move and neither do your fingers' zones. Only the letters change places. Almost every keyboard is sold with QWERTY, named after the first six letters of its top row.",
        ),
        p(
          "QWERTY itself is not quite the same in every country. On a UK keyboard for Windows, Linux or a Chromebook a few marks have other places: the double quote is above the `2` and `@` is above the `'`. If your keys look like that, choose QWERTY (UK) in the settings. On an Apple UK keyboard, choose QWERTY. Only three marks differ there: `#` is Option and `3`, and the key beside the left Shift types the backtick and `~`.",
        ),
        p(
          "QWERTY has one real weakness: many of the most common letters in English, such as `E`, `T`, `O` and `N`, are not on the home row, so your fingers travel more. Alternative layouts move the common letters under your resting fingers.",
        ),
      ],
    },
    {
      heading: "QWERTY is fine",
      blocks: [
        p(
          "This is the honest answer for most people. QWERTY is on every computer you will ever sit at. Shortcuts such as copy and paste are placed for it. Many very fast typists use it. Learning to touch type properly makes far more difference than which layout you do it on.",
        ),
        p(
          "If you are learning to touch type for the first time, learn QWERTY. You can always try another layout later, and what you learned about fingers and the home row carries over.",
        ),
      ],
    },
    {
      heading: "The four alternatives",
      blocks: [
        list(
          "Dvorak is the oldest. All the vowels sit on the left of the home row and common consonants on the right, so your hands often take turns. It is built into Windows, macOS and Linux. The cost: nearly every key moves, punctuation included, and the copy and paste shortcuts are scattered.",
          "Colemak changes fewer keys. The bottom-row shortcut keys and most punctuation stay where QWERTY has them, so it is easier to move to. Some people find it leans too much on the two middle columns, where `D` and `H` sit.",
          "Colemak-DH is Colemak with that complaint fixed. `D` and `H` move down to the bottom row, where the index fingers curl to reach them. You usually have to install it yourself.",
          "Workman also tries to cut sideways stretches, and puts common letters where each finger moves most easily. Fewer systems offer it. Its critics point out that some common letter pairs land on one finger.",
        ),
      ],
    },
    {
      heading: "What switching really costs",
      blocks: [
        list(
          "Weeks or months of being slow. You are learning the letters again from the start.",
          "Other people's computers, and shared ones at school or work, will still be QWERTY.",
          "Shortcuts move with the letters, unless the layout keeps them in place.",
          "Phones stay as they are, so you end up using two layouts anyway.",
        ),
        p(
          "What do you get back? Mostly comfort. Your fingers travel less and stay on the home row more, and some people find that easier on their hands. Do not expect a big jump in speed. People reach high speeds on every one of these layouts, QWERTY included, and no layout makes up for practice.",
        ),
      ],
    },
    {
      heading: "Who might want to switch",
      blocks: [
        list(
          "You type for many hours a day and want less finger movement.",
          "You never learned to touch type QWERTY, so you have less to unlearn.",
          "You mostly use your own computer.",
          "You enjoy the project. That is a perfectly good reason.",
        ),
        p(
          "If none of these fit, stay with QWERTY and put the time into practice. You will gain more.",
        ),
      ],
    },
    {
      heading: "Trying one in Typid",
      blocks: [
        p(
          "Pick a layout under Keyboard in the settings. The tests, the Recall exercises and the finger chart all follow it. The step-by-step course is written for QWERTY, US and UK, so on another layout use the tests and Recall to learn where the letters have moved to.",
        ),
        p(
          "You do not have to change anything on your computer to try one. Turn on the option to type in the chosen layout on a QWERTY computer, and Typid swaps the letters for you while you are on the site.",
        ),
        tip("Give a new layout at least two weeks of daily practice before you judge it. The first days feel bad on every layout."),
      ],
    },
  ],
};
