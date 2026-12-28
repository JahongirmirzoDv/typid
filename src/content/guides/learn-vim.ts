import { list, p, steps, tip } from "./blocks";
import type { Guide } from "./types";

export const learnVim: Guide = {
  slug: "learn-vim",
  title: "How to learn Vim: where to begin",
  summary: "How to go about learning Vim: what comes first, how many minutes a day, and when to use it for real work.",
  minutes: 3,
  tryIt: { href: "/vim/", label: "Open the Vim course" },
  sections: [
    {
      heading: "What Vim is",
      blocks: [
        p(
          "Vim is a program for writing and changing text with the keyboard alone. Most of the time the letters do not type. They are commands: move here, delete that, change this word. You switch to typing when you want to type, and `Esc` brings you back.",
        ),
        p(
          "You do not have to leave the editor you use now. Many editors can work with Vim's keys, some of them with a small add-on. What you learn goes with you from one to the next.",
        ),
      ],
    },
    {
      heading: "Be ready for slow days",
      blocks: [
        p(
          "At first you will be slower than you are today. That is true for everybody, and it is the reason why many people give up in the first week. It does not mean that you are doing it wrong.",
        ),
        p(
          "So learn in one place and work in another. Keep your usual editor for work and school, and be slow here, where nothing depends on it.",
        ),
      ],
    },
    {
      heading: "What helps before you start",
      blocks: [
        p(
          "Vim is much easier when your fingers find the letters without your eyes. If you still look down for most keys, learn the letters first. You do not have to be fast.",
        ),
        p("Symbols matter too. `$`, `/`, `:` and the quote marks are all commands, so a little practice with Shift pays off."),
      ],
    },
    {
      heading: "A little every day",
      blocks: [
        p("Fifteen minutes a day works better than two hours on Sunday. A good day looks like this:"),
        steps(
          "Do the reviews that are due. They bring back commands just before you would forget them.",
          "Do one new unit. Most take about ten minutes.",
          "Stop there, or play one short round of practice.",
        ),
        p(
          "The first unit is about the two modes. By the fourth you can change a word and repeat that change with one key. By the fifth you know how to get out of any trouble, and by the sixth you can add a line, delete one and move one.",
        ),
      ],
    },
    {
      heading: "How long it takes",
      blocks: [
        p("The whole course has 91 units, about 14 hours in all. At one unit a day that is three months. But you can stop earlier and still have something you can use:"),
        list(
          "After stage 1, about 75 minutes, you can write a note or a list in Vim, change it, save it and leave.",
          "After stage 6, about six and a half hours, you know enough for your real work.",
          "The rest makes you faster. Take from it what you need.",
        ),
      ],
    },
    {
      heading: "Learn sentences, not a list",
      blocks: [
        p(
          "Nobody learns Vim from a list of a hundred commands. The commands fit together like words. `d` means delete and `w` means to the next word, so `dw` deletes to the next word. Learn one new move, and it works with every action you know.",
        ),
        list(
          "Say the command in your head as you press it: change, inside, quotes.",
          "When a change took you many keys, look at the short way and do it once more.",
          "Use the dot. `.` repeats your last change, and it saves more keys than any other command.",
        ),
      ],
    },
    {
      heading: "When to switch your real editor",
      blocks: [
        p(
          "Wait until you can move, change, copy and undo without stopping to think. In the course that is after stage 6, about six weeks at one unit a day. The next unit then shows how to turn on Vim's keys in the editor you have.",
        ),
        list(
          "Start with small jobs: a note, a list, one file.",
          "Choose a quiet week, not the day before something is due.",
          "If you are in a hurry, turn it off and finish your work. Turn it on again tomorrow.",
        ),
        tip("You do not need all of Vim. Most people use a small part of it every day. Learn that part well, and add one command at a time."),
      ],
    },
  ],
};
