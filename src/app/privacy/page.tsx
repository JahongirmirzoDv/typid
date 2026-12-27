import type { Metadata } from "next";
import { PrivacyPage } from "@/features/guides/PrivacyPage";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "Typid has no accounts, no analytics, no cookies and no third-party requests. Your progress stays in your browser unless you choose to sync your devices. How to back it up and how to erase it.",
};

export default function Privacy() {
  return <PrivacyPage />;
}
