/**
 * GENERATED FILE. Do not edit by hand: change scripts/build-wordlists.mjs and run
 * `node scripts/build-wordlists.mjs`.
 *
 * Letter groups for building-block drills, counted from the clean English word
 * list in data-src/words/1grams_english.csv with every word weighted by how often
 * it occurs in books. Source and licence (CC BY 3.0): data-src/words/SOURCE.md.
 * Every entry is lower-case a-z; every list is ordered most common first.
 */

/** The 120 most common pairs of neighbouring letters inside words ("th", "he", "in"). */
export const BIGRAMS: readonly string[] = [
  "th", "he", "in", "an", "er", "re", "on", "at", "nd", "en", "ti", "or", "es", "ed", "to", "it",
  "of", "te", "ou", "is", "al", "ha", "ng", "nt", "st", "ar", "se", "as", "ve", "me", "hi", "io",
  "le", "ea", "co", "ro", "de", "ne", "ce", "ri", "ic", "be", "li", "ra", "ll", "om", "ur", "no",
  "si", "fo", "ch", "ca", "ot", "el", "ma", "ho", "ta", "wa", "ec", "di", "ac", "ct", "ns", "pe",
  "ut", "pr", "la", "us", "ee", "wi", "wh", "et", "ly", "il", "so", "we", "lo", "ow", "ad", "tr",
  "nc", "ss", "sh", "ge", "rs", "em", "un", "ie", "ul", "im", "ai", "id", "po", "mo", "rt", "ol",
  "ts", "ir", "na", "pa", "ld", "ni", "su", "fi", "iv", "ev", "gh", "pl", "yo", "mi", "ig", "wo",
  "ke", "oo", "os", "ay", "vi", "fe", "ci", "am",
];

/** The 120 most common groups of three neighbouring letters inside words ("the", "and", "ing"). */
export const TRIGRAMS: readonly string[] = [
  "the", "and", "ing", "ion", "tio", "ent", "her", "for", "hat", "tha", "ati", "his", "ere", "ter",
  "not", "ate", "thi", "ith", "ver", "all", "wit", "con", "you", "res", "was", "are", "nce", "ons",
  "pro", "men", "eve", "ers", "rea", "ted", "ive", "ect", "com", "ess", "int", "ear", "cti", "our",
  "sta", "out", "ome", "one", "per", "she", "ica", "ght", "est", "ain", "ave", "igh", "oul", "rom",
  "ove", "iti", "ide", "uld", "hin", "fro", "nte", "oth", "act", "der", "ure", "oun", "ore", "tin",
  "but", "cal", "hav", "man", "tra", "ill", "rat", "ity", "tur", "ist", "use", "und", "str", "pre",
  "hou", "art", "han", "ine", "hen", "nal", "wer", "had", "enc", "red", "tic", "can", "par", "cou",
  "whe", "ant", "ble", "whi", "ugh", "een", "sti", "nti", "tho", "ind", "ort", "ies", "ste", "wor",
  "rou", "ces", "sed", "age", "ese", "eat", "eas", "ple",
];

/** The 40 most common word endings of 2 to 4 letters ("ed", "ing", "tion"), from words of five letters or more. */
export const ENDINGS: readonly string[] = [
  "ed", "ing", "er", "es", "al", "tion", "nt", "ly", "re", "ce", "le", "ent", "se", "ts", "ted",
  "ns", "rs", "ld", "ty", "ry", "her", "nce", "en", "ter", "ch", "te", "st", "ve", "nd", "ment",
  "ions", "ity", "ght", "ers", "ss", "ge", "ere", "ic", "ies", "ds",
];

/** The 40 most common word beginnings of 2 to 4 letters ("th", "re", "con"), from words of five letters or more. */
export const STARTS: readonly string[] = [
  "co", "re", "th", "pr", "in", "st", "be", "the", "de", "con", "pro", "wh", "se", "wo", "di", "ch",
  "ex", "com", "ma", "po", "su", "pa", "mo", "fi", "pe", "sh", "tr", "fo", "so", "me", "whi", "ca",
  "ac", "li", "sta", "un", "cou", "en", "gr", "si",
];

/** The 300 most common words with a doubled letter ("all", "see", "little"), taken from the 5k word tier. */
export const DOUBLES: readonly string[] = [
  "all", "will", "been", "see", "well", "between", "good", "still", "too", "little", "off", "three",
  "need", "different", "look", "small", "process", "took", "called", "looked", "room", "following",
  "less", "better", "school", "press", "book", "business", "tell", "really", "shall", "seen",
  "possible", "door", "across", "feel", "support", "keep", "common", "full", "free", "looking",
  "food", "effect", "call", "approach", "community", "seemed", "matter", "class", "needed",
  "according", "especially", "blood", "office", "soon", "finally", "effects", "current", "usually",
  "needs", "necessary", "attention", "cell", "associated", "feet", "account", "getting", "issues",
  "stood", "actually", "deep", "seems", "middle", "indeed", "cells", "difficult", "followed",
  "written", "addition", "access", "poor", "feeling", "street", "books", "pressure", "application",
  "loss", "wall", "meet", "happened", "effective", "issue", "added", "follow", "green",
  "expression", "generally", "floor", "seem", "difference", "beginning", "week", "cross",
  "additional", "letter", "processes", "pulled", "meeting", "fall", "passed", "allow",
  "appropriate", "communication", "college", "immediately", "applied", "add", "happy", "mass",
  "discussion", "running", "million", "association", "stopped", "degree", "success", "suddenly",
  "offer", "sleep", "staff", "appear", "assessment", "allowed", "weeks", "miss", "carried",
  "address", "differences", "planning", "appeared", "discussed", "fell", "skills", "professional",
  "glass", "stress", "committee", "commission", "agreement", "opportunity", "tree", "nodded",
  "freedom", "manner", "sitting", "pretty", "appears", "looks", "filled", "fully", "schools",
  "sorry", "offered", "setting", "hall", "follows", "effort", "occur", "seeing", "understood",
  "message", "pass", "suggested", "unless", "shook", "supply", "marriage", "successful", "happen",
  "attack", "speech", "efforts", "arrived", "speed", "attempt", "pattern", "summer", "foot",
  "choose", "essential", "overall", "apply", "collection", "killed", "applications", "trees",
  "married", "bottom", "parallel", "latter", "agreed", "bill", "upper", "progress", "letters",
  "eventually", "correct", "connection", "communities", "goods", "battle", "officer", "suggest",
  "patterns", "command", "carry", "challenge", "employees", "feelings", "tools", "approaches",
  "affect", "allows", "kill", "suggests", "telling", "impossible", "annual", "expressed",
  "possibility", "hill", "village", "dinner", "coffee", "typically", "occurs", "smaller", "career",
  "accept", "commercial", "walls", "accepted", "opportunities", "official", "suppose", "wood",
  "keeping", "supposed", "matters", "processing", "mission", "calls", "carefully", "referred",
  "discuss", "connected", "error", "officers", "guess", "dropped", "affected", "challenges",
  "engineering", "sufficient", "opposite", "intelligence", "screen", "sweet", "seek", "accounts",
  "tissue", "appearance", "tool", "narrative", "stepped", "classes", "supported", "assume",
  "occurred", "specifically", "controlled", "possibly", "professor", "greek", "apparently", "ball",
  "assistance", "afternoon", "willing", "offers", "nevertheless", "queen", "russian", "inner",
  "dress", "affairs", "worry", "agree", "assumed",
];
