import { FINGERS_BY_SCHEME, themeById, themeVariables, type Theme } from "@/content/themes";
import { isHexColor, luminance } from "@/lib/color";
import { FONTS, SMOOTH_CARET_MS, type Settings } from "@/store/settings";

/** localStorage key holding the resolved look, read by the pre-paint boot script. */
export const BOOT_KEY = "typid.boot";

export interface BootLook {
  vars: Record<string, string>;
  scheme: "dark" | "light";
  motion: "auto" | "reduce";
}

/** The theme a settings object asks for, including a learner-made one. */
export function resolveTheme(s: Pick<Settings, "theme" | "customTheme">): Theme {
  const base = themeById(s.theme === "custom" ? "ember" : s.theme);
  if (s.theme === "custom" && s.customTheme) {
    const colors = { ...base.colors, ...s.customTheme };
    // A learner-made palette is light or dark according to its own background.
    const scheme = isHexColor(colors.bg) && luminance(colors.bg) > 0.4 ? "light" : "dark";
    return { ...base, id: "custom", name: "Custom", scheme, colors, fingers: FINGERS_BY_SCHEME[scheme] };
  }
  return base;
}

/** Everything about the look that must be on <html> before the first paint. */
export function lookFor(s: Settings): BootLook {
  const theme = resolveTheme(s);
  const font = FONTS.find((f) => f.id === s.font) ?? FONTS[0];
  return {
    vars: {
      ...themeVariables(theme),
      "--font-typing": `${font.css}, ui-monospace, "SFMono-Regular", Menlo, monospace`,
      "--typing-size": `${s.fontSize}rem`,
      "--caret-ms": `${SMOOTH_CARET_MS[s.smoothCaret]}ms`,
    },
    scheme: theme.scheme,
    motion: s.motion,
  };
}

/** Applies the look to the document and remembers it for the next page load. */
export function applyLook(s: Settings): void {
  const look = lookFor(s);
  const root = document.documentElement;
  for (const [name, value] of Object.entries(look.vars)) root.style.setProperty(name, value);
  root.dataset.scheme = look.scheme;
  root.dataset.motion = look.motion;
  try {
    localStorage.setItem(BOOT_KEY, JSON.stringify(look));
  } catch {
    // Storage full or blocked: the look still applies for this visit.
  }
}

/**
 * Runs in <head> before anything paints, so a returning learner never sees a
 * flash of the default theme. Kept tiny and dependency-free on purpose.
 */
export const BOOT_SCRIPT = `(function(){try{var l=JSON.parse(localStorage.getItem(${JSON.stringify(
  BOOT_KEY,
)})||"null");if(!l)return;var r=document.documentElement;for(var k in l.vars){if(k.slice(0,2)==="--")r.style.setProperty(k,String(l.vars[k]))}r.dataset.scheme=l.scheme==="light"?"light":"dark";r.dataset.motion=l.motion==="reduce"?"reduce":"auto"}catch(e){}})();`;
