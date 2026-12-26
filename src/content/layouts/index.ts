/**
 * The keyboard layouts Typid can teach. A layout says what each physical
 * character key prints; the keys themselves (position, finger) are in `../keys.ts`.
 */
import type { Layout, LayoutId } from "../types";
import { colemak } from "./colemak";
import { colemakDh } from "./colemak-dh";
import { dvorak } from "./dvorak";
import { qwerty } from "./qwerty";
import { workman } from "./workman";

/** Every layout id, in the order a layout picker should list them (QWERTY, the default, first). */
export const LAYOUT_IDS: readonly LayoutId[] = ["qwerty", "dvorak", "colemak", "colemak-dh", "workman"];

/** Every layout by id. */
export const LAYOUTS: Readonly<Record<LayoutId, Layout>> = {
  qwerty,
  dvorak,
  colemak,
  "colemak-dh": colemakDh,
  workman,
};

/** The layout with the given id. */
export function getLayout(id: LayoutId): Layout {
  return LAYOUTS[id];
}

export { colemak, colemakDh, dvorak, qwerty, workman };
