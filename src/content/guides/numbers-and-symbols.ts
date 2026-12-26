import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const numbersAndSymbols: Guide = {
  slug: "numbers-and-symbols",
  title: "Numbers and symbols",
  summary: "The number row is learned the same way as the letters: one finger per column, a short trip up and back home.",
  minutes: 3,
  tryIt: { href: "/learn/numbers-47/", label: "Start the numbers stage" },
  sections: [
    {
      heading: "Why they feel hard",
      blocks: [
        p(
          "Most people who can touch type letters still look down for numbers and symbols. There are three reasons. You type them less often, so they get less practice. They are the furthest keys from the home row. And every symbol on the number row needs Shift as well.",
        ),
        p(
          "None of that makes them a different skill. Each number has one finger and one path from the home row, exactly like a letter. They just need their own practice.",
        ),
      ],
    },
    {
      heading: "Numbers: the same fingers, two rows up",
      blocks: [
        p("Each number belongs to the finger that owns the letters below it."),
        list(
          "`1` left pinky, `2` left ring finger, `3` left middle finger.",
          "`4` and `5` left index finger.",
          "`6` and `7` right index finger.",
          "`8` right middle finger, `9` right ring finger, `0` right pinky.",
        ),
        p(
          "The number row sits further to the left than you expect. `4` is above `R`, but a little to its left, so your finger moves up and slightly left. Let your whole hand lift a little to make the reach, press the number, and come straight back to the home row.",
        ),
        tip(
          "Learn two numbers at a time, the same finger on each hand: `4` and `7`, then `5` and `6`, `3` and `8`, `2` and `9`, `1` and `0`. The course teaches them in this order.",
        ),
      ],
    },
    {
      heading: "Symbols: a key plus the opposite Shift",
      blocks: [
        p(
          "The symbols above the numbers use the same fingers as the numbers. Hold Shift with the other hand, as you do for capital letters.",
        ),
        list(
          "`!` `@` `#` `$` `%` are typed with the left hand, so hold right Shift.",
          "`^` `&` `*` `(` `)` are typed with the right hand, so hold left Shift.",
        ),
        p(
          "Most of the other symbols live at the right-hand edge of the keyboard and belong to the right pinky: `-` `=` `[` `]` `\\` `;` `'` and `/`. With left Shift held, the same keys give `_` `+` `{` `}` `|` `:` `\"` and `?`. `<` and `>` are the comma and full stop keys with left Shift. The key in the top left corner, with `~` on it, belongs to the left pinky.",
        ),
        p(
          "That is a lot of work for one small finger. Move your hand towards the key instead of stretching the pinky, and use the bump on `J` to find your way home afterwards.",
        ),
      ],
    },
    {
      heading: "Practise them in real shapes",
      blocks: [
        p(
          "Rows of random symbols are hard to type and easy to forget. Numbers and symbols stick better when you practise them the way they appear in real life.",
        ),
        list(
          "Dates and times: `14/03/2025`, `7:45`.",
          "Prices and amounts: `$12.50`, `25%`, `3 x 8 = 24`.",
          "Addresses: `name@example.com`, `https://example.com/page`.",
          "Maths and brackets: `(4 + 6) * 2`.",
        ),
        p(
          "Keep the sessions short. A few minutes of numbers at the end of your daily practice is enough, and it adds up quickly.",
        ),
      ],
    },
    {
      heading: "The number pad",
      blocks: [
        p(
          "If you type long lists of numbers, the number pad on the right of a full-size keyboard is quicker than the number row. It has its own home row: `4` `5` `6`, with a bump on `5` for your middle finger. Only the right hand is used.",
        ),
        p(
          "Typid has a separate stage for the number pad. It is optional. If your keyboard has no number pad, skip it.",
        ),
      ],
    },
  ],
};
