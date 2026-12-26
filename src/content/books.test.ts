import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BOOK_SOURCES,
  buildAll,
  cleanBook,
  hasFlaggedLanguage,
  lengthGroup,
  normalise,
  paginate,
  quotesBalanced,
  removeTags,
  scorePassage,
  splitSentences,
  stripGutenberg,
} from "../../scripts/build-quotes.mjs";
import {
  BOOKS,
  FLAGGED_PAGES,
  PAGE_MAX_CHARS,
  PAGE_MIN_CHARS,
  QUOTE_LENGTH_RANGES,
  QUOTE_LENGTHS,
  bookPath,
  findBook,
  quoteLengthOf,
  type Book,
  type Quote,
} from "./books";
import quotesJson from "./quotes.json";

const QUOTES = quotesJson as Quote[];
const BOOKS_DIR = path.resolve(import.meta.dirname, "../../public/books");
const SOURCE_DIR = path.resolve(import.meta.dirname, "../../data-src/books");

function loadBook(id: string): Book {
  return JSON.parse(readFileSync(path.join(BOOKS_DIR, `${id}.json`), "utf8")) as Book;
}

const FILES = readdirSync(BOOKS_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();
const LOADED: Book[] = FILES.map((f) => loadBook(f.replace(/\.json$/, "")));

/** Printable ASCII (space to tilde) and newlines: everything a learner can type. */
const TYPEABLE = /^[\x20-\x7e\n]*$/;

/** One sentence of exactly `n` characters: n - 1 letters and a full stop. */
function sentence(n: number, letter = "a"): string {
  return letter.toUpperCase() + letter.repeat(n - 2) + ".";
}

// ---------------------------------------------------------------------------
// Build script logic
// ---------------------------------------------------------------------------

describe("stripGutenberg", () => {
  it("keeps only the text between the START and END marker lines", () => {
    const raw = [
      "The Project Gutenberg eBook of Example",
      "",
      "*** START OF THE PROJECT GUTENBERG EBOOK EXAMPLE ***",
      "",
      "Once upon a time.",
      "",
      "*** END OF THE PROJECT GUTENBERG EBOOK EXAMPLE ***",
      "",
      "Licence text that must go.",
    ].join("\r\n");
    expect(stripGutenberg(raw).trim()).toBe("Once upon a time.");
  });

  it("throws when a marker is missing, rather than keeping licence text", () => {
    expect(() => stripGutenberg("no markers here")).toThrow();
  });
});

describe("removeTags", () => {
  it("removes illustration tags, also nested ones that span lines", () => {
    const text = "Before.\n\n[Illustration:\n\nA caption\n\n[_Copyright 1894 by a publisher._]]\n\nAfter.";
    expect(removeTags(text).replace(/\n+/g, " ")).toBe("Before. After.");
  });

  it("removes picture tags and footnote markers inside a line", () => {
    expect(removeTags("[Picture: A boat] We set off {12} at dawn.")).toBe(" We set off  at dawn.");
  });

  it("keeps brackets the author wrote", () => {
    expect(removeTags("a radiant form [The moon] rose")).toBe("a radiant form [The moon] rose");
  });
});

describe("cleanBook", () => {
  const source = {
    id: "example",
    title: "Example",
    author: "A. Writer",
    year: 1900,
    died: 1920,
    gutenberg: 0,
    start: /^CHAPTER I\.$/m,
    end: /^THE END$/m,
  };
  const raw = [
    "Title: Example",
    "",
    "*** START OF THE PROJECT GUTENBERG EBOOK EXAMPLE ***",
    "",
    "EXAMPLE",
    "",
    "Contents",
    "",
    " CHAPTER I. The Storm",
    " CHAPTER II. The Calm",
    "",
    "CHAPTER I.",
    "The Storm",
    "",
    "IT was a dark and stormy night; the rain fell in torrents, and the wind",
    "howled round the house as if it meant to carry the roof clean away at",
    "last.",
    "",
    "[Illustration: The storm]",
    "",
    "\u201cCome in,\u201d she said\u2014\u201cand shut the door.\u201d",
    "",
    "    The wind it blew,",
    "    The rain it fell,",
    "",
    "       *       *       *",
    "",
    "CHAPTER II.",
    "The Calm",
    "",
    "Next morning the sun shone on the caf\u00e9.",
    "",
    "THE END",
    "",
    "A note from the transcriber.",
    "",
    "*** END OF THE PROJECT GUTENBERG EBOOK EXAMPLE ***",
    "Licence text.",
  ].join("\r\n");

  it("keeps only the story: no wrapper, contents, headings, tags, rules or back matter", () => {
    const chapters = cleanBook(raw, source);
    expect(chapters.map((chapter) => chapter.map((p) => p.text))).toEqual([
      [
        "It was a dark and stormy night; the rain fell in torrents, and the wind howled round the house as if it meant to carry the roof clean away at last.",
        '"Come in," she said - "and shut the door."',
        "The wind it blew,\nThe rain it fell,",
      ],
      ["Next morning the sun shone on the cafe."],
    ]);
  });

  it("marks verse, which keeps its line breaks", () => {
    const [first] = cleanBook(raw, source);
    expect(first.map((p) => p.verse)).toEqual([false, false, true]);
  });

  it("joins a compound word that was broken at its hyphen, and a paragraph cut in two by a picture", () => {
    const text = [
      "*** START OF THE PROJECT GUTENBERG EBOOK EXAMPLE ***",
      "CHAPTER I.",
      "",
      "He wore a what-a-wicked-world-this-is-and-how-I-wish-I-could-make-it-",
      "better expression, and went to see his",
      "",
      "[Illustration: A caption]",
      "",
      "aunt in the country.",
      "",
      "THE END",
      "*** END OF THE PROJECT GUTENBERG EBOOK EXAMPLE ***",
    ].join("\n");
    expect(cleanBook(text, source)[0].map((p) => p.text)).toEqual([
      "He wore a what-a-wicked-world-this-is-and-how-I-wish-I-could-make-it-better expression, and went to see his aunt in the country.",
    ]);
  });

  it("fails loudly when the start of the story cannot be found", () => {
    expect(() => cleanBook(raw, { ...source, start: /^PROLOGUE$/m })).toThrow();
  });
});

describe("normalise", () => {
  it("turns curly quotes into straight ones", () => {
    expect(normalise("\u201cIt\u2019s \u2018fine\u2019,\u201d she said.")).toBe("\"It's 'fine',\" she said.");
  });

  it("turns long dashes into a spaced hyphen", () => {
    expect(normalise("wait\u2014what")).toBe("wait - what");
    expect(normalise("wait--what")).toBe("wait - what");
    expect(normalise("1865\u20131898")).toBe("1865 - 1898");
  });

  it("does not leave a stray space between a dash and a quotation mark", () => {
    expect(normalise("\u201cBut\u2014\u201d he began.")).toBe("\"But -\" he began.");
    expect(normalise("\u201c\u2014and so on.\u201d")).toBe("\"- and so on.\"");
  });

  it("keeps a blanked-out name attached to its word", () => {
    expect(normalise("the ----shire militia")).toBe("the --shire militia");
    expect(normalise("a man to B---- to warn")).toBe("a man to B-- to warn");
  });

  it("spells out the ellipsis character", () => {
    expect(normalise("Well\u2026 no.")).toBe("Well... no.");
  });

  it("removes the underscores that mark italics", () => {
    expect(normalise("a _very_ good dog")).toBe("a very good dog");
  });

  it("reduces accented letters and ligatures to plain letters", () => {
    expect(normalise("caf\u00e9 na\u00efve fa\u00e7ade \u00c6sop man\u0153uvre")).toBe("cafe naive facade AEsop manoeuvre");
  });

  it("removes every other character outside printable ASCII", () => {
    expect(normalise("tea \u2605 time\u00a0now\ttoo")).toBe("tea time now too");
  });

  it("collapses whitespace and trims the ends", () => {
    expect(normalise("  one   two \n three  ")).toBe("one two three");
  });
});

describe("splitSentences", () => {
  it("splits after a full stop, question mark or exclamation mark", () => {
    expect(splitSentences("It rained. Was it cold? It was! We stayed in.")).toEqual([
      "It rained.",
      "Was it cold?",
      "It was!",
      "We stayed in.",
    ]);
  });

  it("does not split after titles and initials", () => {
    expect(splitSentences("Mr. Darcy bowed to Mrs. Bennet. Dr. J. H. Watson came in.")).toEqual([
      "Mr. Darcy bowed to Mrs. Bennet.",
      "Dr. J. H. Watson came in.",
    ]);
  });

  it("keeps a spoken line together with the words that say who spoke", () => {
    expect(splitSentences('"Who is there?" asked the Rat. "It is me!" Mole said.')).toEqual([
      '"Who is there?" asked the Rat.',
      '"It is me!" Mole said.',
    ]);
  });

  it("never splits inside quotation marks", () => {
    expect(splitSentences('"Stop. Go back. Now," he said. She went.')).toEqual([
      '"Stop. Go back. Now," he said.',
      "She went.",
    ]);
  });
});

describe("quotesBalanced", () => {
  it("accepts text whose double quotes open and close in pairs", () => {
    expect(quotesBalanced('"Yes," he said. "No," she said.')).toBe(true);
    expect(quotesBalanced("No speech here.")).toBe(true);
  });

  it("rejects text with a quote left open or closed without opening", () => {
    expect(quotesBalanced('"Yes," he said. "No')).toBe(false);
    expect(quotesBalanced('Yes," he said.')).toBe(false);
  });
});

describe("paginate", () => {
  it("cuts a long paragraph into even pages at sentence ends", () => {
    // 30 sentences of 100 characters joined by spaces. k sentences take 100k + (k - 1)
    // characters, so a page may hold 7 (706) to 12 (1211) of them. Three pages of 10
    // sentences (1009 characters each) sit closest to the 1000-character target.
    const para = Array.from({ length: 30 }, () => sentence(100)).join(" ");
    const pages = paginate([[para]]);
    expect(pages.map((p: string) => p.length)).toEqual([1009, 1009, 1009]);
    expect(pages.join(" ")).toBe(para);
  });

  it("prefers to cut between paragraphs", () => {
    // Paragraph A: 9 sentences = 908 characters. Paragraph B: 11 sentences = 1110.
    // Cutting 10 + 10 would be closer to the target, but it splits B, so A | B wins.
    const a = Array.from({ length: 9 }, () => sentence(100, "a")).join(" ");
    const b = Array.from({ length: 11 }, () => sentence(100, "b")).join(" ");
    expect(paginate([[a, b]])).toEqual([a, b]);
  });

  it("joins the paragraphs on a page with a newline", () => {
    // Two paragraphs of 4 sentences (403 characters each) fit on one page: 403 + 1 + 403 = 807.
    const a = Array.from({ length: 4 }, () => sentence(100, "a")).join(" ");
    const b = Array.from({ length: 4 }, () => sentence(100, "b")).join(" ");
    expect(paginate([[a, b]])).toEqual([`${a}\n${b}`]);
  });

  it("prefers to start a chapter on a new page", () => {
    // Chapter one: 8 sentences (807). Chapter two: 12 sentences (1211). 10 + 10 would be
    // more even but would run one chapter into the next.
    const one = Array.from({ length: 8 }, () => sentence(100, "a")).join(" ");
    const two = Array.from({ length: 12 }, () => sentence(100, "b")).join(" ");
    expect(paginate([[one], [two]])).toEqual([one, two]);
  });
});

describe("scorePassage", () => {
  const whole = { startsParagraph: true, endsParagraph: true, paragraphs: 1 };

  it("accepts a sentence that stands on its own", () => {
    expect(scorePassage("The Mole had been working very hard all the morning, spring-cleaning his little home.", whole)).not.toBeNull();
  });

  it("rejects a passage that leans on what came before", () => {
    expect(scorePassage("But the wind had dropped by then, and the garden was quiet again.", whole)).toBeNull();
    expect(scorePassage("He walked down to the river and looked at the boats for a long while.", whole)).toBeNull();
    expect(scorePassage("At this the whole party laughed until the tears ran down their faces.", whole)).toBeNull();
  });

  it("rejects a passage that does not end a sentence or has a quote left open", () => {
    expect(scorePassage("The garden was quiet and the river ran slowly past the old stone wall,", whole)).toBeNull();
    expect(scorePassage('The Rat looked up and said, "The river is the best of all places to be.', whole)).toBeNull();
  });

  it("rejects offensive language and characters that are not plain prose", () => {
    expect(scorePassage("The old sailor was damned if he would give up the ship to anyone alive.", whole)).toBeNull();
    expect(scorePassage("The sign said [closed] and the garden gate was locked for the whole winter.", whole)).toBeNull();
  });

  it("prefers a whole paragraph to a piece from the middle of one", () => {
    const text = "The Mole had been working very hard all the morning, spring-cleaning his little home.";
    const middle = { startsParagraph: false, endsParagraph: false, paragraphs: 1 };
    // +3 for starting a paragraph and +2 for ending one.
    expect(scorePassage(text, whole)! - scorePassage(text, middle)!).toBeCloseTo(5);
  });
});

describe("lengthGroup", () => {
  it("agrees with quoteLengthOf at every boundary", () => {
    for (const n of [0, 59, 60, 100, 101, 300, 301, 600, 601, 1000, 1001, 5000]) {
      expect(lengthGroup(n)).toBe(quoteLengthOf(n));
    }
  });
});

// ---------------------------------------------------------------------------
// books.ts helpers
// ---------------------------------------------------------------------------

describe("quoteLengthOf", () => {
  it("puts a character count in its group", () => {
    // short 60-100, medium 101-300, long 301-600, epic 601-1000
    expect(quoteLengthOf(59)).toBeNull();
    expect(quoteLengthOf(60)).toBe("short");
    expect(quoteLengthOf(100)).toBe("short");
    expect(quoteLengthOf(101)).toBe("medium");
    expect(quoteLengthOf(300)).toBe("medium");
    expect(quoteLengthOf(301)).toBe("long");
    expect(quoteLengthOf(600)).toBe("long");
    expect(quoteLengthOf(601)).toBe("epic");
    expect(quoteLengthOf(1000)).toBe("epic");
    expect(quoteLengthOf(1001)).toBeNull();
  });

  it("matches the published ranges", () => {
    expect(QUOTE_LENGTHS).toEqual(["short", "medium", "long", "epic"]);
    expect(QUOTE_LENGTH_RANGES).toEqual({
      short: { min: 60, max: 100 },
      medium: { min: 101, max: 300 },
      long: { min: 301, max: 600 },
      epic: { min: 601, max: 1000 },
    });
  });
});

describe("bookPath and findBook", () => {
  it("gives the address of a book's text file", () => {
    expect(bookPath("alice")).toBe("/books/alice.json");
  });

  it("finds a book by id", () => {
    expect(findBook(BOOKS[0].id)).toBe(BOOKS[0]);
    expect(findBook("no-such-book")).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Generated content
// ---------------------------------------------------------------------------

describe("books", () => {
  it("has about twelve books", () => {
    expect(BOOKS.length).toBeGreaterThanOrEqual(10);
    expect(BOOKS.length).toBeLessThanOrEqual(14);
  });

  it("lists exactly the files in public/books", () => {
    expect(BOOKS.map((b) => `${b.id}.json`).sort()).toEqual(FILES);
  });

  it("has unique ids made of lower-case letters and hyphens", () => {
    expect(new Set(BOOKS.map((b) => b.id)).size).toBe(BOOKS.length);
    for (const b of BOOKS) expect(b.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it("carries the same details as each book file", () => {
    for (const meta of BOOKS) {
      const book = loadBook(meta.id);
      expect({ id: book.id, title: book.title, author: book.author, year: book.year }).toEqual({
        id: meta.id,
        title: meta.title,
        author: meta.author,
        year: meta.year,
      });
      expect(book.pages.length).toBe(meta.pages);
      expect(book.pages.reduce((sum, p) => sum + p.length, 0)).toBe(meta.chars);
    }
  });

  it("is a real book's worth of text each", () => {
    // The shortest book chosen, A Christmas Carol, is about 28,000 words (roughly 150,000 characters).
    for (const meta of BOOKS) expect(meta.chars).toBeGreaterThan(100_000);
  });

  it("uses only printable ASCII and newlines on every page", () => {
    for (const book of LOADED) {
      book.pages.forEach((page, i) => {
        if (!TYPEABLE.test(page)) throw new Error(`${book.id} page ${i} has an untypeable character`);
      });
    }
  });

  it("keeps every page between 700 and 1300 characters", () => {
    expect([PAGE_MIN_CHARS, PAGE_MAX_CHARS]).toEqual([700, 1300]);
    for (const book of LOADED) {
      book.pages.forEach((page, i) => {
        if (page.length < PAGE_MIN_CHARS || page.length > PAGE_MAX_CHARS) {
          throw new Error(`${book.id} page ${i} is ${page.length} characters`);
        }
      });
    }
  });

  it("has tidy whitespace on every page", () => {
    for (const book of LOADED) {
      book.pages.forEach((page, i) => {
        if (page !== page.trim() || / {2}|\n\n| \n|\n /.test(page)) {
          throw new Error(`${book.id} page ${i} has untidy whitespace`);
        }
      });
    }
  });

  it("ends every page at the end of a sentence", () => {
    for (const book of LOADED) {
      book.pages.forEach((page, i) => {
        if (!/[.!?:;\-,'")\]*a-zA-Z0-9]$/.test(page)) throw new Error(`${book.id} page ${i} ends oddly`);
      });
    }
  });

  it("never mentions the source archive or its licence", () => {
    for (const book of LOADED) {
      expect(`${book.title} ${book.author}`).not.toMatch(/gutenberg/i);
      book.pages.forEach((page, i) => {
        if (/gutenberg|\be-?book\b|\be-?text\b|transcriber|\[illustration|\[picture|copyright/i.test(page)) {
          throw new Error(`${book.id} page ${i} contains source boilerplate`);
        }
      });
    }
  });

  it("lists in FLAGGED_PAGES exactly the pages with offensive language", () => {
    for (const book of LOADED) {
      const flagged = book.pages.flatMap((page, i) => (hasFlaggedLanguage(page) ? [i] : []));
      expect(FLAGGED_PAGES[book.id] ?? [], book.id).toEqual(flagged);
    }
    for (const id of Object.keys(FLAGGED_PAGES)) expect(findBook(id), id).toBeDefined();
  });

  it("has no leftover markup or headings", () => {
    for (const book of LOADED) {
      book.pages.forEach((page, i) => {
        // Square brackets stay: a few are the authors' own ("[wrote Anne]", stage directions).
        if (/[_{}<>|\\^~`=*#@]/.test(page)) throw new Error(`${book.id} page ${i} has leftover markup`);
        if (/^(CHAPTER|Chapter|STAVE|PART|BOOK|VOLUME|CONTENTS|THE END)\b[ .IVXLC0-9]*$/m.test(page)) {
          throw new Error(`${book.id} page ${i} has a heading`);
        }
      });
    }
  });
});

describe("quotes", () => {
  const byId = new Map(BOOKS.map((b) => [b.id, b]));
  const bookOf = (q: Quote) => BOOKS.find((b) => q.id.startsWith(`${b.id}-`));

  it("has about 600 passages, roughly 150 of each length", () => {
    expect(QUOTES.length).toBeGreaterThanOrEqual(560);
    expect(QUOTES.length).toBeLessThanOrEqual(640);
    for (const length of QUOTE_LENGTHS) {
      const n = QUOTES.filter((q) => q.length === length).length;
      expect(n).toBeGreaterThanOrEqual(135);
      expect(n).toBeLessThanOrEqual(165);
    }
  });

  it("has unique ids and no repeated text", () => {
    expect(new Set(QUOTES.map((q) => q.id)).size).toBe(QUOTES.length);
    expect(new Set(QUOTES.map((q) => q.text)).size).toBe(QUOTES.length);
  });

  it("has exactly the fields id, text, source, author and length", () => {
    for (const q of QUOTES) {
      expect(Object.keys(q).sort()).toEqual(["author", "id", "length", "source", "text"]);
    }
  });

  it("files every passage under the length group its character count belongs to", () => {
    for (const q of QUOTES) {
      const { min, max } = QUOTE_LENGTH_RANGES[q.length];
      expect(q.text.length).toBeGreaterThanOrEqual(min);
      expect(q.text.length).toBeLessThanOrEqual(max);
      expect(quoteLengthOf(q.text.length)).toBe(q.length);
    }
  });

  it("uses only printable ASCII and newlines", () => {
    for (const q of QUOTES) expect(q.text).toMatch(TYPEABLE);
  });

  it("has tidy whitespace", () => {
    for (const q of QUOTES) {
      expect(q.text).toBe(q.text.trim());
      expect(q.text).not.toMatch(/ {2}|\n\n| \n|\n /);
    }
  });

  it("names a book from BOOKS as its source", () => {
    for (const q of QUOTES) {
      const book = bookOf(q);
      expect(book, q.id).toBeDefined();
      expect(q.source).toBe(book!.title);
      expect(q.author).toBe(book!.author);
    }
    expect(byId.size).toBe(BOOKS.length);
  });

  it("is spread across all the books in every length group", () => {
    for (const length of QUOTE_LENGTHS) {
      for (const book of BOOKS) {
        const n = QUOTES.filter((q) => q.length === length && bookOf(q) === book).length;
        // 150 passages over 12 books is 12.5 each; allow a book to be a little short.
        expect(n, `${book.id} ${length}`).toBeGreaterThanOrEqual(8);
        expect(n, `${book.id} ${length}`).toBeLessThanOrEqual(20);
      }
    }
  });

  it("appears word for word in its book", () => {
    const flat = new Map(LOADED.map((b) => [b.id, b.pages.join(" ").replace(/\s+/g, " ")]));
    for (const q of QUOTES) {
      const text = flat.get(bookOf(q)!.id)!;
      if (!text.includes(q.text.replace(/\s+/g, " "))) throw new Error(`${q.id} is not in its book`);
    }
  });

  it("starts at the start of a sentence and ends at the end of one", () => {
    for (const q of QUOTES) {
      expect(q.text, q.id).toMatch(/^["']?[A-Z]/);
      expect(q.text, q.id).toMatch(/[.!?]["')]*$/);
    }
  });

  it("has balanced quotation marks", () => {
    for (const q of QUOTES) {
      expect((q.text.match(/"/g) ?? []).length % 2, q.id).toBe(0);
      expect(quotesBalanced(q.text), q.id).toBe(true);
    }
  });

  it("has no offensive racial language or slurs", () => {
    for (const q of QUOTES) expect(hasFlaggedLanguage(q.text), q.id).toBe(false);
  });

  it("takes nothing from a page that has offensive language", () => {
    for (const book of LOADED) {
      const flagged = (FLAGGED_PAGES[book.id] ?? []).map((i) => book.pages[i].replace(/\s+/g, " "));
      for (const q of QUOTES.filter((x) => x.id.startsWith(`${book.id}-`))) {
        // The first and last sentence of a quote are enough to place it on a page.
        const sentences = q.text.split("\n").flatMap((p) => splitSentences(p));
        for (const sentence of [sentences[0], sentences[sentences.length - 1]]) {
          if (flagged.some((page) => page.includes(sentence))) throw new Error(`${q.id} comes from a flagged page`);
        }
      }
    }
  });

  it("never mentions the source archive", () => {
    for (const q of QUOTES) expect(`${q.text} ${q.source} ${q.author}`).not.toMatch(/gutenberg/i);
  });

  it("has no leftover markup", () => {
    for (const q of QUOTES) expect(q.text, q.id).not.toMatch(/[_\[\]{}<>|\\^~`=*#@]/);
  });
});

describe("hasFlaggedLanguage", () => {
  it("leaves ordinary sentences alone", () => {
    expect(hasFlaggedLanguage("The Mole had been working very hard all the morning.")).toBe(false);
    // "Niggardly" and "snigger" only look like a slur.
    expect(hasFlaggedLanguage("He gave a niggardly tip and a little snigger.")).toBe(false);
  });

  it("flags swearing and slurs, whatever the capitals", () => {
    expect(hasFlaggedLanguage("He was Damned if he would.")).toBe(true);
    expect(hasFlaggedLanguage("They called the travellers savages.")).toBe(true);
  });
});

describe("the build", () => {
  it("lists only authors who died more than 80 years before 2026", () => {
    for (const source of BOOK_SOURCES) expect(2026 - source.died, source.id).toBeGreaterThan(80);
  });

  // Rebuilding from the raw files must reproduce the files on disk exactly. That shows the
  // build has no randomness or clock in it, and that nobody edited its output by hand.
  it("reproduces the book files and quotes.json from the raw texts", { timeout: 120_000 }, () => {
    const built = buildAll(SOURCE_DIR);
    expect(built.books.map((b) => b.id)).toEqual(BOOKS.map((b) => b.id));
    expect(built.books).toEqual(LOADED.slice().sort((a, b) => order(a.id) - order(b.id)));
    expect(built.quotes).toEqual(QUOTES);
  });
});

function order(id: string): number {
  return BOOKS.findIndex((b) => b.id === id);
}
