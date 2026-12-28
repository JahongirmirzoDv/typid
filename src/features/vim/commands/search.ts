/** Finds commands by their keys ("ciw", "Ctrl r") or in plain words ("delete to the end"). Pure. */
import type { SkillLevel, VimSkill } from "@/content/vim/types";
import { MORE_KEYS, MORE_WORDS } from "./moreWords";
import { namesOf } from "./names";

/** Words that say nothing about which command is meant. */
const EMPTY = new Set("a an and the to of in on at with for from my me i am it its is do does how can what which that this one vim want key keys command text make".split(" "));
/** Many words for the same thing, on both sides of the search. */
const SAME: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries({
    delete: "remove erase clear cut kill",
    copy: "yank duplicate",
    swap: "replace substitute exchange",
    jump: "go goto move navigate",
    quit: "exit close",
    start: "beginning begin",
    capital: "uppercase upper",
    small: "lowercase lower",
    character: "letter char",
    search: "find",
    again: "repeat",
    all: "every everything everywhere",
    screen: "page",
    many: "several multiple more",
    before: "previous",
    paste: "put",
  }).flatMap(([word, others]) => others.split(" ").map((other) => [other, word])),
);

/** One number says as much as another: "delete three lines" finds what "delete 7 lines" does. */
const NUMBER = /^([2-9]|[1-9]\d+|two|three|four|five|six|seven|eight|nine|ten)$/;

function plain(word: string): string {
  if (NUMBER.test(word)) return "#";
  const one = word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
  return SAME[word] ?? SAME[one] ?? one;
}

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
/** The words that matter. When there are none ("how to"), all of them. */
function meant(text: string): string[] {
  const all = wordsOf(text);
  const kept = all.filter((w) => !EMPTY.has(w));
  return (kept.length > 0 ? kept : all).map(plain);
}

/** "Ctrl r", "<C-r>" and "^r" as the list writes it: "Ctrl-r". */
const chord = (text: string) => text.replace(/^(?:<c-(.)>|(?:ctrl|control|strg)[\s+-]*(\S)|\^(\S))$/i, (_all, a, b, c) => `Ctrl-${(a ?? b ?? c).toLowerCase()}`);

/** "di)" is another way to write "di(". Alone, a closing bracket is a move of its own. */
const OPENING: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{", ">": "<" };
const opened = (keys: string) => keys.replace(/([ia])([)\]}>])$/, (_all, before, bracket) => before + OPENING[bracket]);

/** "5dd" and "3dd" are the same command. In "0p the number is the name of a slot. */
const anyNumber = (keys: string) => keys.replace(/(?<!")\d+/g, "1");

interface Entry {
  skill: VimSkill;
  keys: string[];
  /** Keys named in the sentence about it: "dw, de, db". */
  others: ReadonlySet<string>;
  phrases: string[][];
  more: string[];
  does: string[];
}

const entries = new WeakMap<VimSkill, Entry>();
function entryOf(skill: VimSkill): Entry {
  let entry = entries.get(skill);
  if (!entry) {
    const more = MORE_WORDS[skill.id] ?? [];
    const { names, note } = namesOf(skill.keys);
    entry = {
      skill,
      keys: [skill.keys, ...names, skill.sample, ...(MORE_KEYS[skill.id] ?? [])],
      others: new Set(skill.does.split(/[\s,:.]+/).filter((w) => w.length <= 3 && !EMPTY.has(w.toLowerCase()))),
      phrases: [skill.name, ...more].map(meant),
      more: [...more, note ?? "", skill.kind].flatMap(meant),
      does: meant(skill.does),
    };
    entries.set(skill, entry);
  }
  return entry;
}

/** "ci(" and "yi(" are about the same thing, and so is "i(" alone. */
const thingOf = (keys: string) => /^(?:[cdyv>]([ia]\S)|([ia]\W)$)/.exec(keys)?.slice(1).find(Boolean) ?? null;

/** Lower is better; null when these are not its keys. */
function byKeys({ keys, others }: Entry, query: string): number | null {
  if (keys.includes(query)) return 0;
  if (/\d/.test(query) && /\D/.test(query) && keys.some((k) => anyNumber(k) === anyNumber(query))) return 0.5;
  const long = query.length > 1 || /\W/.test(query);
  if (long && keys.some((k) => k.startsWith(query))) return 1;
  const thing = thingOf(query);
  if (thing && query.length <= 3 && keys.some((k) => thingOf(k) === thing)) return 2;
  return long && others.has(query) ? 4.5 : null;
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((w, i) => w === b[i]);
/** A word of the query may be half typed. */
const starts = (words: readonly string[], q: string) => words.some((w) => w === q || (q.length > 1 && w.startsWith(q)));

function byWords({ phrases, more, does }: Entry, query: readonly string[]): number | null {
  if (query.every((q) => q === "#")) return null;
  if (phrases.some((p) => same(p, query))) return 4;
  const name = phrases[0];
  let sum = 5;
  for (const q of query) {
    if (starts(name, q)) continue;
    else if (starts(more, q)) sum += 1;
    else if (starts(does, q)) sum += 2;
    else return null;
  }
  // Of two names that hold the words, the shorter says less besides.
  return sum + Math.max(0, name.length - query.length) * 0.1;
}

const hasWord = ({ phrases, more, does }: Entry, q: string) => starts(phrases[0], q) || starts(more, q) || starts(does, q);

const RANK: Readonly<Record<SkillLevel, number>> = { essential: 0, common: 1, expert: 2 };

/** The commands with these keys, or with all of these words, best first. */
function matching(skills: readonly VimSkill[], keys: string | null, words: readonly string[]): VimSkill[] {
  return skills
    .map((skill, at) => {
      const entry = entryOf(skill);
      const ranks = [keys === null ? null : byKeys(entry, keys), byWords(entry, words)].filter((r) => r !== null);
      return { skill, at, rank: ranks.length > 0 ? Math.min(...ranks) : null };
    })
    .filter((x): x is typeof x & { rank: number } => x.rank !== null)
    .sort((a, b) => a.rank - b.rank || RANK[a.skill.level] - RANK[b.skill.level] || a.at - b.at)
    .map((x) => x.skill);
}

/** The commands that answer a query, best first. All of them, in their order, for an empty one. */
export function searchCommands(skills: readonly VimSkill[], query: string): VimSkill[] {
  const typed = query.trim();
  if (typed === "") return [...skills];
  const spelled = /^\S( \S)+$/.test(typed) ? typed.replaceAll(" ", "") : typed;
  let words = meant(typed);
  let found = matching(skills, opened(chord(spelled)), words);
  // "go to line 12", "delete the xylophone": without the numbers, then without the words that no command has.
  for (const says of [(w: string) => w !== "#", (w: string) => skills.some((s) => hasWord(entryOf(s), w))]) {
    if (found.length > 0) break;
    words = words.filter(says);
    found = matching(skills, null, words);
  }
  return found;
}
