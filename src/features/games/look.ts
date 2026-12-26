/**
 * What a canvas needs to know about the current look: the theme colours (read
 * from the CSS variables, so all twelve themes and a learner-made one work),
 * the typing font, and whether motion should be kept calm.
 */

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

/** True when motion should be reduced: the system setting, or the site's own. */
export function prefersCalm(): boolean {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.motion === "reduce") return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Reads the look. `el` is an element that carries the typing font (class `font-mono`). */
export function readLook(el: Element): Look {
  const root = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => root.getPropertyValue(name).trim() || fallback;
  const fingers: Record<string, string> = {};
  for (const token of FINGER_TOKENS) fingers[token] = v(`--${token}`, "#888888");
  return {
    bg: v("--bg", "#222222"),
    surface: v("--surface", "#2b2b2b"),
    surface2: v("--surface-2", "#363636"),
    line: v("--line", "#444444"),
    text: v("--text", "#eeeeee"),
    sub: v("--sub", "#999999"),
    main: v("--main", "#f5b83d"),
    onMain: v("--on-main", "#222222"),
    error: v("--error", "#f26d78"),
    success: v("--success", "#7fd08c"),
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
