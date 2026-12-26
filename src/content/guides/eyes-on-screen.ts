import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const eyesOnScreen: Guide = {
  slug: "eyes-on-screen",
  title: "Stop looking at the keyboard",
  summary: "Looking down is the habit that holds most typists back. Here is how to break it without getting stuck.",
  minutes: 3,
  tryIt: { href: "/recall/find/", label: "Play Find the key" },
  sections: [
    {
      heading: "Why looking down holds you back",
      blocks: [
        p(
          "Your eyes can only be in one place. If they are on the keys, they are not on the text. Each glance down means losing your place, finding it again, and missing the mistakes you made while you were away.",
        ),
        p(
          "There is a second cost that is harder to notice. While your eyes find the keys, your fingers do not have to. They never learn the way by themselves, so you keep needing to look. The only way out is to stop looking and let your fingers do the finding.",
        ),
      ],
    },
    {
      heading: "Find your place by touch",
      blocks: [
        p(
          "You do not need your eyes to know where your hands are. `F` and `J` have small bumps. Put your index fingers on them and the rest of your fingers are on the home row.",
        ),
        p(
          "From there, every key is a fixed short trip: up, down, or one key to the side. Typid teaches each key as a trip from its home key and back again, so your finger always knows where it starts.",
        ),
      ],
    },
    {
      heading: "Make looking pointless",
      blocks: [
        p("Telling yourself not to look rarely works. It is easier to take the reason away."),
        list(
          "While you are learning, look at the keyboard picture on the screen instead of at your hands. It shows the next key and its finger, and your eyes stay up.",
          "Lay a cloth or a tea towel over your hands. It sounds silly and it works at once.",
          "Type in a dim room, or push the keyboard under a low shelf so the keys are hard to see.",
        ),
        p(
          "Typid fades its own hints as you improve. First it shows the key and the finger, then only the finger, then a blank keyboard, then nothing at all. A key moves to the next level when you keep getting it right without help, and steps back one level if you miss it twice in a row.",
        ),
      ],
    },
    {
      heading: "When you cannot find a key",
      blocks: [
        p(
          "This is the moment the habit is made or broken. Do not peek. Stop and ask yourself two things: which finger presses it, and which way does that finger move from home? Then try.",
        ),
        p(
          "If the wrong letter appears, press Backspace and try again. If you are truly stuck, look at the picture on the screen, never at your hands. One slow, correct press from memory teaches more than ten quick ones with a glance.",
        ),
        tip("Expect to be slower for a while. That is the price of the change, and you only pay it once."),
      ],
    },
    {
      heading: "Test your memory, not just your fingers",
      blocks: [
        p(
          "Knowing a key and being able to type it are not quite the same thing. Even fast typists often cannot say from memory where the letters are. Their fingers know the way inside familiar words, and get lost outside them.",
        ),
        p(
          "That is why Typid tests where keys are directly, away from normal typing. The Recall section has exercises for it: press a letter with the keyboard hidden, click where a letter lives on a blank keyboard, or place all 26 letters from memory.",
        ),
        p(
          "Every key has three lights: Place, Finger and Fluency. When all three are on, you know where the key is, which finger presses it, and you can type it without help. That is a key you no longer need to look for.",
        ),
      ],
    },
  ],
};
