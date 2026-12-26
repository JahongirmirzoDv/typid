import type { EditorTask } from "@/content/curriculum/types";

/**
 * Three hand-written tasks for the review page at /dev/editor/. The course's
 * own tasks live in `src/content/curriculum/`.
 *
 * Each one ends the same way on every system: word keys stop in different
 * places on Windows and on a Mac in the middle of a line, but not at its end.
 */
export const SAMPLE_EDITOR_TASKS: EditorTask[] = [
  {
    start: "The quick brown fox jumps|",
    goal: "The quick brown fox |",
    keys: ["Mod", "Backspace"],
    explain:
      "You can delete a whole word in one go. It is much quicker than deleting one letter at a time. Delete the last word.",
  },
  {
    start: "knock |",
    goal: "knock knock |",
    keys: ["Mod", "A", "Mod", "C", "→", "Mod", "V"],
    explain:
      "Copy and paste saves you typing the same thing twice. Select all the text, copy it, move to the end, then paste.",
  },
  {
    start: "|Go to the end of this line",
    goal: "Go to the end of this line|",
    keys: ["End"],
    explain:
      "You can jump to the end of a line in one press. It beats holding an arrow key down. Move the cursor to the end of the line.",
  },
];
