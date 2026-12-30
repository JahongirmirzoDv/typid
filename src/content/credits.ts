import { BOOK_CREDITS } from "./credits/books";
import type { Credit } from "./credits/types";
import { WORD_CREDITS } from "./credits/words";

export type { Credit } from "./credits/types";

/** Each typeface with the author its own font file names. The copyright lines are in `data-src/licences/fonts.txt`. */
const FONT_CREDITS: Credit[] = [
  ["Roboto Mono", "The Roboto Mono Project Authors", "https://github.com/googlefonts/robotomono"],
  ["JetBrains Mono", "The JetBrains Mono Project Authors", "https://github.com/JetBrains/JetBrainsMono"],
  ["Fira Code", "The Fira Code Project Authors", "https://github.com/tonsky/FiraCode"],
  ["IBM Plex Mono", "IBM Corp.", "https://github.com/IBM/plex"],
  ["Source Code Pro", "Adobe", "https://github.com/adobe-fonts/source-code-pro"],
  ["Atkinson Hyperlegible Mono", "The Atkinson Hyperlegible Mono Project Authors", "https://github.com/googlefonts/atkinson-hyperlegible-next-mono"],
  ["Lexend Deca", "The Lexend Project Authors", "https://github.com/googlefonts/lexend"],
].map(([title, by, url]) => ({ what: "Typeface", title, by, licence: "SIL Open Font License 1.1", url }));

/** Every third-party source the site ships, for the credits page. */
export const CREDITS: Credit[] = [...WORD_CREDITS, ...BOOK_CREDITS, ...FONT_CREDITS];
