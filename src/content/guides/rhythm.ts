import { list, p, steps, tip } from "./blocks";
import type { Guide } from "./types";

export const rhythm: Guide = {
  slug: "rhythm",
  title: "Reading ahead and rhythm",
  summary: "Fast typing is smooth typing. Keep your eyes a word ahead of your fingers and your keys at an even beat.",
  minutes: 2,
  tryIt: { href: "/learn/fluency-rhythm/", label: "Open the rhythm unit" },
  sections: [
    {
      heading: "What fast typists do differently",
      blocks: [
        p(
          "In 2018, researchers at Aalto University published a study of 136 million keystrokes. Two things stood out about the fast typists. They made fewer errors. And they often pressed the next key before they had let go of the one before.",
        ),
        p(
          "That second finding matters. Fast typists are not hitting each key harder or quicker. Their key presses overlap, so one letter flows into the next. You can only do that if you already know what the next letter is. Smooth typing starts with your eyes.",
        ),
      ],
    },
    {
      heading: "Read one word ahead",
      blocks: [
        p(
          "Beginners look at a letter, type it, then look at the next letter. Their fingers wait for their eyes after every key. The fix is to keep your eyes ahead of your fingers.",
        ),
        steps(
          "Read the whole word before you type its first letter.",
          "While your fingers type that word, move your eyes to the next one.",
          "Do not watch the letters appear. Trust your fingers.",
          "Look back only when something feels wrong.",
        ),
        p(
          "It feels odd at first, like walking without watching your feet. Start slowly, with easy words, and it becomes natural with practice.",
        ),
      ],
    },
    {
      heading: "Type words, not letters",
      blocks: [
        p(
          "With practice, common words stop being a row of letters and turn into one movement. You do not spell out \"the\" any more than you spell it when you say it. The same happens with groups of letters that turn up everywhere, such as `th`, `ing` and `tion`.",
        ),
        p(
          "This is why the Fluency stage of the course drills the most common words, then letter pairs, then word endings. Each one you learn as a single movement is a place where your fingers no longer have to wait.",
        ),
      ],
    },
    {
      heading: "Keep an even beat",
      blocks: [
        p(
          "Try typing as if to a steady drum: one key on every beat. Most people rush through easy words and then stall on hard ones. The stalls cost more time than the rushing saves, and rushing is where the mistakes come from.",
        ),
        list(
          "Slow your easy words down a little, so the hard ones can keep the same pace.",
          "Give the space bar a beat of its own. Do not pause before or after it.",
          "If you make a mistake, fix it calmly and pick the beat up again.",
        ),
        p(
          "The consistency score on your results shows how even your speed was. Near 100 means steady. A low score with a good speed means bursts and stalls.",
        ),
      ],
    },
    {
      heading: "A five-minute rhythm drill",
      blocks: [
        steps(
          "Take a 30-second test at a pace that feels easy. Note the consistency score.",
          "Take it again a little slower. Your only aim is no pauses.",
          "Repeat until consistency goes up and stays up.",
          "Now speed the beat up slightly, and keep it just as even.",
        ),
        tip(
          "When your rhythm keeps breaking in the same place, a single key or pair of letters is usually to blame. Find it in the list of slow words on your result and drill it by itself.",
        ),
      ],
    },
  ],
};
