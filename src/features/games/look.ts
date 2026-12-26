/**
 * What a canvas needs to know about the current look: the theme colours (read
 * from the CSS variables, so all twelve themes and a learner-made one work),
 * the typing font, and whether motion should be kept calm.
 */
import { DEFAULT_THEME_ID, themeById, themeVariables } from "@/content/themes";

export interface Look {
  bg: string;
  surface: string;
  surface2: string;
  line: string;
  text: string;
  sub: string;
  main: string;
  onMain: string;
  error: string;
  success: string;
  /** Finger colours by token: "finger-1" to "finger-4" and "finger-thumb". */
  fingers: Readonly<Record<string, string>>;
  /** The typing font, as a CSS font-family value. */
  font: string;
  /** True when the learner (or their system) asked for less motion. */
  calm: boolean;
}

const FINGER_TOKENS = ["finger-1", "finger-2", "finger-3", "finger-4", "finger-thumb"] as const;

/**
 * The colours to draw with when a variable cannot be read: the default theme's
 * own, by variable name. They come from the theme and are not written out here,
 * so a change to that theme cannot leave an old colour behind.
 */
const FALLBACK: Readonly<Record<string, string>> = themeVariables(themeById(DEFAULT_THEME_ID));

/** True when motion should be reduced: the system setting, or the site's own. */
export function prefersCalm(): boolean {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.motion === "reduce") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Reads the look. `el` is an element that carries the typing font (class `font-mono`). */
export function readLook(el: Element): Look {
  const root = getComputedStyle(document.documentElement);
  const v = (name: string): string => root.getPropertyValue(name).trim() || FALLBACK[name];
  const fingers: Record<string, string> = {};
  for (const token of FINGER_TOKENS) fingers[token] = v(`--${token}`);
  return {
    bg: v("--bg"),
    surface: v("--surface"),
    surface2: v("--surface-2"),
    line: v("--line"),
    text: v("--text"),
    sub: v("--sub"),
    main: v("--main"),
    onMain: v("--on-main"),
    error: v("--error"),
    success: v("--success"),
    fingers,
    font: getComputedStyle(el).fontFamily || "monospace",
    calm: prefersCalm(),
  };
}

/**
 * Calls `onChange` when the look may have changed: the theme variables on
 * <html>, the motion setting, or the system's reduced-motion preference.
 * Returns a function that stops watching.
 */
export function watchLook(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class", "data-motion", "data-scheme"] });
  const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  media?.addEventListener?.("change", onChange);
  // A web font that arrives late changes how wide the letters are.
  const fonts = document.fonts;
  fonts?.addEventListener?.("loadingdone", onChange);
  return () => {
    observer.disconnect();
    media?.removeEventListener?.("change", onChange);
    fonts?.removeEventListener?.("loadingdone", onChange);
  };
}
