/**
 * Colour themes. A theme is a set of values for the CSS variables declared in
 * src/app/globals.css; applying one means setting those variables on <html>.
 * All palettes here are original to Typid.
 */

export interface ThemeColors {
  /** Page background. */
  bg: string;
  /** Raised panels: cards, the mode bar, keyboard keys. */
  surface: string;
  /** Hover and pressed states on a surface. */
  surface2: string;
  /** Borders and dividers. */
  line: string;
  /** Main text, and letters already typed correctly. */
  text: string;
  /** Quiet text, and letters still to type. Must stay readable (WCAG AA). */
  sub: string;
  /** The accent. Also small text on panels, so it needs 4.5 on surface and surface2. */
  main: string;
  /** Text drawn on top of the accent. */
  onMain: string;
  caret: string;
  /** Wrong letters and warnings. Also small text on panels, so it needs 4.5 on surface and surface2. */
  error: string;
  /** Extra letters typed past the end of a word. */
  errorExtra: string;
  /** Things that went right. Also small text on panels, so it needs 4.5 on surface and surface2. */
  success: string;
}

export interface FingerColors {
  pinky: string;
  ring: string;
  middle: string;
  index: string;
  thumb: string;
}

export interface Theme {
  id: string;
  name: string;
  scheme: "dark" | "light";
  colors: ThemeColors;
  fingers: FingerColors;
}

// Five hues spaced well apart (rose, orange, lime, cyan, violet) so neighbouring
// fingers are easy to tell apart; every finger is also named wherever it is shown.
const DARK_FINGERS: FingerColors = {
  pinky: "#e87ba0",
  ring: "#f0a35c",
  middle: "#a6d65c",
  index: "#5cc9d6",
  thumb: "#a99cf0",
};

const LIGHT_FINGERS: FingerColors = {
  pinky: "#b83a6e",
  ring: "#b45f12",
  middle: "#4f7d12",
  index: "#12788a",
  thumb: "#5b4bc4",
};

/** Finger colours that stay readable on dark and on light backgrounds. */
export const FINGERS_BY_SCHEME: Readonly<Record<"dark" | "light", FingerColors>> = { dark: DARK_FINGERS, light: LIGHT_FINGERS };

export const DEFAULT_THEME_ID = "ember";

export const THEMES: readonly Theme[] = [
  {
    id: "ember",
    name: "Ember",
    scheme: "dark",
    colors: {
      bg: "#22252a",
      surface: "#2b2f36",
      surface2: "#363b44",
      line: "#414752",
      text: "#e8e4d8",
      sub: "#939aa7",
      main: "#f5b83d",
      onMain: "#22252a",
      caret: "#f5b83d",
      error: "#f4858e",
      errorExtra: "#b0485a",
      success: "#7fd08c",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "paper",
    name: "Paper",
    scheme: "light",
    colors: {
      bg: "#f6f3ea",
      surface: "#ece7da",
      surface2: "#e0dac9",
      line: "#cfc8b4",
      text: "#2a2c31",
      sub: "#63676f",
      main: "#8f4a0c",
      onMain: "#ffffff",
      caret: "#8f4a0c",
      error: "#ae2e42",
      errorExtra: "#8f2638",
      success: "#286b3c",
    },
    fingers: LIGHT_FINGERS,
  },
  {
    id: "contrast",
    name: "High contrast",
    scheme: "dark",
    colors: {
      bg: "#000000",
      surface: "#141414",
      surface2: "#242424",
      line: "#6a6a6a",
      text: "#ffffff",
      sub: "#bdbdbd",
      main: "#ffd400",
      onMain: "#000000",
      caret: "#ffd400",
      error: "#ff7b7b",
      errorExtra: "#ffa8a8",
      success: "#6bff95",
    },
    fingers: { pinky: "#ff8fb8", ring: "#ffb061", middle: "#c8ff5c", index: "#6fe8ff", thumb: "#b9a8ff" },
  },
  {
    id: "midnight",
    name: "Midnight",
    scheme: "dark",
    colors: {
      bg: "#0f1420",
      surface: "#182033",
      surface2: "#212b44",
      line: "#2e3a59",
      text: "#dfe6f5",
      sub: "#8794b0",
      main: "#6fb1ff",
      onMain: "#0f1420",
      caret: "#6fb1ff",
      error: "#ff7a90",
      errorExtra: "#b85468",
      success: "#6fe0a8",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "forest",
    name: "Forest",
    scheme: "dark",
    colors: {
      bg: "#1b241f",
      surface: "#243029",
      surface2: "#2e3d34",
      line: "#3d5145",
      text: "#e3eadc",
      sub: "#8fa394",
      main: "#9fd66b",
      onMain: "#1b241f",
      caret: "#9fd66b",
      error: "#f3857b",
      errorExtra: "#b0524a",
      success: "#6fd6a0",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "rose",
    name: "Rose",
    scheme: "dark",
    colors: {
      bg: "#2a2228",
      surface: "#352a32",
      surface2: "#42343e",
      line: "#57444f",
      text: "#f3e6ea",
      sub: "#ab95a1",
      main: "#ff8fab",
      onMain: "#2a2228",
      caret: "#ff8fab",
      error: "#ffa94d",
      errorExtra: "#b5793a",
      success: "#8fd6a3",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "terminal",
    name: "Terminal",
    scheme: "dark",
    colors: {
      bg: "#0c0f0c",
      surface: "#141a14",
      surface2: "#1c251c",
      line: "#2c3a2c",
      text: "#c8f7c5",
      sub: "#6fa86c",
      main: "#4ef04a",
      onMain: "#0c0f0c",
      caret: "#4ef04a",
      error: "#ff6b6b",
      errorExtra: "#b84444",
      success: "#4ef04a",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "ocean",
    name: "Ocean",
    scheme: "dark",
    colors: {
      bg: "#12252b",
      surface: "#1a333b",
      surface2: "#23424c",
      line: "#315865",
      text: "#def2f2",
      sub: "#86a9ad",
      main: "#4fd6c4",
      onMain: "#12252b",
      caret: "#4fd6c4",
      error: "#ff8a7a",
      errorExtra: "#b86358",
      success: "#8be28b",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "sand",
    name: "Sand",
    scheme: "light",
    colors: {
      bg: "#efe6d5",
      surface: "#e5dac4",
      surface2: "#d9ccb1",
      line: "#c4b594",
      text: "#3b3226",
      sub: "#64594b",
      main: "#854312",
      onMain: "#ffffff",
      caret: "#854312",
      error: "#9f2b2b",
      errorExtra: "#8a2626",
      success: "#306030",
    },
    fingers: LIGHT_FINGERS,
  },
  {
    id: "slate",
    name: "Slate",
    scheme: "dark",
    colors: {
      bg: "#1e1f22",
      surface: "#27292d",
      surface2: "#313338",
      line: "#43464d",
      text: "#dcdde0",
      sub: "#8e9199",
      main: "#a9b8ff",
      onMain: "#1e1f22",
      caret: "#a9b8ff",
      error: "#f47b7b",
      errorExtra: "#b05a5a",
      success: "#86d19a",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "sunset",
    name: "Sunset",
    scheme: "dark",
    colors: {
      bg: "#2b1f2e",
      surface: "#37283b",
      surface2: "#453349",
      line: "#5a4460",
      text: "#f6e7dc",
      sub: "#b09aa8",
      main: "#ff9e64",
      onMain: "#2b1f2e",
      caret: "#ff9e64",
      error: "#ff7a8e",
      errorExtra: "#b84a5e",
      success: "#9ad88c",
    },
    fingers: DARK_FINGERS,
  },
  {
    id: "chalk",
    name: "Chalk",
    scheme: "light",
    colors: {
      bg: "#f4f6f8",
      surface: "#e8ecf0",
      surface2: "#dbe1e7",
      line: "#c3ccd6",
      text: "#1f2933",
      sub: "#566270",
      main: "#235dbc",
      onMain: "#ffffff",
      caret: "#235dbc",
      error: "#b82c39",
      errorExtra: "#92232e",
      success: "#1f7041",
    },
    fingers: LIGHT_FINGERS,
  },
];

/** The theme with this id, or the default theme when the id is unknown. */
export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME_ID)!;
}

/** The CSS variables (name -> value) that apply a theme. */
export function themeVariables(theme: Theme): Record<string, string> {
  const c = theme.colors;
  const f = theme.fingers;
  return {
    "--bg": c.bg,
    "--surface": c.surface,
    "--surface-2": c.surface2,
    "--line": c.line,
    "--text": c.text,
    "--sub": c.sub,
    "--main": c.main,
    "--on-main": c.onMain,
    "--caret": c.caret,
    "--error": c.error,
    "--error-extra": c.errorExtra,
    "--success": c.success,
    "--finger-1": f.pinky,
    "--finger-2": f.ring,
    "--finger-3": f.middle,
    "--finger-4": f.index,
    "--finger-thumb": f.thumb,
  };
}
