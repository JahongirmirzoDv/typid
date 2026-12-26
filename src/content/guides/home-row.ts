import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const homeRow: Guide = {
  slug: "home-row",
  title: "The home row and the finger map",
  summary: "Eight keys your fingers rest on, and the simple rule that decides which finger presses every other key.",
  minutes: 3,
  tryIt: { href: "/learn/keyboard-home-position/", label: "Find the home row" },
  sections: [
    {
      heading: "Eight keys to come back to",
      blocks: [
        p(
          "The middle row of letters is called the home row. Your left hand rests on `A` `S` `D` `F` and your right hand on `J` `K` `L` `;`. Your thumbs float over the space bar. `G` and `H` sit between your two index fingers with nothing resting on them.",
        ),
        p(
          "`F` and `J` each have a small bump. Slide your index fingers along the row until you feel the bumps, and the other fingers fall into place beside them. You can find the home row this way with your eyes shut, which is the whole idea.",
        ),
      ],
    },
    {
      heading: "Why you return after every key",
      blocks: [
        p(
          "Each finger learns its keys as short trips from one starting point: up from `D` to `E`, then back to `D`. If the starting point never moves, the trip is the same every time and your finger can learn it.",
        ),
        p(
          "When a hand drifts, every trip starts from the wrong place. You aim for `B` and get `V`, or a whole word comes out one key to the side. If that happens, do not look down. Feel for the bumps and start again.",
        ),
      ],
    },
    {
      heading: "The finger map",
      blocks: [
        p(
          "Every finger owns its home key and the keys above and below it. The index fingers do the most work: each of them owns two columns. The pinkies also look after the keys at the edges.",
        ),
        list(
          "Left pinky: `Q` `A` `Z` and `1`, plus Tab, Caps Lock and left Shift.",
          "Left ring finger: `W` `S` `X` and `2`.",
          "Left middle finger: `E` `D` `C` and `3`.",
          "Left index finger: `R` `F` `V` and `T` `G` `B`, plus `4` and `5`.",
          "Right index finger: `U` `J` `M` and `Y` `H` `N`, plus `6` and `7`.",
          "Right middle finger: `I` `K` `,` and `8`.",
          "Right ring finger: `O` `L` `.` and `9`.",
          "Right pinky: `P` `;` `/` and `0`, plus every key to the right of them, Enter, Backspace and right Shift.",
          "Thumbs: the space bar. Use whichever thumb feels natural.",
        ),
        p(
          "Typing teachers do not all agree about `6`. Typid gives it to the right index finger. If you learned it with the left, you can change that in the settings.",
        ),
      ],
    },
    {
      heading: "The columns lean to the left",
      blocks: [
        p(
          "Look at a keyboard and you will see that the rows are not stacked in straight lines. Each row is pushed a little to the side. So `E` is up and slightly left of `D`, and `C` is down and slightly right of it. Both hands lean the same way.",
        ),
        p(
          "This is why the chart looks slanted, and why reaching down with the left hand feels a little awkward at first. `B` is one of the longest reaches. It takes some practice before it feels normal.",
        ),
      ],
    },
    {
      heading: "How to learn the map",
      blocks: [
        p(
          "Do not try to learn the list above by heart in one go. Typid gives each finger a colour and paints its keys the same colour, so the map is in front of you while you learn. The course then adds two keys at a time, one for each hand, pressed by the same finger on both sides.",
        ),
        list(
          "Say the finger out loud when you meet a new key: \"E, left middle finger\".",
          "Play Which finger? and Finger sweep in the Recall section to test yourself.",
          "Print the finger chart and keep it beside your screen, not beside your keyboard.",
        ),
        tip("If a key keeps going wrong, check the finger first. The wrong finger is the most common cause."),
      ],
    },
  ],
};
