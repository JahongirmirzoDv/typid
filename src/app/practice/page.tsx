import type { Metadata } from "next";
import { AllModes } from "@/features/practice/AllModes";
import { PracticeHub } from "@/features/practice/PracticeHub";
import { VimPracticeCard } from "@/features/vim/hub/VimCard";

export const metadata: Metadata = {
  title: "Practice: drills for speed, accuracy and weak keys",
  description:
    "About thirty free typing drills: word sprints, zero-mistake runs, your own weak keys and missed words, letter pairs, capitals, numbers, symbols, code, books and a daily challenge.",
};

export default function PracticePage() {
  return (
    <>
      <PracticeHub />
      <VimPracticeCard />
      <AllModes />
    </>
  );
}
