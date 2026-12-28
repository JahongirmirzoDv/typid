/**
 * The keyboard layouts Typid can teach. A layout says what each physical
 * character key prints; the keys themselves (position, finger) are in `../keys.ts`.
 */
import type { Layout, LayoutId } from "../types";
import { colemak } from "./colemak";
import { colemakDh } from "./colemak-dh";
import { dvorak } from "./dvorak";
import { qwerty } from "./qwerty";
import { qwertyUk } from "./qwerty-uk";
import { workman } from "./workman";

/** Every layout id, in the order a layout picker should list them (QWERTY, the default, first). */
export const LAYOUT_IDS: readonly LayoutId[] = ["qwerty", "qwerty-uk", "dvorak", "colemak", "colemak-dh", "workman"];

/** Every layout by id. */
export const LAYOUTS: Readonly<Record<LayoutId, Layout>> = {
  qwerty,
  "qwerty-uk": qwertyUk,
  dvorak,
  colemak,
  "colemak-dh": colemakDh,
  workman,
};

/** The layout with the given id. */
export function getLayout(id: LayoutId): Layout {
  return LAYOUTS[id];
}

/**
 * The name under which what is known about the keys of a layout is stored: key
 * speeds, the three lights, best scores. The two QWERTYs share one, because all
 * but six of their characters are on the same keys: a learner who changes from
 * one to the other keeps everything, and a device or a backup that knows only
 * "qwerty" can read it all. Every read and write by layout goes through here.
 */
export function storeOf(layout: string): string {
  return layout === "qwerty-uk" ? "qwerty" : layout;
}

export { colemak, colemakDh, dvorak, qwerty, qwertyUk, workman };
