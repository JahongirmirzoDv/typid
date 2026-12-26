import type { Metadata } from "next";
// From its own file, not the folder's index: the lessons import that one, and this page is not for them.
import { EditorDevPage } from "@/features/editor-sim/EditorDevPage";

export const metadata: Metadata = {
  title: "Practice editor",
  description:
    "Review page for the practice editor: three sample tasks for the editing keys, such as deleting a word, copy and paste, and jumping to the end of a line.",
  robots: { index: false },
};

export default function Page() {
  return <EditorDevPage />;
}
