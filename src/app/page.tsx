import type { Metadata } from "next";
import { StructuredData } from "@/features/guides/StructuredData";
import { TipLink } from "@/features/guides/TipLink";
import { webApplicationLd } from "@/features/guides/jsonLd";
import { TestPage } from "@/features/test";

/** What the page is for. Search engines read it twice: as the description tag and in the structured data. */
const DESCRIPTION =
  "Take a free typing test by time, word count, quote or your own text. See your speed, accuracy and a chart of every second, then practise the words that slowed you down. No ads, no sign-up.";

export const metadata: Metadata = {
  // The home page names the site itself, so it skips the "… · Typid" template.
  title: { absolute: "Typid — free typing test and touch-typing lessons" },
  description: DESCRIPTION,
};

export default function Home() {
  return (
    <>
      <StructuredData data={webApplicationLd({ description: DESCRIPTION })} />
      <TestPage />
      <TipLink />
    </>
  );
}
