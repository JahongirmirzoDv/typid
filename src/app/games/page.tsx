import type { Metadata } from "next";
import { GamesIndex } from "@/features/games/GamesIndex";

export const metadata: Metadata = {
  title: "Typing games",
  description:
    "Five free typing games: Word Rain, Alphabet Sprint, Climber, Balloon Pop and Bot Race. No sign-up, and your high scores are saved in your browser.",
};

export default function GamesPage() {
  return <GamesIndex />;
}
