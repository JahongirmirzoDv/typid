import type { Metadata } from "next";
import { VimHub } from "@/features/vim/hub/VimHub";

export const metadata: Metadata = {
  title: "Learn Vim from zero",
  description: "A free Vim course for complete beginners: 89 short units with a box to try every command in, reviews on the right day, and practice for all of it.",
};

export default function Page() {
  return <VimHub />;
}
