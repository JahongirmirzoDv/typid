import type { Credit } from "./types";

/**
 * Credit for the English word lists (`src/content/words/`) and the letter-group
 * lists (`src/content/ngrams.ts`), which are built from one openly licensed file.
 * Where and when it was downloaded: `data-src/words/SOURCE.md`.
 */
export const WORD_CREDITS: Credit[] = [
  {
    what: "English word lists and letter groups",
    title:
      "Google Books n-gram frequency lists: the 10,000 most frequent English words in books published 2010–2019",
    by: "orgtre, based on the Google Books Ngram Corpus Version 3 by Google",
    // CC BY 3.0, section 4(a): the licence's address must go with every copy. The page prints this as text.
    licence: "CC BY 3.0, https://creativecommons.org/licenses/by/3.0/",
    url: "https://github.com/orgtre/google-books-ngram-frequency",
    changes:
      "Made every word lower-case. Kept only words spelled with the letters a to z. " +
      "Removed rude words, names of people, abbreviations and pieces of words. " +
      "Split the 9,854 words that were left into lists of the most common 200, 1,000 and 5,000, and one list of them all. " +
      "Counted the most common letter pairs, letter triples, word beginnings, word endings and double-letter words from the same words.",
  },
];
