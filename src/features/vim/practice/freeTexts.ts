/** Texts to start from in the Free box, and how a learner's own text gets into it. Pure. */
import { ANCHOR_MARK, CURSOR_MARK } from "@/engine/vim/marked";
import type { MarkedText } from "@/content/vim/types";

export interface FreeText {
  id: string;
  name: string;
  /** Something to try with it. */
  idea: string;
  text: MarkedText;
}

export const FREE_TEXTS: readonly FreeText[] = [
  {
    id: "letter",
    name: "A letter",
    idea: "Try this: move the last paragraph to the top, or change every Sunday to Saturday.",
    text: `▮Dear Noor,

thank you for the box of lemons. They came on Sunday, and we made
lemonade for the whole street. My brother drank six glasses.

On Sunday we go to the lake again. Bring your blue boat and
a warm jacket, because the evenings are cold now.

The bus leaves at 9:15 from the old station. Call me on Sunday
morning if you are late.

Your friend,
Matteo`,
  },
  {
    id: "list",
    name: "A list",
    idea: "Try this: put a - and a space in front of every line, or sort the list.",
    text: `▮tent
sleeping bags 4
map and compass
big pot
matches
soap
rope 20 m
torch, new batteries
playing cards
bread for two days`,
  },
  {
    id: "code",
    name: "A little code",
    idea: "Try this: change what stands inside the quotes, or rename total everywhere.",
    text: `▮const prices = [4, 12, 7];
let total = 0;

for (const price of prices) {
  total = total + price;
}

if (total > 20) {
  show("You get a free drink", "green");
} else {
  show("The price is " + total, "blue");
}`,
  },
  {
    id: "table",
    name: "A table",
    idea: "Try this: raise a number with Ctrl-a, or take out one column.",
    text: `▮name      town       age
Ikaika    Hilo       31
Solveig   Bergen     28
Tariq     Lahore     45
Paloma    Oaxaca     39
Joon-ho   Busan      22`,
  },
];

/** Longer texts would make every key slow. */
export const OWN_LINES = 400;
export const OWN_CHARS = 20_000;

/** The learner's own text for the box. `cut`: it was too long, and only its beginning is there. */
export function ownText(raw: string): { text: MarkedText; cut: boolean } | null {
  const clean = raw.replace(/\r\n?/g, "\n").replaceAll(CURSOR_MARK, "").replaceAll(ANCHOR_MARK, "").replace(/\n+$/, "");
  if (clean.trim() === "") return null;
  const short = [...clean].slice(0, OWN_CHARS).join("").split("\n").slice(0, OWN_LINES).join("\n");
  return { text: CURSOR_MARK + short, cut: short.length < clean.length };
}
