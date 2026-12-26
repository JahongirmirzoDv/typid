import type { Metadata } from "next";
import { CreditsPage } from "@/features/guides/CreditsPage";

export const metadata: Metadata = {
  title: "Credits",
  description:
    "The openly licensed word lists, public-domain books and typefaces that Typid uses, with their authors, licences and what was changed.",
};

export default function Credits() {
  return <CreditsPage />;
}
