/** Texts to start from in the Free box, and how a learner's own text gets into it. Pure. */
import { ANCHOR_MARK, CURSOR_MARK, formatMarked } from "@/engine/vim/marked";
import type { VimState } from "@/engine/vim/types";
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

export interface OwnText {
  text: MarkedText;
  /** What to say when it was too long and only a part of it is here. */
  cut: string | null;
}

const unmarked = (text: string) => text.replaceAll(CURSOR_MARK, "").replaceAll(ANCHOR_MARK, "");

/** The learner's own text for the box, or null when there is none. */
export function ownText(raw: string): OwnText | null {
  const clean = unmarked(raw.replace(/\r\n?/g, "\n")).replace(/\n+$/, "");
  if (clean.trim() === "") return null;
  const text = shorten(clean.split("\n").slice(0, OWN_LINES).join("\n"));
  const lines = text.split("\n").length;
  const part = clean.slice(text.length).startsWith("\n") && lines > 1 ? `first ${lines} lines are` : "beginning is";
  return { text: CURSOR_MARK + text, cut: text === clean ? null : `Your text is long, so only its ${part} here.` };
}

/** Cuts at the end of a line. Where that would leave less than half of the room filled, behind a word. */
function shorten(text: string): string {
  const chars = [...text];
  if (chars.length <= OWN_CHARS) return text;
  // One more, because a line that just fits is a whole one.
  const room = chars.slice(0, OWN_CHARS + 1).join("");
  const end = [room.lastIndexOf("\n"), room.search(/\s\S*$/)].find((at) => at > OWN_CHARS / 2);
  return end === undefined ? chars.slice(0, OWN_CHARS).join("") : room.slice(0, end);
}

/** A text as the learner has left it, to begin with again. */
export function leftText({ lines, cursor }: Pick<VimState, "lines" | "cursor">): MarkedText {
  // A mark can only have been pasted into the box.
  const before = unmarked([...lines[cursor.line]].slice(0, cursor.col).join(""));
  return formatMarked(lines.map(unmarked), { line: cursor.line, col: [...before].length });
}
