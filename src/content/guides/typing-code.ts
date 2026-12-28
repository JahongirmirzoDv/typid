import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const typingCode: Guide = {
  slug: "typing-code",
  title: "Typing code",
  summary: "Code is full of brackets, symbols and odd names, and it must be exact. How to practise it without bad habits.",
  minutes: 2,
  tryIt: { href: "/learn/code-operators-naming/", label: "Start the code stage" },
  sections: [
    {
      heading: "Code is not ordinary writing",
      blocks: [
        p(
          "Typing a program is different from typing a letter to a friend. There are far more symbols. Names are made-up words that no word list contains. And it has to be exact: one wrong character and the program does not run.",
        ),
        p(
          "Speed matters less than you might think. Programmers spend more time reading and thinking than typing. What helps is typing symbols without looking and without breaking your train of thought. Aim for that, not for a high score.",
        ),
      ],
    },
    {
      heading: "Learn the symbols first",
      blocks: [
        p(
          "If you still look down for `{` or `=`, start with the Symbols stage of the course. For every symbol, know two things: which finger presses it, and which Shift key goes with it.",
        ),
        list(
          "Brackets come in pairs: `(` `)`, `[` `]` and `{` `}`. All of them belong to the right hand.",
          "The operators: `=` `+` `-` `*` `/` `<` `>` `!` `&` and `|`.",
          "Quotes: `'`, `\"` and the backtick in the top left corner.",
          "The joining marks: `_` `.` `,` `;` and `:`.",
        ),
      ],
    },
    {
      heading: "Practise the common groups",
      blocks: [
        p(
          "In ordinary words, letter pairs such as \"th\" become one movement. Code has its own pairs, and they are worth learning in the same way.",
        ),
        list(
          "Comparisons: `==` `!=` `<=` `>=`.",
          "Arrows and joins: `=>` `->` `::` `&&` `||`.",
          "Changes: `+=` `-=` `++`.",
          "Empty pairs: `()` `[]` `{}` and two quote marks.",
          "Tag edges in HTML: `</` and `/>`.",
        ),
        tip(
          "Most code editors type the closing bracket for you. Learn to type both anyway. You will need them in a terminal, a chat window or a web form.",
        ),
      ],
    },
    {
      heading: "Names in three styles",
      blocks: [
        p("Programs join words together in a few standard ways. Each one has its own tricky spot."),
        list(
          "`camelCase` needs a capital in the middle of a word. Use the Shift key on the opposite hand, as always.",
          "`snake_case` needs the underscore: the right pinky on `-` with left Shift held.",
          "`kebab-case` uses the plain hyphen, with no Shift.",
          "`CONSTANT_CASE` is one of the few good uses for Caps Lock.",
        ),
      ],
    },
    {
      heading: "Lines and indentation",
      blocks: [
        p(
          "Code is laid out in lines, and the spaces at the start of a line matter. In Typid's [code practice](/practice/code/) you press Enter at the end of each line and the indentation is added for you, as it is in most code editors. Everything else, every bracket included, you type yourself.",
        ),
        p(
          "Editing keys are half of writing code. Moving by a word, selecting text, copying, pasting and undoing all save more time than raw typing speed. The Editing keys stage teaches them in a small practice editor.",
        ),
      ],
    },
    {
      heading: "How to practise",
      blocks: [
        list(
          "Finish the letters, capitals and symbols first. Code practice is frustrating if you are still hunting for keys.",
          "Pick the language you use. [Code practice](/practice/code/) has snippets in JavaScript, TypeScript, Python, HTML, CSS, SQL, Go, Rust, C and Bash.",
          "Go for no mistakes at all. In code, nearly right is wrong.",
          "Do not compare your code speed with your speed on plain words. It will be lower, and that is normal.",
        ),
        p("A few minutes of snippets a day is plenty. The symbols soon stop feeling like a separate skill."),
      ],
    },
  ],
};
