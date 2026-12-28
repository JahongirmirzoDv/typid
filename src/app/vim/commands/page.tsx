import type { Metadata } from "next";
import { VIM_SKILLS } from "@/content/vim/skills";
import { CommandsPage } from "@/features/vim/commands/CommandsPage";

export const metadata: Metadata = {
  title: "Vim commands",
  description: `${VIM_SKILLS.length} Vim commands in plain words, each with its keys, its fingers and a box to try it in. Search by keys or by what you want to do, and print them as a cheat sheet.`,
};

export default function Page() {
  return <CommandsPage />;
}
