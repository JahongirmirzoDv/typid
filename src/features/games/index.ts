/**
 * The five typing games. Route pages render `GamesIndex` and `GamePage`; other
 * features can read the catalogue, the saved scores and the keys the games
 * keep a learner to.
 */
export { GamePage } from "./GamePage";
export { GamesIndex } from "./GamesIndex";
export { GAMES, GAME_SLUGS, formatScore, gameBySlug, isGameSlug } from "./catalog";
export type { GameInfo, GameSlug } from "./catalog";
export { allowedFrom, EVERYTHING } from "./allowed";
export type { Allowed } from "./allowed";
export { useAllowed } from "./hooks";
export { bestScores, loadBoard, recordScore } from "./scores";
export type { Recorded } from "./scores";
