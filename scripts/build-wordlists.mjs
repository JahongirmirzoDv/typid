#!/usr/bin/env node
/**
 * Builds Typid's English word lists and letter-group lists.
 *
 *   node scripts/build-wordlists.mjs
 *
 * Reads   data-src/words/1grams_english.csv   (where it came from: data-src/words/SOURCE.md)
 * Writes  src/content/words/en-200.json, en-1k.json, en-5k.json, en-10k.json
 *         src/content/ngrams.ts
 *
 * Plain Node with no dependencies. Every step is an exported pure function so the
 * tests (src/content/words/words.test.ts, src/content/ngrams.test.ts) can check the
 * rules on tiny hand-made inputs and confirm the committed files match a fresh build.
 * Nothing here uses the clock or random numbers: the same CSV always gives the same files.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ word: string, freq: number }} Entry A word and how often it occurs in the corpus. */
/** @typedef {"200" | "1k" | "5k" | "10k"} Tier */
/**
 * @typedef {object} Ngrams
 * @property {string[]} bigrams
 * @property {string[]} trigrams
 * @property {string[]} endings
 * @property {string[]} starts
 * @property {string[]} doubles
 */

/** The source CSV, relative to the project root. */
export const SOURCE_FILE = "data-src/words/1grams_english.csv";

/** How many words each tier asks for. A tier holds fewer when fewer words survive. */
export const TIER_LIMITS = /** @type {const} */ ({ "200": 200, "1k": 1000, "5k": 5000, "10k": 10000 });

/** Output file of each tier, relative to the project root. */
export const TIER_FILES = /** @type {const} */ ({
  "200": "src/content/words/en-200.json",
  "1k": "src/content/words/en-1k.json",
  "5k": "src/content/words/en-5k.json",
  "10k": "src/content/words/en-10k.json",
});

/** Output file of the letter-group lists, relative to the project root. */
export const NGRAMS_FILE = "src/content/ngrams.ts";

/** How many entries each letter-group list holds. */
export const NGRAM_LIMITS = /** @type {const} */ ({
  bigrams: 120,
  trigrams: 120,
  endings: 40,
  starts: 40,
  doubles: 300,
});

/**
 * Words left out of every list, by reason. The test for the lists is: would a teacher
 * put this word in front of a child as typing practice? Entries are lower-case, because
 * they are compared after lower-casing. A few words that are not in today's source are
 * listed too, so that a refreshed source file cannot bring them in.
 */
export const BLOCKED = {
  /** Swear words, including mild ones. */
  profanity: [
    "arse", "ass", "asses", "asshole", "bastard", "bastards", "bitch", "bitches", "bollocks",
    "bugger", "bullshit", "butt", "butts", "cock", "cocks", "crap", "cunt", "dammit", "damn",
    "damned", "dick", "dicks", "fuck", "fucked", "fucker", "fucking", "fucks", "goddamn", "hell",
    "motherfucker", "piss", "pissed", "prick", "pussy", "shit", "shits", "shitty", "slut", "sluts",
    "twat", "wank", "whore", "whores",
  ],
  /** Insulting names for groups of people, including dated ones. */
  slurs: [
    "chink", "coon", "cripple", "dyke", "fag", "faggot", "gook", "gypsy", "homo", "kike", "midget",
    "mulatto", "negro", "negroes", "nigga", "nigger", "niggers", "oriental", "orientals", "paki",
    "queer", "queers", "retard", "retarded", "spic", "tranny", "wop",
  ],
  /** Sexual words and sexual violence. */
  sexual: [
    "anal", "anus", "arousal", "boob", "boobs", "bosom", "breast", "breasts", "brothel", "clitoris",
    "condom", "condoms", "ejaculation", "erection", "erotic", "genital", "genitals", "horny",
    "incest", "intercourse", "lust", "lustful", "masturbation", "molest", "molestation", "naked",
    "nipple", "nipples", "nude", "nudity", "orgasm", "orgy", "penis", "porn", "pornographic",
    "pornography", "prostitute", "prostitutes", "prostitution", "rape", "raped", "rapist", "seduce",
    "seduced", "seduction", "semen", "sex", "sexed", "sexes", "sexual", "sexuality", "sexually",
    "sexy", "sperm", "tit", "tits", "vagina", "vaginal", "virgin", "virginity",
  ],
  /** Subjects too heavy for a child's typing drill. */
  upsetting: [
    "abortion", "cocaine", "corpse", "genocide", "heroin", "holocaust", "marijuana", "murderer",
    "nazi", "nazis", "slaughter", "suicidal", "suicide", "terrorism", "terrorist", "terrorists",
    "torture", "trafficking",
  ],
  /** Names of people and of religious figures: a lower-cased name is not a word. */
  names: [
    "allah", "buddha", "christ", "dan", "donna", "finn", "han", "hans", "jehovah", "jesus", "kay",
    "ken", "muhammad", "satan", "trump", "yahweh", "yang",
  ],
  /**
   * Pieces that are not words on their own: prefixes, a suffix, leftover halves of
   * contractions ("don" from "don't"), scanning mistakes ("ofthe"), and single words
   * from Latin phrases ("in vitro", "vice versa", "per capita").
   */
  fragments: [
    "ain", "anti", "aren", "bbe", "bi", "capita", "couldn", "cum", "didn", "dis", "doesn", "don",
    "ex", "hadn", "hasn", "ibid", "inter", "intra", "isn", "ll", "mater", "multi", "non", "ofthe",
    "para", "poly", "pre", "pseudo", "re", "semi", "shouldn", "socio", "supra", "tion", "trans",
    "ve", "versa", "vitro", "vivo", "wasn", "weren", "wouldn",
  ],
  /** Words and syllables from other languages. */
  foreign: [
    "chi", "da", "dat", "dem", "haar", "hu", "ist", "om", "sur", "une", "yi",
  ],
  /** Abbreviations, which are not spelled this way in lower case. */
  abbreviations: [
    "ave", "ca", "cal", "doc", "gen", "id", "max", "min", "mo", "op", "ref", "rev", "sec", "uk",
    "vols",
  ],
  /** Hesitation sounds and slang spellings. */
  casual: [
    "ay", "eh", "er", "gonna", "gotta", "ho", "uh", "um", "wanna", "ya", "yer", "yo",
  ],
  /** Old forms that look like typing mistakes today. */
  archaic: [
    "dost", "doth", "hast", "hath", "lo", "saith", "shalt", "thee", "thine", "thou", "thy", "ye",
  ],
};

/**
 * Every blocked word in one set.
 * @type {ReadonlySet<string>}
 */
export const BLOCKLIST = new Set(Object.values(BLOCKED).flat());

/**
 * The blocked words that are rude in themselves (swear words, slurs, sexual words).
 * A letter group that spells one of them is never listed as a drill, even when the
 * letters are common inside ordinary words, as "ass" is in "class".
 * @type {ReadonlySet<string>}
 */
export const RUDE_WORDS = new Set([...BLOCKED.profanity, ...BLOCKED.slurs, ...BLOCKED.sexual]);

/**
 * Parses the source CSV (columns `ngram,freq,cumshare`) into rows, in file order,
 * with the words exactly as the file spells them. Throws when the file does not
 * look like the one we expect.
 * @param {string} text
 * @returns {Entry[]}
 */
export function parseCsv(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0] !== "ngram,freq,cumshare") {
    throw new Error(`Unexpected CSV header: "${lines[0]}"`);
  }
  /** @type {Entry[]} */
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line === "") continue;
    const parts = line.split(",");
    const freq = Number(parts[1]);
    if (parts.length !== 3 || parts[0] === "" || !Number.isSafeInteger(freq) || freq <= 0) {
      throw new Error(`Unexpected CSV line ${i + 1}: "${line}"`);
    }
    rows.push({ word: parts[0], freq });
  }
  return rows;
}

/**
 * Turns source rows into the clean word list, most frequent first. In order:
 * lower-case; keep only words made of a-z; drop single letters except "a" and "i";
 * drop blocked words; where two rows give the same word, keep the higher frequency.
 * Words with equal frequency stay in the order the source lists them.
 * @param {readonly Entry[]} rows
 * @param {ReadonlySet<string>} [blocklist]
 * @returns {Entry[]}
 */
export function filterWords(rows, blocklist = BLOCKLIST) {
  /** @type {Map<string, { word: string, freq: number, order: number }>} */
  const best = new Map();
  rows.forEach((row, order) => {
    const word = row.word.toLowerCase();
    if (!/^[a-z]+$/.test(word)) return;
    if (word.length === 1 && word !== "a" && word !== "i") return;
    if (blocklist.has(word)) return;
    const seen = best.get(word);
    if (seen === undefined) best.set(word, { word, freq: row.freq, order });
    else if (row.freq > seen.freq) seen.freq = row.freq;
  });
  return [...best.values()]
    .sort((a, b) => b.freq - a.freq || a.order - b.order)
    .map(({ word, freq }) => ({ word, freq }));
}

/**
 * Cuts the frequency-ordered word list into tiers: the first 200, 1000, 5000 and
 * 10000 words. A tier that asks for more words than there are holds all of them.
 * @param {readonly string[]} words
 * @returns {Record<Tier, string[]>}
 */
export function buildTiers(words) {
  return {
    "200": words.slice(0, TIER_LIMITS["200"]),
    "1k": words.slice(0, TIER_LIMITS["1k"]),
    "5k": words.slice(0, TIER_LIMITS["5k"]),
    "10k": words.slice(0, TIER_LIMITS["10k"]),
  };
}

/**
 * Counts every group of `n` neighbouring letters inside words. Each occurrence
 * adds the word's frequency, so the totals reflect running text, not a word list.
 * @param {readonly Entry[]} entries
 * @param {number} n
 * @returns {Map<string, number>}
 */
export function countNgrams(entries, n) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const { word, freq } of entries) {
    for (let i = 0; i + n <= word.length; i++) {
      const gram = word.slice(i, i + n);
      counts.set(gram, (counts.get(gram) ?? 0) + freq);
    }
  }
  return counts;
}

/**
 * The keys of a count table, highest count first; equal counts sort a to z.
 * @param {ReadonlyMap<string, number>} counts
 * @param {number} limit
 * @returns {string[]}
 */
export function rankKeys(counts, limit) {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, limit)
    .map(([key]) => key);
}

/**
 * The `limit` most common groups of `n` letters, most common first. Groups that
 * spell a rude word are skipped.
 * @param {readonly Entry[]} entries
 * @param {number} n
 * @param {number} limit
 * @returns {string[]}
 */
export function topNgrams(entries, n, limit) {
  const counts = countNgrams(entries, n);
  for (const gram of counts.keys()) {
    if (RUDE_WORDS.has(gram)) counts.delete(gram);
  }
  return rankKeys(counts, limit);
}

/**
 * The `limit` most common word endings (`kind` "end") or beginnings ("start") of
 * 2 to 4 letters, most common first, weighted by word frequency.
 *
 * - Only words of five letters or more count, and the rest of the word must be at
 *   least two letters long, so "that" does not make "at" an ending.
 * - A group must appear in at least `minWords` different words, so one very common
 *   word ("would") cannot make an ending by itself.
 * - A group is left out when a single group one letter longer carries at least the
 *   `dominance` share of its weight: "ng" is nearly always "ing", so only "ing" is listed.
 * - A group that spells a rude word is never considered.
 *
 * @param {readonly Entry[]} entries
 * @param {"start" | "end"} kind
 * @param {number} limit
 * @param {{ minWords?: number, dominance?: number }} [options]
 * @returns {string[]}
 */
export function topAffixes(entries, kind, limit, options = {}) {
  const { minWords = 10, dominance = 0.8 } = options;
  /** @type {Map<string, number>} */
  const weight = new Map();
  /** @type {Map<string, number>} */
  const wordCount = new Map();
  for (const { word, freq } of entries) {
    if (word.length < 5) continue;
    for (let n = 2; n <= 4 && n + 2 <= word.length; n++) {
      const affix = kind === "end" ? word.slice(-n) : word.slice(0, n);
      weight.set(affix, (weight.get(affix) ?? 0) + freq);
      wordCount.set(affix, (wordCount.get(affix) ?? 0) + 1);
    }
  }

  /** @type {Map<string, number>} */
  const candidates = new Map();
  for (const [affix, total] of weight) {
    if (RUDE_WORDS.has(affix)) continue;
    if ((wordCount.get(affix) ?? 0) >= minWords) candidates.set(affix, total);
  }

  /** @type {Map<string, number>} */
  const kept = new Map();
  for (const [affix, total] of candidates) {
    let covered = false;
    for (const [longer, longerTotal] of candidates) {
      if (longer.length !== affix.length + 1) continue;
      const extends_ = kind === "end" ? longer.endsWith(affix) : longer.startsWith(affix);
      if (extends_ && longerTotal >= dominance * total) {
        covered = true;
        break;
      }
    }
    if (!covered) kept.set(affix, total);
  }
  return rankKeys(kept, limit);
}

/**
 * Words that have the same letter twice in a row ("all", "letter"), in the order
 * given, up to `limit`.
 * @param {readonly string[]} words
 * @param {number} limit
 * @returns {string[]}
 */
export function doubledWords(words, limit) {
  return words.filter((word) => /([a-z])\1/.test(word)).slice(0, limit);
}

/**
 * Builds every letter-group list. Counts use all clean words weighted by frequency;
 * the double-letter words come from the 5k tier.
 * @param {readonly Entry[]} entries
 * @param {readonly string[]} words5k
 * @returns {Ngrams}
 */
export function buildNgrams(entries, words5k) {
  return {
    bigrams: topNgrams(entries, 2, NGRAM_LIMITS.bigrams),
    trigrams: topNgrams(entries, 3, NGRAM_LIMITS.trigrams),
    endings: topAffixes(entries, "end", NGRAM_LIMITS.endings),
    starts: topAffixes(entries, "start", NGRAM_LIMITS.starts),
    doubles: doubledWords(words5k, NGRAM_LIMITS.doubles),
  };
}

/**
 * Lays quoted items out in indented lines no wider than `width`.
 * @param {readonly string[]} items
 * @param {boolean} trailingComma
 * @param {number} [width]
 * @returns {string}
 */
function wrapItems(items, trailingComma, width = 100) {
  const indent = "  ";
  /** @type {string[]} */
  const lines = [];
  let line = "";
  items.forEach((item, i) => {
    const last = i === items.length - 1;
    const piece = JSON.stringify(item) + (last && !trailingComma ? "" : ",");
    if (line !== "" && indent.length + line.length + 1 + piece.length > width) {
      lines.push(indent + line);
      line = "";
    }
    line += (line === "" ? "" : " ") + piece;
  });
  if (line !== "") lines.push(indent + line);
  return lines.join("\n");
}

/**
 * The text of a tier's JSON file: a plain array of strings in frequency order.
 * @param {readonly string[]} words
 * @returns {string}
 */
export function renderWordsJson(words) {
  return `[\n${wrapItems(words, false)}\n]\n`;
}

/**
 * The text of `src/content/ngrams.ts`.
 * @param {Ngrams} ngrams
 * @returns {string}
 */
export function renderNgramsModule(ngrams) {
  /**
   * @param {string} doc
   * @param {string} name
   * @param {readonly string[]} items
   */
  const constant = (doc, name, items) =>
    `/** ${doc} */\nexport const ${name}: readonly string[] = [\n${wrapItems(items, true)}\n];\n`;

  return [
    `/**
 * GENERATED FILE. Do not edit by hand: change scripts/build-wordlists.mjs and run
 * \`node scripts/build-wordlists.mjs\`.
 *
 * Letter groups for building-block drills, counted from the clean English word
 * list in ${SOURCE_FILE} with every word weighted by how often
 * it occurs in books. Source and licence (CC BY 3.0): data-src/words/SOURCE.md.
 * Every entry is lower-case a-z; every list is ordered most common first.
 */
`,
    constant(
      `The ${NGRAM_LIMITS.bigrams} most common pairs of neighbouring letters inside words ("th", "he", "in").`,
      "BIGRAMS",
      ngrams.bigrams,
    ),
    constant(
      `The ${NGRAM_LIMITS.trigrams} most common groups of three neighbouring letters inside words ("the", "and", "ing").`,
      "TRIGRAMS",
      ngrams.trigrams,
    ),
    constant(
      `The ${NGRAM_LIMITS.endings} most common word endings of 2 to 4 letters ("ed", "ing", "tion"), from words of five letters or more.`,
      "ENDINGS",
      ngrams.endings,
    ),
    constant(
      `The ${NGRAM_LIMITS.starts} most common word beginnings of 2 to 4 letters ("th", "re", "con"), from words of five letters or more.`,
      "STARTS",
      ngrams.starts,
    ),
    constant(
      `The ${ngrams.doubles.length} most common words with a doubled letter ("all", "see", "little"), taken from the 5k word tier.`,
      "DOUBLES",
      ngrams.doubles,
    ),
  ].join("\n");
}

/**
 * Runs the whole build in memory: from the CSV text to the content of every output
 * file (keyed by path relative to the project root). Writes nothing.
 * @param {string} csvText
 * @returns {{ entries: Entry[], tiers: Record<Tier, string[]>, ngrams: Ngrams, files: Record<string, string> }}
 */
export function buildAll(csvText) {
  const entries = filterWords(parseCsv(csvText));
  const tiers = buildTiers(entries.map((entry) => entry.word));
  const ngrams = buildNgrams(entries, tiers["5k"]);
  /** @type {Record<string, string>} */
  const files = { [NGRAMS_FILE]: renderNgramsModule(ngrams) };
  for (const tier of /** @type {Tier[]} */ (Object.keys(TIER_FILES))) {
    files[TIER_FILES[tier]] = renderWordsJson(tiers[tier]);
  }
  return { entries, tiers, ngrams, files };
}

/** Reads the source file, writes the output files and prints a short summary. */
function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const csvText = readFileSync(path.join(root, SOURCE_FILE), "utf8");
  const rows = parseCsv(csvText);
  const { entries, tiers, files } = buildAll(csvText);

  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  const blockedFound = [...new Set(rows.map((row) => row.word.toLowerCase()))].filter((word) =>
    BLOCKLIST.has(word),
  );
  console.log(`Read ${rows.length} rows from ${SOURCE_FILE}`);
  console.log(`Kept ${entries.length} words; blocked ${blockedFound.length}: ${blockedFound.join(" ")}`);
  for (const tier of /** @type {Tier[]} */ (Object.keys(TIER_FILES))) {
    console.log(`  ${TIER_FILES[tier]}: ${tiers[tier].length} words`);
  }
  console.log(`  ${NGRAMS_FILE}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
