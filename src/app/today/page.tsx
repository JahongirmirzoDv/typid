import type { Metadata } from "next";
import { TodayPage } from "@/features/today";

export const metadata: Metadata = {
  title: "Today's session",
  description:
    "Your daily typing session in one place: reviews and new keys while you learn, drills chosen for your speed once you type, real text and a recap. Most days it takes 10 to 15 minutes.",
};

export default function Today() {
  return <TodayPage />;
}
