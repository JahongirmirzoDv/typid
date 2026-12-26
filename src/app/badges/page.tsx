import type { Metadata } from "next";
import { BadgesPage } from "@/features/motivation/BadgesPage";

export const metadata: Metadata = {
  title: "Badges",
  description:
    "Every badge you can earn on Typid for speed, accuracy, streaks, practice time, the course and knowing your keys by heart, and what earns each one.",
};

export default function Page() {
  return <BadgesPage />;
}
