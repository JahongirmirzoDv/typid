/**
 * Commands of the course that do something else in other editors, or are missing there. The lessons, the list of
 * commands and the printed sheet all say what stands here.
 *
 * Checked on 29 December 2026, by reading the source and not by trying the editors:
 * - VS Code: the extension Vim (VSCodeVim) 1.33.1 of 1 December 2026, and its main branch of 18 December.
 *   `src/vimscript/exCommandParser.ts` has no entry for global, vglobal, help or cdo; pull request 9769 would add :global.
 *   `src/cmd_line/commands/set.ts` takes only the names in `src/configuration/configuration.ts`, where the defaults are.
 *   All this is about the extension by itself. With its experimental switch `vim.enableNeovim`, off by default, a Neovim does the : lines.
 * - JetBrains: IdeaVim, main branch of 28 December 2026. `engine_ex_commands.json` has global, vglobal and normal, and no vimgrep or cdo.
 * Neovim 0.13 (its `vim_diff.txt`) has all of these commands. docs/VIM.md says how to check again.
 */
export interface ElsewhereNote {
  editor: "VS Code" | "JetBrains editors";
  skills: readonly string[];
  /** `backticks` are keys. */
  says: string;
  /** The command, or an important part of it, does not exist there. */
  missing?: true;
}

/** When it was checked, for the learner. */
export const ELSEWHERE_AS_OF = "as of December 2026";

export const ELSEWHERE: readonly ElsewhereNote[] = [
  {
    editor: "VS Code",
    skills: ["global", "global-not"],
    says: "Its Vim extension does not know `:g` and `:v`. To delete lines there, search for a word in them, press `dd`, and then `n` and the dot for each one after it.",
    missing: true,
  },
  {
    editor: "VS Code",
    skills: ["normal"],
    says: "`:norm` works there on the lines you name, as in `:%norm A;`. It does not work behind `:g`, because its Vim extension has no `:g`.",
  },
  {
    editor: "VS Code",
    skills: ["help"],
    says: "Its Vim extension has no `:h`. Look the command up in Vim itself, or in the list of commands on this site.",
    missing: true,
  },
  {
    editor: "VS Code",
    skills: ["many-files"],
    says: "There is no `:cdo` there, and `:vimgrep` opens the search of VS Code. Use that search: it can also swap a text in all files.",
    missing: true,
  },
  {
    editor: "JetBrains editors",
    skills: ["many-files"],
    says: "There is no `:vimgrep` and no `:cdo`. Use Replace in Files, which the editor has itself.",
    missing: true,
  },
  {
    editor: "VS Code",
    skills: ["substitute-flags", "substitute", "substitute-all"],
    says: "An old text in small letters finds capitals too: `:s/tea/milk/` also changes Tea. In Vim it does not. The letter `i` at the end does nothing there.",
  },
  {
    editor: "VS Code",
    skills: ["search-patterns", "search"],
    says: "A search in small letters finds capitals too, without `\\c`. When you type a capital, it finds only that. Vim does so only when you ask for it.",
  },
  {
    editor: "VS Code",
    skills: ["no-highlight"],
    says: "The matches of a search have no colour there until you switch on Hlsearch in the settings of the Vim extension.",
  },
  {
    editor: "VS Code",
    skills: ["settings"],
    says: "Its Vim extension has its settings in the settings of VS Code, not in a `.vimrc`. `:set number` works there, `:set shiftwidth=2` does not.",
  },
  {
    editor: "JetBrains editors",
    skills: ["settings"],
    says: "The settings of IdeaVim are in a file of their own, `~/.ideavimrc`. It does not read your `.vimrc`, unless you ask for that.",
  },
];

/** What to know about a command before using it in another editor. */
export function elsewhereOf(skillId: string): ElsewhereNote[] {
  return ELSEWHERE.filter((note) => note.skills.includes(skillId));
}
