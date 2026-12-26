import type { Metadata } from "next";
import { EditorDevPage } from "@/features/editor-sim";

export const metadata: Metadata = {
  title: "Practice editor",
  description:
    "Review page for the practice editor: three sample tasks for the editing keys, such as deleting a word, copy and paste, and jumping to the end of a line.",
  robots: { index: false },
};

export default function Page() {
  return <EditorDevPage />;
}
