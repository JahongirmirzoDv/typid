/**
 * The pieces of the motivation feature that other features show.
 *
 * Awards are not re-exported here on purpose: `award.ts` brings the badge
 * rules with it, and the header loads those only when it needs them. Import
 * `awardForRun` and `syncBadges` from "./award" directly.
 */
export { GoalRing } from "./GoalRing";
export { HeaderStatus } from "./HeaderStatus";
export { LevelBar } from "./LevelBar";
export { statusView, type StatusInput, type StatusView } from "./statusText";
export { loadToday, useToday } from "./today";
export { useStatus, useTodaySync } from "./useStatus";
