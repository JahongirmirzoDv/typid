/** A small text for each command on which its keys do something that can be seen, and where the learner is in them. */
import type { MarkedText, VimSkill } from "@/content/vim/types";
import type { VimKey } from "@/engine/vim/types";

/** The box does it. The others are for one's own editor. */
export const canTry = (skill: VimSkill): boolean => !skill.cards;

const LETTER = "Dear Anna,\nthank you for the ▮long letter.\nI read the whole of it today.\nThe garden is green again.\nSee you in the spring!";
const CODE = 'function greet(name) {\n  const text = "Good ▮morning";\n  show(text, name);\n  return true;\n}';
const COLOURS = "▮red door, red wall\nred chair\ngreen lamp\nred cup, red plate";
const LIST = "▮a bag of apples\nbread\na jar of honey\ntea";
const LONG = [
  "Monday: swim", "Tuesday: read", "Wednesday: cook", "Thursday: run", "Friday: paint", "Saturday: rest", "Sunday: call home", "", "Packing list", "two towels",
  "a warm coat", "the blue cap", "a good book", "", "Letters to write", "Aunt Rosa", "the school", "Mr Lind", "", "Films to see",
  "the one with the boat", "the one with the dog", "the long one", "", "Plants to water", "the fern", "the lemon tree", "the two roses", "", "Birthdays",
  "Ana in March", "Tom in May", "Lea in July", "Max in August", "", "Meals", "soup", "rice", "fish", "pie",
].join("\n");

/** Those that need a text of their own. The others get the letter. */
const TEXTS: Readonly<Record<string, MarkedText>> = {
  hjkl: "Dear Anna,\nthank ▮you for the letter.\nSee you soon!",
  "line-text": "Dear Anna,\n    thank you for ▮the letter.\nSee you soon!",
  "insert-line": "Dear Anna,\n    thank you for ▮the letter.\nSee you soon!",
  "line-start": "Dear Anna,\n    thank you for ▮the letter.\nSee you soon!",
  "big-words": "Our page is at ▮my-garden.org/plants/2026\nand it is free, always free.",
  "half-page": LONG,
  "full-page": LONG,
  "screen-lines": LONG,
  "scroll-to": LONG.replace("Plants to water", "▮Plants to water"),
  "go-to-line": LONG,
  "file-ends": "Dear Anna,\nthank you for ▮the letter.\nThe garden is green.\nSee you soon!",
  "paragraph-move": "Dear Anna,\nthank you for ▮the letter.\n\nThe garden is green.\nThe birds are back.\n\nSee you soon!",
  "paragraph-object": "Dear Anna,\n\nthank you for ▮the letter.\nIt was a long one.\n\nThe garden is green.\nThe birds are back.",
  "indent-object": "Dear Anna,\n\nthank you for ▮the letter.\nIt was a long one.\n\nThe garden is green.",
  "visual-object": "Dear Anna,\n\nthank you for ▮the letter.\nIt was a long one.\n\nThe garden is green.",
  "sentence-object": "It is spring. The birds ▮are back. I am glad.",
  "insert-delete-word": LIST,
  "insert-delete-line": LIST,
  "delete-move": "The birds are ▮very happy today.",
  find: "red, ▮green, blue, white, black",
  "find-repeat": "red, ▮green, blue, white, black",
  till: "red, ▮green tea, blue, white",
  "operate-find": "red, ▮green tea, blue, white",
  "find-back": "red, green, blue, wh▮ite, black",
  "match-pair": "show▮(plus(2, 3), name);",
  "operate-pair": "show▮(plus(2, 3), name);",
  "inner-big-word": "Our page is at my-▮garden.org now.",
  "inner-quotes": CODE,
  "a-quotes": CODE,
  "inner-parens": "show(price * ▮count, name);",
  "a-parens": "show(price * ▮count, name);",
  "outer-object": "show(plus(2, ▮3), name);",
  "square-angle": 'colours = ["red", ▮"green", "blue"]',
  "inner-braces": CODE,
  "a-braces": CODE,
  "tag-object": "<h1>Our little ▮garden</h1>\n<p>Open every day.</p>",
  "search-patterns": "▮We grow roses.\nthe red ones are old\nthe white ones are new",
  "operate-search": "Thank you ▮so very much for the letter.",
  "change-match": "▮Feed the cat.\nthe cat is hungry\nthe end",
  block: "10 ▮red\n20 green\n30 blue",
  "block-insert": "▮tea\nmilk\nbread",
  "block-append": "▮tea\nmilk\nbread",
  "visual-lines": LIST,
  "visual-paste": "▮Anna thanks Ben for the book",
  "yank-register": "▮Anna thanks Ben for the book",
  "insert-register": "▮Anna will bring the cake with ",
  "black-hole": LIST,
  "named-register": LIST,
  "append-register": LIST,
  "show-registers": LIST,
  clipboard: LIST,
  "count-up": "Chapter ▮7 of 12",
  "count-list": "▮0. boil the water\n0. add the tea\n0. wait a little\n0. drink it",
  "case-operator": "a very ▮small word",
  "toggle-case": "▮anna and Ben",
  "delete-line": LIST,
  "count-operator": LIST,
  "delete-lines-move": LIST,
  "copy-line": LIST,
  join: LIST,
  substitute: COLOURS,
  "substitute-flag-g": COLOURS,
  "substitute-all": COLOURS,
  "substitute-groups": COLOURS,
  "range-selection": COLOURS,
  "repeat-ex": COLOURS,
  global: COLOURS,
  "global-not": COLOURS,
  ranges: "▮1 eggs\n2 bread\n3 milk\n4 tea\n5 rice\n6 honey\n7 salt\n8 oil\n9 flour",
  normal: "▮let a = 1\nlet b = 2\nlet c = 3",
  "move-copy-lines": "bread\nhoney\n▮tea comes first",
  sort: "▮pears\napples\ncherries\nbananas",
  record: "▮10 red\n20 green\n30 blue",
  play: "▮Anna and Ben",
  "play-count": "▮xxxx Anna and Ben",
  "macro-recipe": "▮- red\n- green\n- blue\n- white",
  "macro-lines": "▮- red\n- green\n- blue",
  "macro-append": "▮Anna and Ben",
  "last-change": "▮Anna and Ben",
  append: "The two ca▮t sleep all day.",
  dot: "It was a ▮very very very good day.",
  "replace-mode": "The bus leaves at ▮9:15.",
};

/** Keys that show more than the sample does: a copy is seen once it is pasted, and typed text should be a word. */
const KEYS: Readonly<Record<string, string>> = {
  esc: "ivery <Esc>",
  insert: "ivery <Esc>",
  append: "as<Esc>",
  "change-word": "ciwshort<Esc>",
  dot: "dw..",
  "append-line": "A Bye!<Esc>",
  "insert-line": "IYes, <Esc>",
  "open-below": "oIt made me smile.<Esc>",
  "open-above": "OHow are you?<Esc>",
  "substitute-char": "sstr<Esc>",
  "replace-mode": "R8:45<Esc>",
  "change-move": "cwshort<Esc>",
  "change-line": "ccthank you!<Esc>",
  "change-to-end": "Cnews.<Esc>",
  "copy-line": "yyp",
  "copy-move": "ywP",
  "inner-quotes": 'ci"hello<Esc>',
  "change-match": "/the<CR>cgna<Esc>",
  "block-insert": "<C-v>jI- <Esc>",
  "block-append": "<C-v>j$A!<Esc>",
  "named-register": '"ayyj"ap',
  "append-register": '"ayyj"Ayy"ap',
  clipboard: '"+yy"+p',
  marks: "majj`a",
  substitute: ":s/red/blue/<CR>",
  "substitute-flag-g": ":s/red/blue/g<CR>",
  "substitute-all": ":%s/red/blue/g<CR>",
  "substitute-groups": ":s/red/dark &/<CR>",
  "range-selection": "Vj:s/red/blue/<CR>",
  "repeat-ex": ":s/red/blue/<CR>j@:",
  global: ":g/red/d<CR>",
  "global-not": ":v/red/d<CR>",
  record: "qaxq",
  "macro-recipe": "qa0xxjq2@a",
};

/** The keys to press on that text, as in the course: "ciwshort<Esc>". */
export const keysFor = (skill: VimSkill): string => KEYS[skill.id] ?? skill.sample;

export const textFor = (skill: VimSkill): MarkedText => TEXTS[skill.id] ?? LETTER;

/**
 * How many keys of a command are pressed, after one more. With `typing`, letters go into the text: they are the
 * learner's own, so any will do, and the next key that is not a letter goes on.
 */
export function follow(keys: readonly VimKey[], at: number, key: VimKey, typing = false): number {
  if (at < keys.length && key === keys[at]) return at + 1;
  if (typing && [...key].length === 1) return at;
  if (typing) {
    const next = keys.findIndex((k, i) => i >= at && [...k].length > 1);
    if (next >= 0 && keys[next] === key) return next + 1;
  }
  return key === keys[0] ? 1 : 0;
}
