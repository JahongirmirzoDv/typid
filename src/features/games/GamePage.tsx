"use client";

import { AlphabetGame, BalloonsGame, ClimberGame, WordRainGame } from "./ArcadeGames";
import { BotRaceGame } from "./BotRaceGame";
import type { GameSlug } from "./catalog";

/** One game, chosen by its slug. The route page renders this. */
export function GamePage({ slug }: { slug: GameSlug }) {
  switch (slug) {
    case "word-rain":
      return <WordRainGame />;
    case "alphabet":
      return <AlphabetGame />;
    case "climber":
      return <ClimberGame />;
    case "balloons":
      return <BalloonsGame />;
    case "bot-race":
      return <BotRaceGame />;
  }
}
