# What the MIT licence covers, and what it does not

The MIT licence in [`LICENSE`](LICENSE) covers what was written and drawn for Typid: the code, the
lessons, guides, sentences, code snippets, themes, drawings and the Typid icon.

It does not cover the files below. They keep their own terms.

| Files | What they are | Terms |
|---|---|---|
| `data-src/words/1grams_english.csv` | "Google Books n-gram frequency lists" by orgtre, https://github.com/orgtre/google-books-ngram-frequency, based on the Google Books Ngram Corpus Version 3 by Google. Unchanged. | CC BY 3.0, https://creativecommons.org/licenses/by/3.0/ |
| `src/content/words/*.json`, `src/content/ngrams.ts` | Made from that list: put in lower case, filtered, split and counted. `data-src/words/SOURCE.md` names every change. | CC BY 3.0. If you pass them on, keep this credit and say what you changed. |
| `data-src/books/pg*.txt` | Twelve books exactly as downloaded from Project Gutenberg. | The Project Gutenberg License at the end of each file. Keep it in the file. Do not charge for the file, except as that licence allows. "Project Gutenberg" is a registered trademark. |
| `public/books/*.json`, `src/content/quotes.json` | The authors' own words from those books, without the Project Gutenberg name, header and licence. | Public domain in the United States. We claim no rights in them. Elsewhere, look at the law of your country. |
| `data-src/licences/*.txt`, `public/third-party-licences.txt` | Licence texts of other people's software and typefaces. | Their own. |

The typefaces, the icons and the npm packages are not in this repository. They come in when you
install and build, under their own licences. `public/third-party-licences.txt` holds the texts for
everything the built site passes on to its visitors.

## Thanks

- The Workman keyboard layout is by OJ Bucao, https://workmanlayout.org.
- The consistency score uses the same formula as Monkeytype, so that the numbers can be compared.

Monkeytype, Keybr, Vim, Google, Project Gutenberg and other names belong to their owners. Typid is
not connected with them.
