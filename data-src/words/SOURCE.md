# English word frequency list

`1grams_english.csv` in this folder is the raw source of Typid's English word lists
and letter-group lists. It is saved exactly as downloaded; nothing in it has been edited.

| | |
|---|---|
| File | `1grams_english.csv` |
| Downloaded | 2026-12-26 |
| URL | https://raw.githubusercontent.com/orgtre/google-books-ngram-frequency/main/ngrams/1grams_english.csv |
| Repository | https://github.com/orgtre/google-books-ngram-frequency (branch `main`, path `ngrams/1grams_english.csv`) |
| Size | 225,089 bytes; 10,001 lines (one header line and 10,000 words) |
| Columns | `ngram` (the word), `freq` (times it occurs in the corpus), `cumshare` (running share of all words) |
| SHA-256 | `f7f63aa08f0bb2f7f654cddff3a7ced4968b27887b2c0e7cd4b4d108221e197d` |

## Licence

CC BY 3.0 (Creative Commons Attribution 3.0 Unported),
https://creativecommons.org/licenses/by/3.0/

The repository's README, read on 2026-12-26, ends with this sentence:

> The content of this repository is licensed under the [Creative Commons Attribution 3.0 Unported License](https://creativecommons.org/licenses/by/3.0/).

README checked: https://raw.githubusercontent.com/orgtre/google-books-ngram-frequency/main/README.md
(SHA-256 on that day: `fdcd80d74c24f06f9a9343e4127a69e04f2b2bf03810781140213fb671f5c9f6`).

## Attribution

"Google Books n-gram frequency lists" by orgtre,
https://github.com/orgtre/google-books-ngram-frequency, licensed under CC BY 3.0.

According to the same README, the lists are built from the Google Books Ngram Corpus
Version 3 (version identifier 20200217), made available by Google, and the provided
lists are restricted to books published in the years 2010 to 2019. This file is the
cleaned list of the 10,000 most frequent English 1-grams (single words).

The credit shown on the site's credits page is in `src/content/credits/words.ts`.

## What Typid does with it

`node scripts/build-wordlists.mjs` reads the CSV and writes:

- `src/content/words/en-200.json`, `en-1k.json`, `en-5k.json`, `en-10k.json`
- `src/content/ngrams.ts`

Changes made to the source, in order:

1. Every word is made lower-case (177 entries, such as "I", "God", "American" and "OK",
   have capital letters in the source).
2. Only words spelled with the letters a to z are kept (this drops "o'clock", "café" and "ma'am").
3. Single letters other than "a" and "i" are dropped (the source has none).
4. Words on the blocklist in the script are dropped: swear words, slurs, sexual words,
   a few subjects too heavy for a child's typing drill, names of people, abbreviations,
   pieces of words, foreign syllables, hesitation sounds and old forms such as "thou".
   132 source words are blocked.
5. Duplicates are merged, keeping the higher frequency ("OK" and "ok").

9,864 words are left. The tiers are the first 200, 1,000 and 5,000 of them by frequency;
the `10k` tier holds all 9,864.

The letter-group lists (common letter pairs and triples, word beginnings and endings,
double-letter words) are counted from those 9,864 words, each weighted by its `freq`.

## Refreshing the file

Download the CSV again from the URL above, check that the README still carries the
licence sentence, update the date and checksums here, run the script, then run
`npx vitest run src/content/words/words.test.ts src/content/ngrams.test.ts`.
The word count in `words.test.ts` and `TIER_SIZES` in `src/content/words/index.ts`
change if the number of surviving words changes.
