/** The statistics page and the pure pieces of it that other features can reuse. */
export { StatsPage } from "./StatsPage";
export { useStatsData } from "./useStatsData";
export type { StatsData } from "./useStatsData";

export { coach } from "./coach";
export type { CoachAdvice, CoachInput, CoachState, PlateauCause } from "./coach";
export { movingAverage, modeOptions, overview, testRuns, trend } from "./series";
export type { Overview, Range, TrendPoint } from "./series";
export { BEST_MODES, isStandardMode, personalBests } from "./bests";
export type { BestRow } from "./bests";
export { fingerStats, heatTones, leastAccurateKeys, slowestKeys, slowestPairs, statsByCode, toneFor } from "./keymap";
export type { FingerStat, HeatMode, KeyRank, PairRank } from "./keymap";
export { activityLevel, calendarGrid, periodTotals } from "./calendar";
export type { CalendarCell, CalendarGrid, PeriodTotal } from "./calendar";
export { stageRows, courseTotals } from "./course";
export type { StageRow } from "./course";

export { TrendChart } from "./charts/TrendChart";
export { FingerChart } from "./charts/FingerChart";
export { ActivityCalendar } from "./charts/ActivityCalendar";
