import { BOOK_CREDITS } from "./credits/books";
import type { Credit } from "./credits/types";
import { WORD_CREDITS } from "./credits/words";

export type { Credit } from "./credits/types";

const FONT_CREDITS: Credit[] = [
  "Roboto Mono",
  "JetBrains Mono",
  "Fira Code",
  "IBM Plex Mono",
  "Source Code Pro",
  "Atkinson Hyperlegible Mono",
  "Lexend Deca",
].map((title) => ({
  what: "Typeface",
  title,
  by: "its designers, via Google Fonts",
  licence: "SIL Open Font License 1.1",
  url: "https://fonts.google.com/",
}));

/** Every third-party source the site ships, for the credits page. */
export const CREDITS: Credit[] = [...WORD_CREDITS, ...BOOK_CREDITS, ...FONT_CREDITS];
