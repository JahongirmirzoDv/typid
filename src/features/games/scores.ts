/**
 * High scores, kept on this device. Scores are saved under the game's slug
 * with `saveScore`; this adds what the score table does not know: that the
 * sprint is won by the lowest time, and that its variants have boards of
 * their own.
 */
import { saveScore, topScores, type ScoreRow } from "@/store/db";
import { GAMES, gameBySlug, type GameSlug } from "./catalog";

/** How many scores a board shows. */
export const TOP = 5;

/** True when `score` beats `best` (or there is no best yet). */
export function isBetter(score: number, best: number | undefined, lowerIsBetter: boolean): boolean {
  if (best === undefined) return true;
  return lowerIsBetter ? score < best : score > best;
}

/**
 * The best `limit` scores, best first. Of two equal scores the earlier one
 * ranks higher. With `board`, only scores saved on that board count.
 */
export function rankScores(
  rows: readonly ScoreRow[],
  opts: { lowerIsBetter?: boolean; limit?: number; board?: string } = {},
): ScoreRow[] {
  const dir = opts.lowerIsBetter ? 1 : -1;
  const mine = opts.board === undefined ? rows : rows.filter((r) => r.info?.board === opts.board);
  return [...mine].sort((a, b) => dir * (a.score - b.score) || a.at - b.at).slice(0, opts.limit ?? TOP);
}

/**
 * The board an Alphabet Sprint time belongs to: one for each variant and
 * number of letters, so a beginner's eight-letter run is not compared with the
 * full alphabet.
 */
export function alphabetBoard(variant: string, letters: number): string {
  return `${variant}:${letters}`;
}

async function allScores(slug: GameSlug): Promise<ScoreRow[]> {
  return topScores(slug, Number.MAX_SAFE_INTEGER);
}

/** A game's top five, best first. `board` narrows it to one board. */
export async function loadBoard(slug: GameSlug, board?: string): Promise<ScoreRow[]> {
  const lowerIsBetter = gameBySlug(slug)?.lowerIsBetter ?? false;
  return rankScores(await allScores(slug), { lowerIsBetter, board });
}

export interface Recorded {
  row: ScoreRow;
  /** The top five with the new score in it, if it made the list. */
  top: ScoreRow[];
  /** The best score before this one. */
  previousBest: ScoreRow | undefined;
  /** True when this score beat it, or was the first. */
  isBest: boolean;
}

/** Saves a score and reports where it stands. */
export async function recordScore(
  slug: GameSlug,
  score: number,
  opts: { at?: number; board?: string; info?: ScoreRow["info"] } = {},
): Promise<Recorded> {
  const lowerIsBetter = gameBySlug(slug)?.lowerIsBetter ?? false;
  const { board } = opts;
  const before = await allScores(slug);
  const previousBest = rankScores(before, { lowerIsBetter, board, limit: 1 })[0];
  const info = board === undefined ? opts.info : { ...opts.info, board };
  const row = await saveScore(slug, score, opts.at ?? Date.now(), info);
  return {
    row,
    top: rankScores([...before, row], { lowerIsBetter, board }),
    previousBest,
    isBest: isBetter(score, previousBest?.score, lowerIsBetter),
  };
}

/** The best score of every game that has one. `boards` picks the board to look at for a game. */
export async function bestScores(boards: Partial<Record<GameSlug, string>> = {}): Promise<Partial<Record<GameSlug, ScoreRow>>> {
  const out: Partial<Record<GameSlug, ScoreRow>> = {};
  await Promise.all(
    GAMES.map(async (game) => {
      const [best] = rankScores(await allScores(game.slug), { lowerIsBetter: game.lowerIsBetter, board: boards[game.slug], limit: 1 });
      if (best) out[game.slug] = best;
    }),
  );
  return out;
}
