/**
 * The five typing games: their names, their rules in a few short lines, and
 * how a score is shown. Plain data, so the route pages can read it on the
 * server for their titles and descriptions.
 *
 * A game's slug is also the id its scores and finished rounds are saved under.
 * The "play every game" badge counts those ids, so each game has exactly one.
 */

export type GameSlug = "word-rain" | "alphabet" | "climber" | "balloons" | "bot-race";

export interface GameInfo {
  /** URL slug and the id scores are saved under. */
  slug: GameSlug;
  title: string;
  /** One line for the card on the games page. */
  tagline: string;
  /** For search engines and link previews. */
  description: string;
  /** How to play, in two or three short lines. */
  rules: readonly string[];
  /** What the score is called on the result screen. */
  scoreLabel: string;
  /** True when a lower score is the better one (a time). */
  lowerIsBetter: boolean;
}

export const GAMES: readonly GameInfo[] = [
  {
    slug: "word-rain",
    title: "Word Rain",
    tagline: "Type the falling words before they land.",
    description:
      "Word Rain is a free typing game. Words fall down the screen and you type them away before they land. Every wave falls a little faster and brings longer words.",
    rules: [
      "Type a word's first letter to lock onto it, then finish the word.",
      "Every word you clear without a wrong key raises your combo.",
      "You have three lives. A word that lands takes one.",
    ],
    scoreLabel: "Score",
    lowerIsBetter: false,
  },
  {
    slug: "alphabet",
    title: "Alphabet Sprint",
    tagline: "Type A to Z as fast as you can.",
    description:
      "Alphabet Sprint is a free typing game. Type the alphabet from A to Z against the clock, race your own best time and earn a medal. Try it backwards, in random order or with spaces.",
    rules: [
      "Type the letters in the order shown. The clock starts on your first key.",
      "A wrong key adds half a second.",
      "Finish A to Z in 10, 6 or 4 seconds for a bronze, silver or gold medal.",
    ],
    scoreLabel: "Time",
    lowerIsBetter: true,
  },
  {
    slug: "climber",
    title: "Climber",
    tagline: "Climb a wall of text and stay ahead of the lava.",
    description:
      "Climber is a free typing game. Every correct key is one step up a wall of text, a mistake drops you to the last checkpoint, and the lava below keeps rising.",
    rules: [
      "Every correct key is one step up the wall.",
      "A wrong key drops you to the last checkpoint. There is one every 10 steps.",
      "The lava rises and gets faster. Your score is how high you climb.",
    ],
    scoreLabel: "Height",
    lowerIsBetter: false,
  },
  {
    slug: "balloons",
    title: "Balloon Pop",
    tagline: "Pop each balloon by typing its character.",
    description:
      "Balloon Pop is a free typing game for single keys. Letters float up on balloons and you pop each one by typing it, building a streak before any can float away.",
    rules: [
      "Type the character on a balloon to pop it.",
      "Pops in a row build a streak. Each pop scores 10 times the streak.",
      "You have five lives. A balloon that floats away takes one.",
    ],
    scoreLabel: "Score",
    lowerIsBetter: false,
  },
  {
    slug: "bot-race",
    title: "Bot Race",
    tagline: "Race three bots through a short text.",
    description:
      "Bot Race is a free typing game. Race three bots through a short text. They run close to your own speed, get faster when you win and ease off when you lose.",
    rules: [
      "Type the text. The race starts on your first key.",
      "One bot is a little slower than you, one matches you, one is a little faster.",
      "Finish first and the bots speed up next time. Lose and they ease off.",
    ],
    scoreLabel: "Speed",
    lowerIsBetter: false,
  },
];

/** Every game slug, in the order the games are listed. */
export const GAME_SLUGS: readonly GameSlug[] = GAMES.map((g) => g.slug);

const BY_SLUG: ReadonlyMap<string, GameInfo> = new Map(GAMES.map((g) => [g.slug, g]));

export function isGameSlug(slug: string): slug is GameSlug {
  return BY_SLUG.has(slug);
}

/** The game with this slug, or `undefined` when there is none. */
export function gameBySlug(slug: string): GameInfo | undefined {
  return BY_SLUG.get(slug);
}

/** Seconds to two places, for the sprint: 5236 ms is "5.24". */
export function formatSeconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(2);
}

/** A score as it is shown: points, a time in seconds, a height in steps, or a speed. */
export function formatScore(slug: GameSlug, score: number): string {
  switch (slug) {
    case "alphabet":
      return `${formatSeconds(score)} s`;
    case "climber": {
      const steps = Math.round(score);
      return `${steps.toLocaleString("en-US")} ${steps === 1 ? "step" : "steps"}`;
    }
    case "bot-race":
      return `${Math.round(score)} wpm`;
    default:
      return Math.round(score).toLocaleString("en-US");
  }
}
