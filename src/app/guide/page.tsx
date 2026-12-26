import type { Metadata } from "next";
import { GuideIndex } from "@/features/guides/GuideIndex";

export const metadata: Metadata = {
  title: "Guides: how to learn and practise touch typing",
  description:
    "Fourteen short, practical guides: posture, the home row, how to practise, both Shift keys, breaking plateaus, how scores are worked out, and more.",
};

export default function GuidesPage() {
  return <GuideIndex />;
}
