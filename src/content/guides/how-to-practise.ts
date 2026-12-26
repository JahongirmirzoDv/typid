import { list, p, steps, tip } from "./blocks";
import type { Guide } from "./types";

export const howToPractise: Guide = {
  slug: "how-to-practise",
  title: "How to practise",
  summary: "Accuracy first, short sessions every day, and one thing to work on at a time. How to get the most from ten minutes.",
  minutes: 2,
  tryIt: { href: "/learn/", label: "Open the course" },
  sections: [
    {
      heading: "Accuracy first, speed follows",
      blocks: [
        p(
          "Speed comes from not having to think. When a key is truly learned, your finger goes there by itself, and it goes there quickly. You cannot force that by typing faster. You get it by pressing the right key, with the right finger, again and again.",
        ),
        p(
          "Mistakes cost more than they seem to. Each one means stopping, pressing Backspace and typing the letter again, which takes longer than typing it slowly would have. Worse, every wrong press is practice at pressing the wrong key.",
        ),
        p(
          "So aim for accuracy and let speed arrive. A good rule: if your accuracy falls below 95%, slow down until it comes back. Typid's lessons give stars for accuracy. Speed goals only begin at the Fluency stage, when you already know every letter.",
        ),
      ],
    },
    {
      heading: "Short sessions, every day",
      blocks: [
        p(
          "Ten to fifteen minutes a day beats two hours at the weekend. In a study of people learning to type (Baddeley and Longman, 1978), learners who practised one hour a day needed fewer hours of practice in total than learners who practised four hours a day.",
        ),
        p(
          "Short sessions also keep you fresh. Tired fingers make mistakes, and then you practise the mistakes. Stop while it still feels good and come back tomorrow.",
        ),
        tip("Missing a day is not a disaster. Do not try to catch up with a long session. Just start again."),
      ],
    },
    {
      heading: "Practise one thing on purpose",
      blocks: [
        p(
          "Typing test after typing test feels like practice, but a test mostly measures what you can already do. To get better, pick one thing and work on it directly.",
        ),
        list(
          "Choose a target: a key you keep missing, a pair of letters, capitals, or keeping your eyes up.",
          "Work at the edge of what you can do. It should feel a little hard, not impossible.",
          "Look at the result afterwards. Which keys and words went wrong? Those are tomorrow's target.",
          "Go slowly enough to get it right. Slow and correct is how the fast version is built.",
        ),
      ],
    },
    {
      heading: "A session that works",
      blocks: [
        steps(
          "Warm up for a minute with keys you already know.",
          "Review the keys that are due, then learn one new thing.",
          "Drill your weakest keys in real words.",
          "Finish with real text or a short test.",
          "Stop. You are done for today.",
        ),
        p(
          "The Continue button in Typid builds a session in this order for you, so you never have to decide what to do next.",
        ),
      ],
    },
    {
      heading: "What to avoid",
      blocks: [
        list(
          "Looking at the keyboard. It feels faster today and keeps you slow for good.",
          "Chasing a higher number on every test. Scores go up and down from day to day. Watch the trend over weeks.",
          "Practising when you are tired, cross or in a hurry.",
          "Skipping the keys you find hard. They are the ones that need the time.",
        ),
        p(
          "Keys you have learned will fade if you never see them again. Typid brings each key back for review after a day, then after longer and longer gaps, so the work you did stays done.",
        ),
      ],
    },
  ],
};
