import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const scores: Guide = {
  slug: "scores",
  title: "How your scores are calculated",
  summary: "What WPM, raw speed, accuracy and consistency mean, how each one is worked out, and one example with real numbers.",
  minutes: 3,
  tryIt: { href: "/", label: "Take a test" },
  sections: [
    {
      heading: "Four numbers",
      blocks: [
        p(
          "After every test Typid shows four numbers: WPM, raw speed, accuracy and consistency. They are all worked out from a record of every key you pressed and when you pressed it.",
        ),
      ],
    },
    {
      heading: "WPM: words per minute",
      blocks: [
        p(
          "Real words have different lengths, so a \"word\" here always means five characters, and a space counts as a character. That way a test full of long words is as fair as a test full of short ones.",
        ),
        p(
          "Only correct words count. Typid adds up the characters in every word you typed correctly, plus the space after each one. It divides by five to get words, then divides by the minutes you typed for. The word you are in the middle of when the time runs out counts as far as you got, if it is right so far.",
        ),
        p(
          "A word with a mistake left in it adds nothing, even if only one letter is wrong. If you go back and fix it, it counts in full.",
        ),
      ],
    },
    {
      heading: "Raw speed",
      blocks: [
        p(
          "Raw speed is worked out the same way, but it counts every character on the line when the test ends, right or wrong. It shows how fast your fingers were moving.",
        ),
        p(
          "The gap between raw speed and WPM is what your mistakes cost you. A big gap means that slowing down a little would make you faster.",
        ),
      ],
    },
    {
      heading: "Accuracy",
      blocks: [
        p(
          "Accuracy looks at key presses, not at the finished text. It is the number of correct presses divided by all your presses.",
        ),
        list(
          "A wrong press still counts as wrong after you fix it with Backspace.",
          "Pressing the space bar to leave a word that still has a mistake in it counts as a wrong press too.",
          "Backspace itself is not counted either way.",
        ),
        p(
          "So you cannot repair your accuracy by correcting. It measures how often your fingers hit the right key the first time, which is the thing worth improving.",
        ),
      ],
    },
    {
      heading: "Mistakes",
      blocks: [
        p(
          "The chart counts slips, not wrong presses. A slip is a wrong letter, a letter left out, a letter too many, or two letters in the wrong order.",
        ),
        p(
          "Type \"mrning\" for \"morning\" and you left out one letter: that is one mistake. Accuracy is stricter. It checks each press against its own place in the word, so the five letters after the gap count as wrong too.",
        ),
        p(
          "In a lesson, accuracy goes by slips too.",
        ),
      ],
    },
    {
      heading: "Consistency",
      blocks: [
        p(
          "Consistency shows how even your speed was. Typid works out your speed in each second of the test, then compares how much those speeds vary with their average. Typing at exactly the same speed every second would score 100. Bursts and stalls bring the score down.",
        ),
        p(
          "As a rough guide: if your average is 60 WPM and a typical second is about 12 WPM above or below that, the variation is a fifth of your average and your consistency is about 80. Tests shorter than ten seconds get no score: there are too few seconds to compare.",
        ),
      ],
    },
    {
      heading: "A worked example",
      blocks: [
        p(
          "You take a 30-second test, which is half a minute. You finish 26 words. Of those, 24 are correct and 2 have one wrong letter each that you did not fix. You also pressed 4 other wrong keys along the way and fixed them.",
        ),
        list(
          "The 24 correct words and their spaces come to 130 characters. WPM is 130 / 5 / 0.5 = 52.",
          "The 2 wrong words are five letters and a space each, 12 characters more. That makes 142. Raw speed is 142 / 5 / 0.5 = 56.8.",
          "You made 146 presses: the 142 characters on the line, plus the 4 you deleted.",
          "Wrong presses: 2 wrong letters left in, 2 spaces after those words, and the 4 you fixed. That is 8, so 138 were right.",
          "Accuracy is 138 / 146 = 94.52%.",
          "Mistakes: the 2 letters left in and the 4 you fixed, so 6.",
        ),
        tip(
          "Fixing a mistake helps your WPM, because the word counts again. It does not help your accuracy. Pressing the right key first time helps both.",
        ),
      ],
    },
    {
      heading: "What to watch",
      blocks: [
        p(
          "Watch accuracy first. When it stays at 95% or more, speed rises without being pushed. A test works out speed and accuracy the way most typing tests do, so you can compare your numbers with those from elsewhere.",
        ),
      ],
    },
  ],
};
