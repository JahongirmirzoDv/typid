/** Which keys the on-screen keyboard lights for the character to type next. */
import { locate, shiftSideFor } from "@/content/keyboard";
import type { Layout } from "@/content/types";

/**
 * The codes of the keys to press for `ch` on a layout: its key, and for a
 * shifted character the Shift key of the other hand. Empty when the run is
 * over (`null`) or the layout cannot type the character.
 */
export function nextKeyCodes(layout: Layout, ch: string | null): string[] {
  if (ch === null) return [];
  const where = locate(layout, ch);
  if (!where) return [];
  const side = shiftSideFor(layout, ch);
  return side ? [where.key.code, side === "left" ? "ShiftLeft" : "ShiftRight"] : [where.key.code];
}
