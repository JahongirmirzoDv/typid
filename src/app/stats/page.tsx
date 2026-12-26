import type { Metadata } from "next";
import { StatsPage } from "@/features/stats/StatsPage";

export const metadata: Metadata = {
  title: "Stats",
  description:
    "Your typing progress in one place: the mastery map, speed and accuracy over time, personal bests, a keyboard heatmap, per-finger numbers, your slowest letter pairs, an activity calendar and a plateau coach. Stored only in your browser.",
};

export default function Page() {
  return <StatsPage />;
}
