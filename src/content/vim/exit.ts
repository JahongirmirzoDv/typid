import type { VimTask } from "./types";

/** For the page /vim/exit/: the ways out of Vim, for somebody who knows nothing of it yet. The keys stand on the page. */
export const EXIT_TASKS: readonly VimTask[] = [
  {
    say: "Something opened Vim, and you typed without knowing it. Leave, and save nothing.",
    start: "▮port = 8080\ncolour = blue",
    before: "ihello? help",
    goal: "port = 8080\ncolour = blue",
    quit: "unsaved",
    best: "<Esc>:q!<CR>",
    skills: ["save-quit"],
  },
  {
    say: "The text is as you want it. Save it, and leave.",
    start: "milk\nbread\n▮",
    before: "itea",
    goal: "milk\nbread\ntea",
    quit: "saved",
    best: "<Esc>:wq<CR>",
    skills: ["save-quit"],
  },
  {
    say: "Git wants to know what you changed. Write Fix the title in the first line, save it, and leave.",
    start: "▮\n# Please enter the commit message for your changes.",
    goal: "Fix the title\n# Please enter the commit message for your changes.",
    quit: "saved",
    best: "iFix the title<Esc>:wq<CR>",
    skills: ["save-quit", "insert"],
  },
];
