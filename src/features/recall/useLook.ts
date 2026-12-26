"use client";

import { getLayout } from "@/content/layouts";
import type { Layout } from "@/content/types";
import { useHydrated } from "@/lib/useHydrated";
import { useSettings } from "@/store/settings";
import type { SixFinger } from "./keyset";

function isApple(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac|iphone|ipad|ipod/i.test(nav.userAgentData?.platform || nav.platform || "");
}

/** The learner's keyboard as the pictures should draw it. */
export interface Look {
  layout: Layout;
  shape: "ansi" | "iso";
  legends: "mac" | "pc";
  /** Which index finger types 6. */
  six: SixFinger;
}

/**
 * Keyboard settings for the recall pictures. "Auto" legends follow the device
 * once the page has hydrated; before that the PC legends are used, to match
 * the prerendered page.
 */
export function useLook(): Look {
  const hydrated = useHydrated();
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legends = useSettings((s) => s.legends);
  const six = useSettings((s) => s.sixFinger);
  return {
    // A saved layout this version does not know falls back to QWERTY.
    layout: getLayout(layoutId) ?? getLayout("qwerty"),
    shape,
    legends: legends === "auto" ? (hydrated && isApple() ? "mac" : "pc") : legends,
    six,
  };
}
