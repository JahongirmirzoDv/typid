/**
 * The 81 units of the course, in course order, exactly as listed in the table
 * "The course: 12 stages, 81 units" in docs/PLAN.md.
 *
 * These are the hand-written definitions: what a unit is called, what kind it
 * is and which characters it teaches. `build.ts` turns each one into concrete
 * steps. Between them the units teach every one of the 94 printable
 * characters exactly once.
 *
 * This file is imported by client pages (through `meta.ts`), so it imports
 * nothing but types.
 */
import type { StageId, UnitKind } from "./types";

export interface UnitDef {
  /** URL slug. Progress is stored under it, so it must never change. */
  id: string;
  stage: StageId;
  title: string;
  /** One sentence shown on the course map. */
  summary: string;
  kind: UnitKind;
  /** Characters first taught in this unit. */
  newKeys: string[];
  /** Rough time to complete, in minutes (checked against the built steps in the tests). */
  minutes: number;
  /** Speed for three stars, in WPM. Only units from the Fluency stage on have one. */
  speedGoal?: number;
}

function def(
  id: string,
  stage: StageId,
  kind: UnitKind,
  title: string,
  summary: string,
  keys: string,
  minutes: number,
  speedGoal?: number,
): UnitDef {
  const unit: UnitDef = { id, stage, title, summary, kind, newKeys: [...keys], minutes };
  if (speedGoal !== undefined) unit.speedGoal = speedGoal;
  return unit;
}

/** Capitals typed by the right hand, so held with left Shift, in the order their letters were taught. */
const RIGHT_HAND_CAPITALS = "JKLHIUYOPNM";
/** Capitals typed by the left hand, so held with right Shift, in the order their letters were taught. */
const LEFT_HAND_CAPITALS = "FDSAGERTWQBVCXZ";

export const UNIT_DEFS: readonly UnitDef[] = [
  // ------------------------------------------------- 0 Know your keyboard
  def("keyboard-tour", "keyboard", "intro", "Keyboard tour", "Put your hands on the keyboard for the first time and look around its rows.", "", 5),
  def("keyboard-home-position", "keyboard", "intro", "Home position and bumps", "Find the home row by touch, using the bumps on F and J.", "", 3),
  def("keyboard-fingers", "keyboard", "intro", "Fingers and colour zones", "See which keys each of your eight fingers looks after.", "", 4),
  def("keyboard-space-enter-backspace", "keyboard", "intro", "Space, Enter and Backspace", "Meet the three keys you will press more than any letter.", "", 4),
  def("keyboard-posture", "keyboard", "intro", "Posture and eyes on screen", "Sit comfortably, keep your eyes up and plan short daily sessions.", "", 4),

  // ------------------------------------------------------------ 1 Home row
  def("home-fj", "home", "keys", "F and J", "Type your first two keys with your index fingers.", "fj", 9),
  def("home-dk", "home", "keys", "D and K", "Add your middle fingers to the home row.", "dk", 10),
  def("home-sl", "home", "keys", "S and L", "Add your ring fingers to the home row.", "sl", 10),
  def("home-a-semicolon", "home", "keys", "A and ;", "Add your pinkies and type your first real words.", "a;", 12),
  def("home-review", "home", "review", "Home row review", "Bring the eight home keys together in words and phrases.", "", 10),
  def("home-gh", "home", "keys", "G and H", "Reach sideways with your index fingers for the two keys in the middle.", "gh", 13),
  def("home-checkpoint", "home", "checkpoint", "Home row checkpoint", "Show that you know the whole home row by place, finger and touch.", "", 8),

  // ------------------------------------------------------------- 2 Top row
  def("top-ei", "top", "keys", "E and I", "Reach up with your middle fingers for two of the busiest letters.", "ei", 11),
  def("top-ru", "top", "keys", "R and U", "Reach up with your index fingers.", "ru", 11),
  def("top-review-1", "top", "review", "Top row review 1", "Practise E, I, R and U together with the home row.", "", 9),
  def("top-ty", "top", "keys", "T and Y", "Stretch your index fingers up and towards the middle.", "ty", 11),
  def("top-wo", "top", "keys", "W and O", "Reach up with your ring fingers.", "wo", 11),
  def("top-review-2", "top", "review", "Top row review 2", "Practise all eight top-row keys you know so far.", "", 9),
  def("top-qp", "top", "keys", "Q and P", "Reach up with your pinkies to finish the top row.", "qp", 11),
  def("top-checkpoint", "top", "checkpoint", "Top row checkpoint", "Show that you know the home row and the top row.", "", 9),

  // ---------------------------------------------------------- 3 Bottom row
  def("bottom-nb", "bottom", "keys", "N and B", "Reach down with your index fingers.", "nb", 10),
  def("bottom-mv", "bottom", "keys", "M and V", "Reach down again with your index fingers.", "mv", 10),
  def("bottom-review", "bottom", "review", "Bottom row review", "Practise N, B, M and V with everything above them.", "", 8),
  def("bottom-c-comma", "bottom", "keys", "C and ,", "Reach down with your middle fingers for C and the comma.", "c,", 10),
  def("bottom-x-period", "bottom", "keys", "X and .", "Reach down with your ring fingers for X and the full stop.", "x.", 10),
  def("bottom-z-slash", "bottom", "keys", "Z and /", "Reach down with your pinkies for the last letter and the slash.", "z/", 11),
  def("bottom-pangrams", "bottom", "review", "Pangrams", "Type sentences that use every letter of the alphabet.", "", 9),
  def("bottom-checkpoint", "bottom", "checkpoint", "Alphabet checkpoint", "Show that you know all 26 letters by place, finger and touch.", "", 11),

  // -------------------------------------------- 4 Capitals and punctuation
  def("caps-left-shift", "capitals", "skill", "Left Shift", "Hold left Shift to type capitals with your right hand.", RIGHT_HAND_CAPITALS, 14),
  def("caps-right-shift", "capitals", "skill", "Right Shift", "Hold right Shift to type capitals with your left hand.", LEFT_HAND_CAPITALS, 17),
  def("caps-sentences", "capitals", "skill", "Capitals in sentences", "Switch between the two Shift keys in names and whole sentences.", "", 13),
  def("caps-question-colon", "capitals", "keys", "? and :", "Add the question mark and the colon, both typed with left Shift.", "?:", 10),
  def("caps-apostrophe-quote", "capitals", "keys", "' and \"", "Add the apostrophe and the quotation mark.", "'\"", 10),
  def("caps-hyphen-exclamation", "capitals", "keys", "- and !", "Add the hyphen and the exclamation mark.", "-!", 10),
  def("caps-review", "capitals", "review", "Punctuation review", "Practise capitals and every punctuation mark in real sentences.", "", 10),
  def("caps-checkpoint", "capitals", "checkpoint", "Paragraph checkpoint", "Type a whole paragraph with capitals and punctuation.", "", 10),

  // -------------------------------------------------------- 5 Editing keys
  def("editing-backspace-delete", "editing", "editing", "Backspace and Delete", "Remove text to the left and to the right of the cursor.", "", 7),
  def("editing-enter-tab", "editing", "editing", "Enter and Tab", "Start new lines and line text up in columns.", "", 5),
  def("editing-caps-lock", "editing", "editing", "Caps Lock", "Learn what Caps Lock does and why Shift is usually better.", "", 3),
  def("editing-arrows-home-end", "editing", "editing", "Arrows, Home and End", "Move the cursor around your text without the mouse.", "", 6),
  def("editing-select-copy-paste", "editing", "editing", "Select, copy, cut, paste and undo", "Learn the shortcuts that save the most time.", "", 7),
  def("editing-by-word", "editing", "editing", "Move and delete by word", "Jump and delete a whole word at a time.", "", 4),
  def("editing-esc-function-row", "editing", "editing", "Esc and the function row", "Find the keys along the very top of the keyboard.", "", 3),

  // -------------------------------------------------------------- 6 Fluency
  def("fluency-top-100", "fluency", "skill", "Top 100 words", "Practise the hundred words that make up half of everything you type.", "", 8, 15),
  def("fluency-bigrams", "fluency", "skill", "Common letter pairs", "Speed up the two-letter moves that turn up in almost every word.", "", 11, 16),
  def("fluency-trigrams-endings", "fluency", "skill", "Trigrams and endings", "Type common three-letter groups and word endings as single moves.", "", 11, 17),
  def("fluency-top-500", "fluency", "skill", "Top 500 words", "Widen your practice to the five hundred most common words.", "", 10, 18),
  def("fluency-one-hand", "fluency", "skill", "One-hand and alternating words", "Keep an even pace through words that favour one hand.", "", 9, 19),
  def("fluency-doubles-tricky", "fluency", "skill", "Double letters and tricky words", "Stay accurate on doubled letters and words people often misspell.", "", 10, 20),
  def("fluency-rhythm", "fluency", "skill", "Rhythm and reading ahead", "Type at a steady beat while your eyes stay a word ahead.", "", 10, 21),
  def("fluency-checkpoint", "fluency", "checkpoint", "Two-minute checkpoint", "Type real sentences for two minutes and see your speed.", "", 9, 22),

  // -------------------------------------------------------------- 7 Numbers
  def("numbers-47", "numbers", "keys", "4 and 7", "Reach up to the number row with your index fingers.", "47", 10, 24),
  def("numbers-56", "numbers", "keys", "5 and 6", "Stretch your index fingers to the two numbers in the middle.", "56", 10, 24),
  def("numbers-38", "numbers", "keys", "3 and 8", "Reach up to the number row with your middle fingers.", "38", 10, 24),
  def("numbers-29", "numbers", "keys", "2 and 9", "Reach up to the number row with your ring fingers.", "29", 10, 24),
  def("numbers-10", "numbers", "keys", "1 and 0", "Reach up with your pinkies to finish the numbers.", "10", 10, 24),
  def("numbers-dates-prices-times", "numbers", "skill", "Dates, prices and times", "Type numbers the way they appear in real life.", "", 10, 24),
  def("numbers-checkpoint", "numbers", "checkpoint", "Numbers checkpoint", "Show that you know all ten digits by place, finger and touch.", "", 8, 24),

  // -------------------------------------------------------------- 8 Symbols
  def("symbols-at-hash-dollar", "symbols", "keys", "@ # $", "Hold Shift and reach up for the at sign, the hash and the dollar sign.", "@#$", 15, 26),
  def("symbols-percent-caret-ampersand-star", "symbols", "keys", "% ^ & *", "Learn the four symbols above 5, 6, 7 and 8.", "%^&*", 17, 26),
  def("symbols-round-brackets", "symbols", "keys", "( )", "Open and close round brackets above 9 and 0.", "()", 11, 26),
  def("symbols-underscore-equals-plus", "symbols", "keys", "_ = +", "Learn the underscore, the equals sign and the plus sign.", "_=+", 15, 26),
  def("symbols-square-curly-brackets", "symbols", "keys", "[ ] { }", "Learn square and curly brackets with your right pinky.", "[]{}", 17, 26),
  def("symbols-backslash-pipe-backtick-tilde", "symbols", "keys", "\\ | ` ~", "Learn the four symbols at the far corners of the keyboard.", "\\|`~", 18, 26),
  def("symbols-angle-brackets", "symbols", "keys", "< >", "Learn the less-than and greater-than signs.", "<>", 11, 26),
  def("symbols-emails-urls-maths", "symbols", "skill", "Emails, URLs and maths", "Put the symbols to work in addresses and sums.", "", 11, 26),
  def("symbols-checkpoint", "symbols", "checkpoint", "Symbols checkpoint", "Show that you know every symbol on the keyboard.", "", 9, 26),

  // ----------------------------------------------------------------- 9 Code
  def("code-operators-naming", "code", "skill", "Operators and naming styles", "Type the symbol groups and name styles that fill every program.", "", 11, 28),
  def("code-html-css", "code", "skill", "HTML and CSS", "Type tags, attributes and style rules.", "", 9, 28),
  def("code-javascript", "code", "skill", "JavaScript", "Type functions, arrows and curly brackets.", "", 10, 28),
  def("code-python", "code", "skill", "Python", "Type colons, indented blocks and underscores.", "", 8, 28),
  def("code-checkpoint", "code", "checkpoint", "Code checkpoint", "Type real code against the clock.", "", 8, 28),

  // ---------------------------------------------------------- 10 Number pad
  def("numpad-456-enter", "numpad", "keys", "4 5 6 and Enter", "Rest your right hand on the number pad's home row.", "", 7, 30),
  def("numpad-1230-point", "numpad", "keys", "1 2 3, 0 and the point", "Reach down for the lower rows of the number pad.", "", 8, 30),
  def("numpad-789-operators", "numpad", "keys", "7 8 9 and + - * /", "Reach up for the top rows and the sum keys.", "", 10, 30),
  def("numpad-checkpoint", "numpad", "checkpoint", "Data-entry checkpoint", "Enter columns of numbers quickly and correctly.", "", 6, 30),

  // ------------------------------------------------------------- 11 Mastery
  def("mastery-zero-mistakes", "mastery", "skill", "Zero-mistake drills", "Slow down until every line comes out clean.", "", 8, 32),
  def("mastery-speed-bursts", "mastery", "skill", "Speed bursts", "Push your speed in short sprints, then settle again.", "", 4, 34),
  def("mastery-top-1000", "mastery", "skill", "Top 1000 words", "Practise the thousand most common words.", "", 9, 36),
  def("mastery-endurance", "mastery", "skill", "Five-minute endurance", "Hold a steady pace for five whole minutes.", "", 7, 38),
  def("mastery-final-exam", "mastery", "checkpoint", "Final exam and certificate", "Type mixed text for three minutes and earn your certificate.", "", 10, 40),
];
