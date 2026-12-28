/**
 * The finger drill: the keys of a command pressed as one movement, a few times over. It checks the keys and nothing else;
 * the text is there to show what they do. Pure.
 */
import { vimSkill } from "@/content/vim/skills";
import type { MarkedText } from "@/content/vim/types";
import { createVim, press, run } from "@/engine/vim/index";
import { parseKeys } from "@/engine/vim/keys";
import type { VimEvent, VimKey, VimState } from "@/engine/vim/types";

const WORDS = "one ▮two three\nfour five six";
const COMMAS = "▮salt, oil, rice, tea";
const LINES = "salt\n▮rice\ntea\nmilk\noil";
const BLOCKS = "salt\n▮rice\n\ntea\nmilk";
const THE = "▮mix the salt, the oil\nand the rice";
const LETTERS = "▮a a a\na a a\nb b b";
/** Longer than the window, so that it has something to scroll. */
const long = (cursor: number) => Array.from({ length: 24 }, (_, i) => `${i + 1 === cursor ? "▮" : ""}line ${i + 1}`).join("\n");
const LONG = long(12);

/** Commands that need something to work on. All others get `WORDS`. */
const TEXTS: Readonly<Record<string, MarkedText>> = {
  "line-start": "  one ▮two three",
  "line-text": "  one ▮two three",
  "insert-line": "  one ▮two three",
  "count-move": "▮one two three four five",
  "big-words": "▮well-known names, e.g. re-use",
  "file-ends": LINES,
  "paragraph-move": BLOCKS,
  "paragraph-object": BLOCKS,
  "indent-object": BLOCKS,
  "visual-object": BLOCKS,
  "half-page": LONG,
  "full-page": LONG,
  // Near the lower edge of the window: in the middle already, there would be nothing to see.
  "scroll-to": long(6),
  "screen-lines": LONG,
  "jump-back": LINES,
  "last-jump": LINES,
  "delete-line": LINES,
  "count-operator": LINES,
  "delete-lines-move": LINES,
  "visual-lines": LINES,
  "block-append": "one\n▮two\nthree",
  "search-next": THE,
  "change-match": THE,
  "search-patterns": "▮mix\nthe salt",
  star: "▮red car, red bus",
  find: COMMAS,
  "find-repeat": COMMAS,
  till: COMMAS,
  "operate-find": COMMAS,
  "find-back": "salt, oil, ▮rice",
  "match-pair": "▮(one two) three",
  "operate-pair": "▮(one two) three",
  "inner-big-word": "at 10▮:30 today",
  "inner-quotes": "say \"good ▮day\" to him",
  "a-quotes": "say \"good ▮day\" to him",
  "inner-parens": "add(1, ▮2) + 3",
  "a-parens": "add(1, ▮2) + 3",
  "square-angle": "list[1, ▮2] + 3",
  "inner-braces": "if (late) {\n  ▮run();\n}",
  "a-braces": "if (late) {\n  ▮run();\n}",
  "outer-object": "add(1, times(2, ▮3)) + 4",
  "sentence-object": "It rains. ▮We stay in. We read.",
  "tag-object": "<b>good ▮day</b>",
  "count-up": "room ▮7",
  "count-list": "▮0 eggs\n0 pans\n0 plates",
  substitute: LETTERS,
  "substitute-flag-g": LETTERS,
  "substitute-all": LETTERS,
  "range-selection": LETTERS,
  "repeat-ex": LETTERS,
  "substitute-groups": LETTERS,
  global: LETTERS,
  "global-not": LETTERS,
};

/** Lines the small window shows. */
const HEIGHT = 7;

/** The text a command is drilled on. */
export function drillStart(skillId: string): VimState {
  const start = createVim(TEXTS[skillId] ?? WORDS, { height: HEIGHT });
  // A list of slots with nothing in them would show nothing.
  return skillId === "show-registers" ? run(start, '"ayy').state : start;
}

export type DrillStep =
  /** Not the key that comes next. Nothing was done with it. */
  | "wrong"
  | "key"
  /** The movement is done, and comes once more. */
  | "again"
  /** That was the last time for this command. The next one begins. */
  | "part"
  | "end";

interface Part {
  keys: readonly VimKey[];
  start: VimState;
}

export class Drill {
  private readonly parts: readonly Part[];
  /** Which command is drilled. */
  part = 0;
  /** How often its movement was done. */
  count = 0;
  /** How many keys of the movement are done. */
  at = 0;
  state: VimState;

  constructor(
    readonly skills: readonly string[],
    readonly times: number,
  ) {
    this.parts = skills.map((id) => ({ keys: parseKeys(vimSkill(id)?.sample ?? ""), start: drillStart(id) }));
    this.state = this.parts[0].start;
  }

  get keys(): readonly VimKey[] {
    return this.parts[this.part].keys;
  }

  get done(): boolean {
    return this.count >= this.times;
  }

  /** The key to press now, or null at the end. */
  get next(): VimKey | null {
    return this.done ? null : this.keys[this.at];
  }

  press(key: VimKey): { what: DrillStep; before: VimState; events: readonly VimEvent[] } {
    if (key !== this.next) return { what: "wrong", before: this.state, events: [] };
    this.putBack();
    const before = this.state;
    const { state, events } = press(before, key);
    this.state = state;
    this.at++;
    return { what: this.step(), before, events };
  }

  private step(): DrillStep {
    if (this.at < this.keys.length) return "key";
    this.at = 0;
    this.count++;
    if (!this.done) return "again";
    if (this.part + 1 >= this.parts.length) return "end";
    this.part++;
    this.count = 0;
    return "part";
  }

  /** Between two movements: the text as it was before the first. */
  putBack(): void {
    if (this.at === 0 && !this.done) this.state = this.parts[this.part].start;
  }

  restart(): void {
    this.part = this.count = this.at = 0;
    this.putBack();
  }
}
