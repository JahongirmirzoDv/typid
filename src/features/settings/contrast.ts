/**
 * The theme editor's contrast read-out: how readable a palette is, as plain
 * numbers and plain warnings. Pure.
 */
import type { ThemeColors } from "@/content/themes";
import { contrast, isHexColor } from "@/lib/color";

export interface ContrastCheck {
  id: "sub" | "text" | "onMain";
  /** What is measured, in words. */
  label: string;
  /** The WCAG contrast ratio, or null when a colour is not a hex colour. */
  ratio: number | null;
  /** The ratio to reach. */
  min: number;
  ok: boolean;
  /** What to tell the learner when it is not ok. */
  warning: string;
}

function measure(front: string, back: string): number | null {
  return isHexColor(front) && isHexColor(back) ? contrast(front, back) : null;
}

/**
 * The three pairs that decide whether a theme can be read: the letters still
 * to type (4.5, WCAG AA), the main text (7, WCAG AAA) and the text on buttons.
 */
export function contrastChecks(colors: ThemeColors): ContrastCheck[] {
  const checks: Omit<ContrastCheck, "ok">[] = [
    {
      id: "sub",
      label: "Quiet text on the background",
      ratio: measure(colors.sub, colors.bg),
      min: 4.5,
      warning: "Quiet text is hard to read on this background. Aim for 4.5 or more.",
    },
    {
      id: "text",
      label: "Text on the background",
      ratio: measure(colors.text, colors.bg),
      min: 7,
      warning: "Text is hard to read on this background. Aim for 7 or more.",
    },
    {
      id: "onMain",
      label: "Text on the accent",
      ratio: measure(colors.onMain, colors.main),
      min: 4.5,
      warning: "Text on the accent is hard to read. Aim for 4.5 or more.",
    },
  ];
  return checks.map((c) => ({ ...c, ok: c.ratio !== null && c.ratio >= c.min }));
}

/** One sentence for each pair that is too faint. Empty when the theme reads well. */
export function contrastWarnings(colors: ThemeColors): string[] {
  return contrastChecks(colors)
    .filter((c) => !c.ok)
    .map((c) => c.warning);
}

/** A ratio cut (not rounded) to one decimal, so 4.48 never shows as a passing 4.5. */
export function formatRatio(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return "–";
  return (Math.floor(ratio * 10 + 1e-9) / 10).toFixed(1);
}

/**
 * The twelve colours the editor shows: the learner's own where they are valid
 * hex colours, the base theme's everywhere else. Saved data is not trusted.
 */
export function editableColors(custom: unknown, base: ThemeColors): ThemeColors {
  const out = { ...base };
  if (!custom || typeof custom !== "object") return out;
  for (const key of Object.keys(base) as (keyof ThemeColors)[]) {
    const value = (custom as Record<string, unknown>)[key];
    if (typeof value === "string" && isHexColor(value)) out[key] = value.toLowerCase();
  }
  return out;
}
