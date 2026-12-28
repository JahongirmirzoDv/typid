import type { Metadata } from "next";
import { ExitPage } from "@/features/vim/exit/ExitPage";

export const metadata: Metadata = {
  title: "How to get out of Vim",
  description: "Press Esc twice, then type :wq and Enter to save and leave, or :q! and Enter to leave without saving. What to do when git opened Vim, and what its messages mean.",
};

export default function Page() {
  return <ExitPage />;
}
