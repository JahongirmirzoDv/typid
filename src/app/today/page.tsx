import type { Metadata } from "next";
import { TodayPage } from "@/features/today";

export const metadata: Metadata = {
  title: "Today's session",
  description:
    "Your daily typing session in one place: the keys due for review, your next new keys, a weak-key drill, real text and a recap. About 10 to 15 minutes, with nothing to choose.",
};

export default function Today() {
  return <TodayPage />;
}
