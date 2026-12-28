/**
 * What stands on each practice page besides the exercise: its title in the
 * browser tab and in search engines, and a few sentences under the exercise on
 * who it is for and how to use it. Plain data, so the prerendered page has it.
 */

export interface ModePage {
  title: string;
  /** Two or three sentences, true of this mode and no other. */
  text: string;
}

export const MODE_PAGES: Readonly<Record<string, ModePage>> = {
  // ------------------------------------------------------------------ speed
  sprint: {
    title: "Word sprints: short typing speed drills",
    text: "Sprints are for days when you have one minute, or when your speed has not moved for a while. The words are from the 200 most common ones, so you can think about pace and not about spelling. Do three or four in a row, and rest your hands between them.",
  },
  "top-words": {
    title: "Typing practice with the most common words",
    text: "A few hundred words make up most of what anybody writes, and knowing them well makes everything else faster. Start with the 200 list. When it feels easy, move on to 1k, 5k and 10k, where the words get longer and rarer.",
  },
  bursts: {
    title: "Ten-word bursts: typing speed practice",
    text: "This one is for people who type steadily but never let go. Push hard for ten words, then stop and breathe before you press Enter for the next ten. The result shows your best burst: that speed is already in your fingers.",
  },
  race: {
    title: "Race your best typing speed",
    text: "Racing yourself is good practice once your speed is steady and you want a goal. The first run sets the pace, and from then on a bar shows how fast you were. Your best is kept for each length, so 25 words are never set against 100.",
  },

  // --------------------------------------------------------------- accuracy
  "zero-mistake": {
    title: "Zero mistakes: typing accuracy practice",
    text: "Use this when you type fast and spend the time you win on fixing. One wrong key ends the run, so go only as fast as you can be sure. Start with 25 words, and move up when you finish them more often than not.",
  },
  "must-correct": {
    title: "Typing practice that waits for the right key",
    text: "This is for learners who press a wrong key and hurry on. Here the text waits: a wrong key does nothing, and only the right one takes you further. When it stops you, find the key with your finger, not with your eyes.",
  },
  "slow-steady": {
    title: "Slow and steady typing practice",
    text: "Good for a tired day, for the start of a session, and for anyone whose typing comes in jumps. Once you have a few results, the bar goes a little slower than you usually type. Stay beside it instead of running ahead, and keep an even beat.",
  },
  blind: {
    title: "Blind typing practice: mistakes stay hidden",
    text: "If you stop at every red letter, try this. Nothing is marked while you type, so there is nothing to look back at. Trust your fingers to the end, then see in the result where the mistakes were.",
  },

  // ------------------------------------------------------------- weak spots
  "missed-words": {
    title: "Typing practice for the words you get wrong",
    text: "Everyone has words that go wrong again and again, and this page collects yours. The list fills up by itself while you take tests and practise. Come back every few days: a word you type right all three times moves down the list, and in the end it leaves it.",
  },
  "slow-pairs": {
    title: "Typing practice for your slowest letter pairs",
    text: "Typing is often slow between two keys, not on one of them. This drill finds the pairs that take you longest and puts them alone and then into words. It needs some tests or practice first, so that it has something to measure.",
  },
  "pick-key": {
    title: "Typing practice for the keys you choose",
    text: "This is for one stubborn key, or two that you mix up, such as B and N. Pick them on the small keyboard and every word will have at least one of them. A few minutes on one key work better than an hour on all of them.",
  },
  finger: {
    title: "Typing practice for one finger",
    text: "Most people have a finger that lags behind, often a pinky or a ring finger. Choose it, and you type its keys first alone and then in words that use it a lot. Keep the other fingers resting on the home row while it works.",
  },
  row: {
    title: "Home row, top row and bottom row typing",
    text: "Choose a row when one part of the keyboard still feels unsure. You type its keys in small groups first, then words, or numbers on the number row. Come back to the home row after every reach, whichever row you picked.",
  },

  // -------------------------------------------------------- building blocks
  "known-keys": {
    title: "Typing practice with only the keys you know",
    text: "This page is for learners who are still in the course. It uses only keys you have learned, so nothing in it is new to you. Type a round before you start the next lesson, and the new keys will have a firm place to land.",
  },
  bigrams: {
    title: "Common letter pairs: typing practice",
    text: "Letters like T and H come together so often that they should feel like one move. This drill gives you the most common pairs, each twice and then inside words. It helps most when you know every key and want your typing to flow.",
  },
  trigrams: {
    title: "Letter triples and word endings: typing practice",
    text: "Once the pairs feel easy, go on with groups of three letters, and with endings such as -ing and -tion. Try to press a whole group as one roll of the fingers. If you want only one of the two, choose Triples or Endings above the text.",
  },
  doubles: {
    title: "Double letters: typing practice",
    text: "Words like little and coffee trip people up, because the second press comes too soon or not at all. This drill is a list of such words. Let the key come up fully before you press it again, and keep the beat even.",
  },
  "one-hand": {
    title: "Left-hand and right-hand words: typing practice",
    text: "Some words are typed by one hand alone, and that hand gets tired and slow. Choose Left or Right to train the weaker one, or Taking turns for words where your hands go back and forth. This is practice for two-handed typists, not a way to type with one hand.",
  },
  capitals: {
    title: "Capital letters: typing practice",
    text: "This is for you if you use Caps Lock, or always the same Shift key. Hold Shift with one hand and press the letter with the other. The page tells you when you used the wrong Shift, first in single words and then in sentences.",
  },
  punctuation: {
    title: "Punctuation: typing practice",
    text: "Many people type letters well and slow down at every comma. Start with Sentences, where the marks stand where you expect them. Then try Random words, where they turn up anywhere.",
  },
  numbers: {
    title: "Number row: typing practice",
    text: "For anyone who still looks down when a date or a price comes up. Choose one kind, such as Times, until it feels easy, then go back to Mix. For long lists of numbers the number pad is usually faster, and it has a page of its own.",
  },
  symbols: {
    title: "Symbols: typing practice",
    text: "The signs around the edge of the keyboard are the last ones people learn, and an address does not forgive a slip. Choose Emails or Web addresses if you write those at work. Choose Brackets before you go on to typing code.",
  },
  numpad: {
    title: "Number pad typing practice",
    text: "This page is for work with figures: bills, tables, stock lists. You need a keyboard with a number pad. Rest your middle finger on 5, which has a small bump, press Enter after each entry with your pinky, and look at the screen, not at your hand.",
  },

  // -------------------------------------------------------------- real text
  quotes: {
    title: "Quotes from classic books: typing practice",
    text: "Quotes are a good step from single words to real writing, with capitals, commas and long sentences. Start with Short, which is a sentence or two. If a passage goes badly, type the same one again before you ask for a new one.",
  },
  books: {
    title: "Type a classic book, page by page",
    text: "This is for people who get bored by drills and want a story instead. Pick a book and type one page a day. Your place is kept, so you can stop after any page and go on tomorrow.",
  },
  "own-text": {
    title: "Typing practice with your own text",
    text: "Use this when you want to practise what you really have to type: a speech, study notes, words from your job. Paste the text or load a .txt file. It is kept for next time, so do not paste anything secret on a computer you share.",
  },
  "your-words": {
    title: "Your own words: typing practice without copying",
    text: "Many people type well when they copy and fall back into old habits when they write. This page is for that step: read the task, think for a moment, then write. Do one or two before you answer real messages, and keep to the right fingers even when it feels slow.",
  },
  code: {
    title: "Code typing practice in ten languages",
    text: "Code is full of brackets and signs that hardly ever stand in normal text. This page is for people who write programs, or are learning to. Choose your language, press Enter at the end of each line, and let the page add the spaces at the start of the next.",
  },
  dictation: {
    title: "Dictation: typing practice by ear",
    text: "Good for anyone who writes down what others say: notes in class, minutes, calls. Your browser reads a sentence aloud and you type it without seeing it. Listen to the whole sentence first, and begin with Small letters if capitals and marks are too much at once.",
  },
  "read-ahead": {
    title: "Read-ahead typing practice",
    text: "Fast typists look at the next word, not at the one they are typing. Here the word under your fingers disappears, so there is no use in looking at it. That feels strange at first, so go slowly for the first few lines.",
  },
  memory: {
    title: "Memory typing practice, one line at a time",
    text: "This is for people who look back and forth between a page and the screen. You see a line for a few seconds, then type it from your head. Say it to yourself in groups of words, and give yourself fewer seconds when it gets easy.",
  },
  daily: {
    title: "Daily typing challenge",
    text: "One text a day is a small habit that is easy to keep. Everybody gets the same one, so you can compare with a friend. Only your first finished try counts, so warm up on another page before you start.",
  },
};
