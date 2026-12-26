/**
 * The registry of practice modes: every entry of the catalog that the player
 * can run, joined with the pure function that builds its text. The hub page
 * imports the lighter `catalog.ts`; the player and the tests import this.
 */
import { BUILDERS } from "./builders";
import { MODE_INFOS } from "./catalog";
import type { PracticeMode } from "./types";

export const MODES: readonly PracticeMode[] = MODE_INFOS.map((info) => {
  const build = BUILDERS[info.id];
  if (!build) throw new Error(`Practice mode "${info.id}" has no builder.`);
  return { ...info, build };
});

const BY_ID: ReadonlyMap<string, PracticeMode> = new Map(MODES.map((m) => [m.id, m]));

/** The mode with this id, or `undefined` (also for entries that only link elsewhere). */
export function getMode(id: string): PracticeMode | undefined {
  return BY_ID.get(id);
}
