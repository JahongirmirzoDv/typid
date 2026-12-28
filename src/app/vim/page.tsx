import type { Metadata } from "next";
import { VIM_UNITS } from "@/content/vim/units";
import { VimHub } from "@/features/vim/hub/VimHub";

export const metadata: Metadata = {
  title: "Learn Vim from zero",
  description: `A free Vim course for complete beginners: ${VIM_UNITS.length} short units with a box to try every command in, reviews on the right day, and practice for all of it.`,
};

export default function Page() {
  return <VimHub />;
}
