import type { Metadata } from "next";
import { PrivacyPage } from "@/features/guides/PrivacyPage";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "Typid has no accounts, no analytics, no cookies and no third-party requests. Everything stays in your browser. How to back up your progress and how to erase it.",
};

export default function Privacy() {
  return <PrivacyPage />;
}
