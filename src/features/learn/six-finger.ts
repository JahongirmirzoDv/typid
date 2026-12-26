/**
 * The 6 key for a learner who presses it with the left index finger (the
 * "Finger for 6" setting). The keyboard's own reach and instruction are
 * written for the right index finger, so they are given here from the other
 * home key: two rows up and two keys right.
 */
import { fingerLabel, keyName } from "@/content/keyboard";
import { HOME_CODE_BY_FINGER, SIX_KEY_ALTERNATE_FINGER } from "@/content/keys";
import type { Layout } from "@/content/types";

export const SIX_CODE = "Digit6";

export interface LeftSix {
  /** The home key the finger leaves from and comes back to: "F". */
  home: string;
  /** "two rows up and two keys right from F" */
  reach: string;
  /** "6 — left index finger. Reach two rows up and two keys right from F, then come back to F." */
  instruction: string;
}

export function leftSix(layout: Layout): LeftSix {
  const home = keyName(layout, HOME_CODE_BY_FINGER[SIX_KEY_ALTERNATE_FINGER] ?? "");
  const reach = `two rows up and two keys right from ${home}`;
  const who = `${keyName(layout, SIX_CODE)} — ${fingerLabel(SIX_KEY_ALTERNATE_FINGER)}.`;
  return { home, reach, instruction: `${who} Reach ${reach}, then come back to ${home}.` };
}
