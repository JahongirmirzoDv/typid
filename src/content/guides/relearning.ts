import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const relearning: Guide = {
  slug: "relearning",
  title: "Relearning when you already type",
  summary: "You type with a few fingers and want to use all ten. Expect to get slower for a week or two, then faster.",
  minutes: 3,
  tryIt: { href: "/learn/keyboard-fingers/", label: "Check your finger map" },
  sections: [
    {
      heading: "You are not starting from zero",
      blocks: [
        p(
          "If you have typed for years with two, four or six fingers, you already know a lot. You know roughly where the keys are and you may be quite fast. What you are changing is which finger presses each key, and whether you need to look.",
        ),
        p(
          "That makes relearning different from learning. A beginner has no habits. You have strong ones, and for a while they will fight the new ones.",
        ),
      ],
    },
    {
      heading: "Expect the dip",
      blocks: [
        p(
          "For the first week or two you will be slower than you are now. Possibly much slower. This is the part where most people give up, so it helps to know it is coming and that it ends.",
        ),
        p(
          "Your old way is fast because you have done it thousands of times. The new way is better, but it is new. Each time you choose the right finger on purpose, it gets a little more automatic. After a week or two of daily practice the new way stops needing thought. Then it catches up with the old way, and then it passes it, because ten fingers share the work and your eyes stay on the text.",
        ),
      ],
    },
    {
      heading: "How to get through it",
      blocks: [
        list(
          "Start at the beginning. The first stages will feel too easy, but they are where the finger map is set. You can open any unit, so move quickly through what you truly know.",
          "Go slowly on purpose. Your aim is the right finger every time, not your usual speed.",
          "Keep your eyes on the screen. Looking down brings the old habits straight back.",
          "Practise a little every day. Ten minutes daily changes a habit faster than an hour once a week.",
        ),
        p(
          "The hard question is what to do with the typing you must do for work or school. At first it is fine to use your old way when you are in a hurry. But every sentence typed the old way keeps the old habit alive. Switch over fully as soon as you can bear it, even if you are slow for a few days. The change is quicker when you stop going back.",
        ),
        p(
          "Writing is harder than copying, because you think about the words as well. Practise it before you need it: [Your own words](/practice/your-words/) gives you a small task, and you write two or three sentences with the right fingers.",
        ),
      ],
    },
    {
      heading: "Old habits to watch for",
      blocks: [
        list(
          "Index fingers doing everything near the middle. `C` belongs to the middle finger and `X` to the ring finger.",
          "Leaving the pinkies out. `P`, `Q`, `A`, Enter and Backspace are theirs.",
          "Using only one Shift key. Hold Shift with the hand that is not typing the letter.",
          "Hands that drift away from the home row and do not come back.",
          "Looking down for numbers and symbols, even after the letters are fine.",
        ),
        tip(
          "Typid cannot see your fingers, so be honest with yourself. If a key came out right but with the wrong finger, count it as wrong and do it again.",
        ),
      ],
    },
    {
      heading: "How to tell it is working",
      blocks: [
        p(
          "Do not compare your speed with your old speed for the first two weeks. It will only upset you. Watch these instead:",
        ),
        list(
          "Your accuracy with the right fingers is going up.",
          "More keys have all three lights on the mastery map.",
          "You can type a whole line without looking down.",
          "The Which finger? quiz is getting easy.",
        ),
        p(
          "When those are in place, speed comes back by itself. With ten fingers sharing the work there is room to go past your old speed, and to feel more relaxed while you type.",
        ),
      ],
    },
  ],
};
