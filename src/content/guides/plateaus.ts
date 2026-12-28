import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const plateaus: Guide = {
  slug: "plateaus",
  title: "Breaking plateaus",
  summary: "Stuck at the same speed for weeks? What usually causes it at 40, 60, 80 and 100 WPM, and what to change.",
  minutes: 3,
  tryIt: { href: "/practice/", label: "Pick a drill" },
  sections: [
    {
      heading: "A plateau is a signal",
      blocks: [
        p(
          "Everyone gets stuck. Your speed climbs for a while, then sits at the same number for weeks. It does not mean you have reached your limit. It means the way you type now has reached its limit, and more of the same practice will not move it.",
        ),
        p(
          "The cause is usually different at different speeds. Find the section nearest your speed, change one thing, and give it a week or two.",
        ),
      ],
    },
    {
      heading: "Around 40 WPM: one letter at a time",
      blocks: [
        p(
          "At this speed most people still find each letter one by one. A few keys are not automatic yet, a glance at the keyboard sneaks in now and then, and many mistakes get fixed along the way.",
        ),
        list(
          "[Stop looking at the keys](/recall/find/) completely, even if you slow down for a while.",
          "Check [which finger](/recall/finger/) you use for the keys you miss. A wrong finger is often behind a weak key.",
          "Use the [Recall exercises](/recall/) until every letter has all three lights.",
          "[Bring your accuracy up](/practice/must-correct/) to 95% or more before you push for speed.",
        ),
      ],
    },
    {
      heading: "Around 60 WPM: words are not automatic yet",
      blocks: [
        p(
          "You know every key, but you still build most words letter by letter. There is a small pause between words, and a bigger one before any word you do not type often.",
        ),
        list(
          "Drill the [most common words](/practice/top-words/) until each one is a single movement.",
          "Practise common [letter pairs](/practice/bigrams/) and [endings](/practice/trigrams/), such as `th`, `er` and `ing`.",
          "[Read one word ahead](/practice/read-ahead/), so your fingers never wait for your eyes.",
          "Count your corrections. If you press Backspace a lot, [slow down a little](/practice/zero-mistake/). You will finish sooner.",
        ),
      ],
    },
    {
      heading: "Around 80 WPM: rhythm and rare words",
      blocks: [
        p(
          "Common words now fly, and everything else trips you up: long words, rare words, capitals and punctuation. Your speed comes in bursts with stalls in between.",
        ),
        list(
          "Move to a [bigger word list](/practice/top-words/), so less common words get practice too.",
          "Practise [punctuation](/practice/punctuation/) and [capitals](/practice/capitals/). Real text has them, and they are slow until you train them.",
          "Look at your [slowest letter pairs](/practice/slow-pairs/) and drill those, not whole tests.",
          "Work on [an even beat](/practice/slow-steady/). Steadier typing usually comes before faster typing.",
        ),
      ],
    },
    {
      heading: "Around 100 WPM: small things add up",
      blocks: [
        p(
          "At this speed there are no big faults left. What remains is small: a slight pause before one awkward pair, tension in your hands, a mistake every few lines, getting tired in a long test.",
        ),
        list(
          "Type [short bursts](/practice/bursts/) a little faster than is comfortable, then go back to normal speed and keep it clean.",
          "Let [key presses overlap](/practice/trigrams/). Fast typists often press the next key before they let go of the last one.",
          "Keep your hands loose. Tight hands are slower hands.",
          "Type [longer texts](/practice/books/) now and then, to build the stamina to hold your speed.",
        ),
        p("Progress is slower up here for everyone. Small gains over months are normal."),
      ],
    },
    {
      heading: "At any speed",
      blocks: [
        list(
          "Change one thing at a time, so you can tell what helped.",
          "Measure with the same kind of test each week, and compare weeks, not days.",
          "If nothing moves, work on accuracy first. Cleaner typing nearly always becomes faster typing.",
          "Take a day or two off. A rest sometimes helps more than another session.",
        ),
        tip("Your results and your stats show the keys, pairs and words that slow you down most. Start there."),
      ],
    },
  ],
};
