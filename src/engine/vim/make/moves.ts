/** Moves by themselves, in plain words: "Go to the start of the next word." */
import type { Rng } from "@/engine/rng";
import { allMet, needsOf } from "../needs";
import { numberWord, signName, type Met, type Spot } from "./common";
import { isInside, TARGETS, wordAhead, type Room } from "./grammar";

export interface Go {
  keys: string;
  say: string;
  /** For the list of parts. */
  part: string;
  /** Commands that must lead elsewhere from here, and commands that could be taken for it. */
  apart: readonly string[];
  near: readonly string[];
}

export interface Move {
  name: string;
  counted?: boolean;
  room: Room;
  find(spot: Spot, rng: Rng): Go | null;
}

/** Where the words of an action's move are true, they are true for the move alone too. */
function asMove(name: string, say: (keys: string) => string): Move {
  const target = TARGETS.find((t) => t.name === name && !t.counted);
  if (!target) throw new Error(`No target ${name}`);
  return {
    name,
    room: target.room,
    find(spot, rng) {
      const aim = target.find(spot, rng);
      const alone = (keys: string) => !/^\d*(?:[ia].|line)$/.test(keys);
      return aim && { keys: aim.keys, say: say(aim.keys), part: aim.part, apart: aim.apart.filter(alone), near: aim.near.filter(alone) };
    },
  };
}

const go = (name: string, room: Room, find: Move["find"], counted = false): Move => ({ name, room, find, ...(counted ? { counted } : {}) });
const inText = (s: Spot): boolean => s.kind !== 0;
const sign = (keys: string): string => signName(keys[1]) ?? "";

export const MOVES: readonly Move[] = [
  go("h", "line", (s) => (s.col > 0 && inText(s) ? { keys: "h", say: "Go one step to the left.", part: "one step to the left", apart: [], near: ["l", "b", "0"] } : null)),
  go("l", "line", (s) => (s.col + 1 < s.row.length && inText(s) ? { keys: "l", say: "Go one step to the right.", part: "one step to the right", apart: [], near: ["h", "w", "e"] } : null)),
  go("j", "lines", (s) => (s.line + 1 < s.lines.length && s.lines[s.line + 1].length > s.col ? { keys: "j", say: "Go one line down.", part: "one line down", apart: [], near: ["k", "l", "h"] } : null)),
  go("k", "lines", (s) => (s.line > 0 && s.lines[s.line - 1].length > s.col ? { keys: "k", say: "Go one line up.", part: "one line up", apart: [], near: ["j", "h", "l"] } : null)),
  asMove("w", () => "Go to the start of the next word."),
  asMove("e", () => "Go to the end of this word."),
  asMove("b", () => "Go back to the start of this word."),
  asMove("W", () => "Go to the start of the next big word."),
  asMove("E", () => "Go to the end of this big word."),
  asMove("B", () => "Go back to the start of this big word."),
  go("ge", "line", (s) =>
    s.kind === 2 && s.word.from > 2 && s.row[s.word.from - 1] === " " && /[A-Za-z]/.test(s.row[s.word.from - 2])
      ? { keys: "ge", say: "Go back to the end of the word before this one.", part: "back to the end of the word before", apart: ["b"], near: ["b", "e", "h", "w"] }
      : null,
  ),
  asMove("0", () => "Go to the start of the line."),
  asMove("^", () => "Go to the first letter of the line."),
  asMove("$", () => "Go to the end of the line."),
  go("gg", "whole", (s) => (s.line > 1 ? { keys: "gg", say: "Go to the first line.", part: "to the first line", apart: ["{"], near: ["G", "{", "0", "k"] } : null)),
  go("G", "whole", (s) => (s.line + 2 < s.lines.length ? { keys: "G", say: "Go to the last line.", part: "to the last line", apart: ["}"], near: ["gg", "}", "$", "j"] } : null)),
  go(
    "G",
    "whole",
    (s, rng) => {
      const to = rng.int(s.lines.length);
      return Math.abs(to - s.line) < 2 || s.lines[to] === "" ? null : { keys: `${to + 1}G`, say: `Go to line ${to + 1}.`, part: `to line ${to + 1}`, apart: [`${to + 1}j`], near: [`${to + 1}j`, `${to + 1}k`, "G", "gg"] };
    },
    true,
  ),
  asMove("}", () => "Go to the next empty line."),
  asMove("{", () => "Go back to the empty line above."),
  asMove("f", (keys) => `Jump onto the next ${sign(keys)} in the line.`),
  asMove("t", (keys) => `Jump to just before the next ${sign(keys)} in the line.`),
  asMove("F", (keys) => `Jump back onto the last ${sign(keys)} before the cursor.`),
  asMove("T", (keys) => `Jump back to just after the last ${sign(keys)} before the cursor.`),
  go("%", "line", (s) =>
    "([{)]}".includes(s.ch) && s.ch !== "" && isInside(s, s.ch) ? { keys: "%", say: "Jump to the other bracket of this pair.", part: "to the other bracket of the pair", apart: ["w"], near: ["w", "W", "$", "e"] } : null,
  ),
  go("/", "lines", (s, rng) => {
    const word = wordAhead(s, rng);
    return word === null || !inText(s) ? null : { keys: `/${word}<CR>`, say: `Search for the word "${word}".`, part: `to the next "${word}"`, apart: ["w"], near: ["w", "e", "$", "j"] };
  }),
  go("?", "lines", (s, rng) => {
    const text = [...s.lines.slice(0, s.line), s.row.slice(0, s.col)].join("\n");
    const words = Array.from(text.matchAll(/(?<![A-Za-z])[A-Za-z]{4,9}(?![A-Za-z])/g)).filter((m) => text.lastIndexOf(m[0]) === m.index && text.length - m.index > 12);
    if (words.length === 0 || s.kind !== 2) return null;
    const word = rng.pick(words)[0];
    return { keys: `?${word}<CR>`, say: `Search upwards for the word "${word}".`, part: `back to "${word}"`, apart: ["b"], near: ["b", "0", "k", "ge"] };
  }),
  ...(["*", "#"] as const).map((name) =>
    go(name, "whole", (s) => {
      if (s.kind !== 2 || s.word.to - s.word.from < 2) return null;
      const word = s.row.slice(s.word.from, s.word.to + 1);
      const count = s.lines.join("\n").match(new RegExp(`\\b${word}\\b`, "g"))?.length ?? 0;
      if (count < 2) return null;
      return name === "*"
        ? { keys: "*", say: "Go to the next place where this same word stands.", part: "to the next place with the word under the cursor", apart: ["w"], near: ["w", "b", "j", "$"] }
        : { keys: "#", say: "Go up to the place before, where this same word stands.", part: "back to the last place with the word under the cursor", apart: ["b"], near: ["b", "w", "k", "0"] };
    }),
  ),
  go(
    "w",
    "line",
    (s, rng) => {
      const n = 3 + rng.int(3);
      if (s.kind !== 2 || !new RegExp(`^[A-Za-z]* (?:[A-Za-z]+ ){${n - 1}}[A-Za-z]`).test(s.row.slice(s.col))) return null;
      return { keys: `${n}w`, say: `Go ${numberWord(n)} words on.`, part: `${numberWord(n)} words on`, apart: ["w", `${n}e`], near: [`${n}e`, `${n - 1}w`, `${n + 1}w`, "w"] };
    },
    true,
  ),
  go(
    "j",
    "whole",
    (s, rng) => {
      const n = 3 + rng.int(5);
      return s.line + n >= s.lines.length || !inText(s) ? null : { keys: `${n}j`, say: `Go ${numberWord(n)} lines down.`, part: `${numberWord(n)} lines down`, apart: ["j"], near: [`${n}k`, `${n - 1}j`, `${n + 1}j`, `${n}G`] };
    },
    true,
  ),
  go(
    "k",
    "whole",
    (s, rng) => {
      const n = 3 + rng.int(5);
      return s.line - n < 0 || !inText(s) ? null : { keys: `${n}k`, say: `Go ${numberWord(n)} lines up.`, part: `${numberWord(n)} lines up`, apart: ["k"], near: [`${n}j`, `${n - 1}k`, `${n + 1}k`, `${n}G`] };
    },
    true,
  ),
];

export function movesFor(met: Met): { move: Move; skills: readonly string[] }[] {
  return MOVES.flatMap((move) => {
    const skills = needsOf(move);
    return allMet(skills, met) ? [{ move, skills: skills as string[] }] : [];
  });
}
