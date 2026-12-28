/** The pages of the Vim course for the palette. There are more than a hundred, so they are listed only when asked for. */
import { vimSkill } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { VIM_MODES } from "@/features/vim/practice/catalog";
import type { Command } from "./commands";

export function vimCommands(): Command[] {
  const page = (href: string, title: string, group: string, hint: string, keywords: string): Command => ({
    id: `go:${href}`,
    title,
    group,
    kind: "page",
    hint,
    keywords,
    quiet: true,
    action: { type: "go", href },
  });
  return [
    page("/vim/practice/", "Vim practice", "Vim", "Short rounds, real jobs and one edit a day", "drills"),
    page("/vim/commands/", "Vim commands", "Vim", "Every command, to look up, to try and to print", "cheat sheet list keys print"),
    page("/vim/certificate/", "Vim certificate", "Vim", "For passing the Vim exam", "exam print"),
    ...VIM_MODES.map((m) => page(`/vim/practice/${m.id}/`, m.name, "Vim practice", m.summary, "vim")),
    ...VIM_UNITS.map((u) => {
      const keys = u.teaches.map((id) => vimSkill(id)?.keys ?? "").join(" ");
      return page(`/vim/${u.id}/`, u.title, `Vim unit ${u.number}`, u.summary, `${keys} course lesson`);
    }),
  ];
}
