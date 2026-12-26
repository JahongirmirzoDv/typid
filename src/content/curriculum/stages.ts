/**
 * The twelve stages of the course, in order. Stages 0 to 4 are the core path
 * every learner takes; the rest can be taken in any order after them.
 *
 * This file is imported by client pages, so it holds nothing but these few lines.
 */
import type { Stage, StageId } from "./types";

export const STAGES: readonly Stage[] = [
  {
    id: "keyboard",
    number: 0,
    title: "Know your keyboard",
    summary: "Find the home row, meet your eight fingers and get comfortable before you type a word.",
    core: true,
  },
  {
    id: "home",
    number: 1,
    title: "Home row",
    summary: "Learn the keys your fingers rest on, two at a time.",
    core: true,
  },
  {
    id: "top",
    number: 2,
    title: "Top row",
    summary: "Reach up to the row above home and type your first real sentences.",
    core: true,
  },
  {
    id: "bottom",
    number: 3,
    title: "Bottom row",
    summary: "Reach down for the last letters and finish the whole alphabet.",
    core: true,
  },
  {
    id: "capitals",
    number: 4,
    title: "Capitals and punctuation",
    summary: "Use both Shift keys and the marks that real sentences need.",
    core: true,
  },
  {
    id: "editing",
    number: 5,
    title: "Editing keys",
    summary: "Fix, move, copy and undo text without reaching for the mouse.",
    core: false,
  },
  {
    id: "fluency",
    number: 6,
    title: "Fluency",
    summary: "Turn single letters into whole words and a steady rhythm.",
    core: false,
  },
  {
    id: "numbers",
    number: 7,
    title: "Numbers",
    summary: "Type the number row without looking down.",
    core: false,
  },
  {
    id: "symbols",
    number: 8,
    title: "Symbols",
    summary: "Learn every symbol on the keyboard, from @ to ~.",
    core: false,
  },
  {
    id: "code",
    number: 9,
    title: "Code",
    summary: "Practise the brackets, operators and names that programmers type all day.",
    core: false,
  },
  {
    id: "numpad",
    number: 10,
    title: "Number pad",
    summary: "Enter numbers quickly with your right hand on the number pad.",
    core: false,
  },
  {
    id: "mastery",
    number: 11,
    title: "Mastery",
    summary: "Build clean, fast, lasting typing and take the final exam.",
    core: false,
  },
];

const BY_ID: ReadonlyMap<StageId, Stage> = new Map(STAGES.map((s) => [s.id, s]));

/** The stage with the given id. */
export function stageById(id: StageId): Stage {
  return BY_ID.get(id) as Stage;
}
