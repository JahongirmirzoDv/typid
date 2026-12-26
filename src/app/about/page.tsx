import type { Metadata } from "next";
import { AboutPage } from "@/features/guides/AboutPage";

export const metadata: Metadata = {
  title: "About",
  description:
    "What Typid is and how it teaches touch typing: the keyboard first, one script for every key, memory exercises, three lights per key and timed reviews. Free, with no ads or accounts.",
};

export default function About() {
  return <AboutPage />;
}
