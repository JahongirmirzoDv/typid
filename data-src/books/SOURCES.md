# Book sources

Raw texts for quote typing and book typing. Every file here is exactly as downloaded from
Project Gutenberg on 2026-12-26, one request at a time. `scripts/build-quotes.mjs` reads them and
writes `public/books/*.json`, `src/content/books.ts`, `src/content/quotes.json` and
`src/content/credits/books.ts`.

All twelve books were written in English (none is a translation) by authors who died more than
80 years before the download date. The works are in the public domain in the United States. The
`pg*.txt` files carry the Project Gutenberg name and are passed on under the Project Gutenberg License
at the end of each file; see `NOTICE.md`.

| File | Title | Author | Died | First published | Gutenberg id | URL |
|---|---|---|---|---|---|---|
| `pg11.txt` | Alice's Adventures in Wonderland | Lewis Carroll | 1898 | 1865 | 11 | https://www.gutenberg.org/cache/epub/11/pg11.txt |
| `pg1342.txt` | Pride and Prejudice | Jane Austen | 1817 | 1813 | 1342 | https://www.gutenberg.org/cache/epub/1342/pg1342.txt |
| `pg1661.txt` | The Adventures of Sherlock Holmes | Arthur Conan Doyle | 1930 | 1892 | 1661 | https://www.gutenberg.org/cache/epub/1661/pg1661.txt |
| `pg120.txt` | Treasure Island | Robert Louis Stevenson | 1894 | 1883 | 120 | https://www.gutenberg.org/cache/epub/120/pg120.txt |
| `pg46.txt` | A Christmas Carol | Charles Dickens | 1870 | 1843 | 46 | https://www.gutenberg.org/cache/epub/46/pg46.txt |
| `pg55.txt` | The Wonderful Wizard of Oz | L. Frank Baum | 1919 | 1900 | 55 | https://www.gutenberg.org/cache/epub/55/pg55.txt |
| `pg84.txt` | Frankenstein | Mary Shelley | 1851 | 1818 | 84 | https://www.gutenberg.org/cache/epub/84/pg84.txt |
| `pg289.txt` | The Wind in the Willows | Kenneth Grahame | 1932 | 1908 | 289 | https://www.gutenberg.org/cache/epub/289/pg289.txt |
| `pg45.txt` | Anne of Green Gables | L. M. Montgomery | 1942 | 1908 | 45 | https://www.gutenberg.org/cache/epub/45/pg45.txt |
| `pg113.txt` | The Secret Garden | Frances Hodgson Burnett | 1924 | 1911 | 113 | https://www.gutenberg.org/cache/epub/113/pg113.txt |
| `pg308.txt` | Three Men in a Boat | Jerome K. Jerome | 1927 | 1889 | 308 | https://www.gutenberg.org/cache/epub/308/pg308.txt |
| `pg215.txt` | The Call of the Wild | Jack London | 1916 | 1903 | 215 | https://www.gutenberg.org/cache/epub/215/pg215.txt |

Date downloaded: 2026-12-26 (all files).

## What the build removes

The site ships only the authors' prose. The build strips the Project Gutenberg header, licence
and name (everything outside the `*** START OF` / `*** END OF` lines), title pages, contents,
prefaces, illustration and picture tags, transcriber and layout notes, footnotes, chapter
headings and chapter summaries. Parts by other hands go too:

- `pg1342.txt` is the 1894 illustrated edition. George Saintsbury's preface, the list of
  illustrations and every caption are dropped; only Jane Austen's text is kept.
- `pg215.txt` opens with four lines of a poem by another writer, which are dropped.
- `pg11.txt` has two bracketed "later editions continued as follows" notes, which are dropped.

Poems and songs the authors quoted inside the story (for example in `pg84.txt` and `pg289.txt`)
are part of the books and stay.

## Considered and left out

- *The Time Machine* (H. G. Wells, died August 1946): only just past 80 years on the download
  date, and copyright terms run to the end of the calendar year, so it waits.
- *The Adventures of Tom Sawyer* (Mark Twain, died 1910): racial slurs recur through the whole
  book (one is part of a main character's name), which does not suit a typing school for children.

Neither file was downloaded.

## SHA-256 of the files as downloaded

```
01b38ea4c710a84b...  pg11.txt    174311 bytes
40709a2894f0816a...  pg113.txt   475315 bytes
5bc08275eacea864...  pg120.txt   399873 bytes
db9ada266958b187...  pg1342.txt  772479 bytes
922e2a12ccb43a4c...  pg1661.txt  607606 bytes
30f569c5671bba7b...  pg215.txt   199757 bytes
98f6b6cda2008785...  pg289.txt   358358 bytes
96f8a59418b81354...  pg308.txt   394007 bytes
89a5e9fb2e0bb445...  pg45.txt    606693 bytes
8c36b93723d45498...  pg46.txt    182250 bytes
969bffab7740d4d8...  pg55.txt    237232 bytes
2b97b7f8aad50864...  pg84.txt    448885 bytes
```

(First 16 hex digits shown; run `shasum -a 256 pg*.txt` to check.)
