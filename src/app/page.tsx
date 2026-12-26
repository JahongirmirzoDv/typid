import type { Metadata } from "next";
import { TestPage } from "@/features/test";

export const metadata: Metadata = {
  // The home page names the site itself, so it skips the "… · Typid" template.
  title: { absolute: "Typid — free typing test and touch-typing lessons" },
  description:
    "Take a free typing test by time, word count, quote or your own text. See your speed, accuracy and a chart of every second, then practise the words that slowed you down. No ads, no sign-up.",
};

export default function Home() {
  return <TestPage />;
}
