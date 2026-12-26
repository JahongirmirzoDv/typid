/**
 * What the practice hub shows to whom. Before the alphabet checkpoint a
 * learner sees four things, so the page does not swamp a beginner; a switch
 * (the `showAllPractice` setting) shows everything.
 */
import type { Profile } from "@/store/progress";

/** The unit that ends the bottom row: all 26 letters are known once it is passed. */
export const ALPHABET_CHECKPOINT = "bottom-checkpoint";

export interface StarterEntry {
  id: string;
  title: string;
  about: string;
  href: string;
}

/** The four things a beginner sees. */
export const STARTER_ENTRIES: readonly StarterEntry[] = [
  { id: "recall", title: "Recall", about: "Short memory exercises: where each key is and which finger presses it.", href: "/recall/" },
  { id: "trainer", title: "Weak keys", about: "Drills that lean on the keys you find hardest.", href: "/trainer/" },
  {
    id: "known-keys",
    title: "Words from keys I know",
    about: "Real words made only of the keys the course has taught you.",
    href: "/practice/known-keys/",
  },
  { id: "test", title: "Test", about: "See how fast and how accurate you are right now.", href: "/" },
];

/**
 * True when the hub shows every mode: the alphabet checkpoint is passed, the
 * learner said they already touch type (their course starts after the
 * alphabet), or "Show everything" is on.
 */
export function showsEverything(who: {
  completed: readonly string[];
  profile: Profile | null;
  showAll: boolean;
}): boolean {
  return who.showAll || who.profile === "experienced" || who.completed.includes(ALPHABET_CHECKPOINT);
}

/** The fastest finished run of each mode, by the id results are stored under. */
export function bestByMode(rows: readonly { mode: string; wpm: number; failed?: boolean }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows) {
    if (row.failed) continue;
    if (out[row.mode] === undefined || row.wpm > out[row.mode]) out[row.mode] = row.wpm;
  }
  return out;
}
