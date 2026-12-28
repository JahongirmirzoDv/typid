import type { Metadata } from "next";
import { VimPracticeHub } from "@/features/vim/practice/VimPracticeHub";

export const metadata: Metadata = {
  title: "Vim practice: short drills, real jobs and fewest keys",
  description:
    "Fourteen free ways to practise Vim in your browser: jump to a letter, find the shortest edit, say a command, drop slow habits, repeat with the dot, record macros and work on real texts.",
};

export default function VimPracticePage() {
  return <VimPracticeHub />;
}
