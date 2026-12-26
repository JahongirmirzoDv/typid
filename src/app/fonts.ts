import {
  Atkinson_Hyperlegible_Mono,
  Fira_Code,
  IBM_Plex_Mono,
  JetBrains_Mono,
  Lexend_Deca,
  Roboto_Mono,
  Source_Code_Pro,
} from "next/font/google";

// next/font downloads these at build time and serves them from our own files,
// so the browser never contacts Google. Only the two defaults are preloaded;
// the optional typing fonts are fetched when a learner picks them.

const lexend = Lexend_Deca({ subsets: ["latin"], variable: "--font-lexend", display: "swap" });
const robotoMono = Roboto_Mono({ subsets: ["latin"], variable: "--font-roboto-mono", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap", preload: false });
const fira = Fira_Code({ subsets: ["latin"], variable: "--font-fira", display: "swap", preload: false });
const plex = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex",
  display: "swap",
  preload: false,
});
const sourceCode = Source_Code_Pro({ subsets: ["latin"], variable: "--font-source-code", display: "swap", preload: false });
const atkinson = Atkinson_Hyperlegible_Mono({
  subsets: ["latin"],
  variable: "--font-atkinson",
  display: "swap",
  preload: false,
});

/** Class names that define every font's CSS variable; put on <html>. */
export const fontVariables = [lexend, robotoMono, jetbrains, fira, plex, sourceCode, atkinson]
  .map((f) => f.variable)
  .join(" ");
