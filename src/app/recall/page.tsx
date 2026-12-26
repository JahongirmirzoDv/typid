import type { Metadata } from "next";
import { RecallHub } from "@/features/recall/RecallHub";

export const metadata: Metadata = {
  title: "Recall: remember where every key is",
  description:
    "Eight free memory exercises for the keyboard: find a key without looking, place letters on a blank keyboard, pick the right finger, and more.",
};

export default function RecallPage() {
  return <RecallHub />;
}
