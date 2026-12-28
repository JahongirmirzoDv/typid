/**
 * What people call the places the search leads to, where that is not in the
 * title. By address. A name counts as much as the title, a phrase almost as
 * much when all of it is typed; see `match.ts`. British and American spelling,
 * plurals and words written as one are taken care of there.
 */
import type { Matchable } from "./match";

export type Words = Pick<Matchable, "names" | "phrases" | "keywords">;

export const PLACE_WORDS: Readonly<Record<string, Words>> = {
  // Practice
  "/practice/sprint/": { names: ["Speed practice"], keywords: "short quick fast" },
  "/practice/top-words/": { names: ["Common words"], phrases: ["most used words"], keywords: "200 1000 5000 10000 frequent" },
  "/practice/bursts/": { keywords: "fast interval" },
  "/practice/race/": { keywords: "beat record pace" },
  "/practice/zero-mistake/": { names: ["Accuracy practice", "No mistakes"], phrases: ["fewer mistakes", "too many mistakes"], keywords: "perfect errors" },
  "/practice/must-correct/": { keywords: "fix errors stop wrong key" },
  "/practice/slow-steady/": { names: ["Steady pace"], keywords: "calm metronome" },
  "/practice/blind/": { names: ["Blind typing"], phrases: ["type without looking"], keywords: "hidden mistakes" },
  "/trainer/": { names: ["Weak keys", "My weak keys"], phrases: ["hard keys", "problem keys", "slow keys", "letters I get wrong"], keywords: "adaptive heatmap" },
  "/practice/missed-words/": { names: ["Missed words"], phrases: ["words I get wrong", "hard words"], keywords: "mistakes spelling" },
  "/practice/slow-pairs/": { names: ["Slow letter pairs"] },
  "/practice/pick-key/": { names: ["One key", "Choose keys"], phrases: ["practise one letter", "single letter"] },
  "/practice/finger/": { names: ["Pinky", "Little finger", "Ring finger", "Middle finger", "Index finger"], phrases: ["weak finger"] },
  "/practice/row/": { names: ["Row practice"] },
  "/practice/known-keys/": { names: ["Known keys"] },
  "/practice/bigrams/": { names: ["Bigrams", "Letter combinations"] },
  "/practice/trigrams/": { names: ["Trigrams", "Word endings"], keywords: "ing tion" },
  "/practice/doubles/": { names: ["Doubled letters"] },
  "/practice/one-hand/": { names: ["One hand", "Left hand", "Right hand"], phrases: ["left hand only", "right hand only"] },
  "/practice/capitals/": { names: ["Capital letters", "Uppercase letters", "Big letters"], keywords: "shift" },
  "/practice/punctuation/": { names: ["Commas", "Full stops"], keywords: "periods marks apostrophe" },
  "/practice/numbers/": { names: ["Number row", "Digits"], keywords: "dates times prices" },
  "/practice/symbols/": { names: ["Special characters"], phrases: ["web addresses"], keywords: "signs brackets email at hash" },
  "/practice/numpad/": { names: ["Numpad", "Num pad", "Ten key", "10 key", "Numeric keypad", "Keypad"], phrases: ["data entry"], keywords: "calculator numlock accounting" },
  "/practice/quotes/": { names: ["Quotations"], keywords: "passage literature" },
  "/practice/books/": { names: ["Novels", "Story", "Type a book"], keywords: "story stories read classic" },
  "/practice/own-text/": { names: ["Own text", "Custom text"], phrases: ["paste my text", "paste my own text", "paste a text", "upload a text"], keywords: "paste file txt" },
  "/practice/your-words/": {
    names: ["Own words", "Free writing", "Creative writing"],
    phrases: ["write my own", "write something", "write sentences", "type my own sentences"],
    keywords: "write writing compose message tasks",
  },
  "/practice/code/": { names: ["Programming", "Coding"], keywords: "javascript typescript python html css sql rust go bash c developer programmer" },
  "/practice/dictation/": { names: ["Type by ear"], keywords: "listen hear audio spoken" },
  "/practice/read-ahead/": { names: ["Reading ahead"] },
  "/practice/memory/": { phrases: ["remember a line"] },
  "/practice/daily/": { names: ["Text of the day"] },

  // The course
  "/learn/#stage-keyboard": { phrases: ["where do I start", "beginner", "basics"] },
  "/learn/#stage-home": { names: ["Home keys", "Middle row"], phrases: ["asdf", "asdf jkl", "asdfjkl"] },
  "/learn/#stage-top": { phrases: ["qwerty row"] },
  "/learn/#stage-bottom": { phrases: ["whole alphabet"] },
  "/learn/keyboard-home-position/": { phrases: ["where do my fingers go", "bumps"] },
  "/learn/keyboard-space-enter-backspace/": { names: ["Space bar", "Spacebar"] },
  "/learn/bottom-pangrams/": { phrases: ["quick brown fox"] },
  "/learn/editing-backspace-delete/": { names: ["Delete", "Delete key"] },
  "/learn/editing-enter-tab/": { names: ["Tab"] },
  "/learn/editing-caps-lock/": { phrases: ["everything is in capitals"] },
  "/learn/editing-arrows-home-end/": { names: ["Arrow keys", "Home and End", "Move the cursor"] },
  "/learn/editing-select-copy-paste/": { names: ["Copy and paste", "Cut and paste", "Select all", "Copy"], keywords: "ctrl cmd shortcuts" },
  "/learn/editing-esc-function-row/": { names: ["Escape key", "Function keys", "F keys"] },
  "/learn/numbers-dates-prices-times/": { names: ["Money"] },
  "/learn/symbols-emails-urls-maths/": { names: ["Email", "Web addresses", "Sums"] },
  "/learn/symbols-round-brackets/": { names: ["Round brackets", "Parentheses"] },
  "/learn/symbols-square-curly-brackets/": { names: ["Square brackets", "Curly brackets", "Braces"] },
  "/learn/symbols-angle-brackets/": { names: ["Angle brackets", "Less than", "Greater than"] },
  "/learn/symbols-at-hash-dollar/": { names: ["At sign", "Hashtag", "Hash", "Dollar sign"] },
  "/learn/symbols-percent-caret-ampersand-star/": { names: ["Percent sign", "Ampersand", "Asterisk", "Star"] },
  "/learn/symbols-underscore-equals-plus/": { names: ["Underscore", "Equals sign", "Plus sign"] },
  "/learn/symbols-backslash-pipe-backtick-tilde/": { names: ["Backslash", "Pipe", "Backtick", "Tilde"] },
  "/learn/caps-question-colon/": { names: ["Question mark", "Colon"] },
  "/learn/caps-apostrophe-quote/": { names: ["Apostrophe", "Quotation marks"] },
  "/learn/caps-hyphen-exclamation/": { names: ["Hyphen", "Dash", "Exclamation mark"] },
  "/learn/bottom-c-comma/": { names: ["Comma"] },
  "/learn/bottom-x-period/": { names: ["Full stop", "Period"] },
  "/learn/bottom-z-slash/": { names: ["Slash"] },
  "/learn/home-a-semicolon/": { names: ["Semicolon"] },
  "/learn/mastery-final-exam/": { names: ["Exam"] },

  // Guides
  "/guide/posture/": {
    names: ["Posture"],
    phrases: ["how to sit", "chair", "desk", "hand position", "where to put my hands"],
    keywords: "ergonomics back screen height wrists",
  },
  "/guide/home-row/": { names: ["Finger map", "Finger placement", "Finger position"], phrases: ["which finger for which key"] },
  "/guide/how-to-practise/": { phrases: ["how long to practise", "how to get faster", "type faster", "get faster", "tips"], keywords: "advice minutes speed" },
  "/guide/shift-keys/": { names: ["Shift", "Shift keys"], phrases: ["which shift", "left or right shift"] },
  "/guide/eyes-on-screen/": {
    names: ["Eyes on the screen"],
    phrases: ["looking at the keyboard", "looking down", "without looking", "stop looking down", "look at my hands"],
  },
  "/guide/rhythm/": { names: ["Rhythm"], keywords: "flow smooth beat" },
  "/guide/plateaus/": { names: ["Plateau"], phrases: ["stuck at the same speed", "not getting faster", "not improving", "no progress"] },
  "/guide/relearning/": { phrases: ["two finger typing", "hunt and peck", "bad habits", "I got slower", "slower than before"], keywords: "unlearn relearn habit" },
  "/guide/typing-code/": { keywords: "programming coding developer" },
  "/guide/learn-vim/": { phrases: ["what is vim", "why vim"], keywords: "vim" },
  "/guide/scores/": { names: ["WPM", "Words per minute", "Raw speed", "Consistency"], phrases: ["average speed", "good speed", "what is a good speed"], keywords: "calculate formula meaning" },
  "/guide/layouts/": { phrases: ["which layout", "change to dvorak", "colemak or dvorak"], keywords: "dvorak colemak workman qwerty" },
  "/guide/breaks/": {
    names: ["Wrist pain", "Break"],
    phrases: ["my hands hurt", "my wrists hurt", "hurts", "tired hands", "sore hands"],
    keywords: "pain hurt sore wrist strain rsi injury carpal tunnel rest stretch",
  },
  "/guide/shortcuts/": { names: ["Shortcuts", "Hotkeys"] },

  // Recall and games
  "/recall/fill/": { names: ["Blank keyboard"], keywords: "empty map" },
  "/recall/place/": { keywords: "blank keyboard map" },
  "/recall/dictation/": { keywords: "listen hear" },
  "/games/word-rain/": { keywords: "falling words" },
  "/games/alphabet/": { names: ["Alphabet", "ABC", "A to Z"] },
  "/games/climber/": { keywords: "lava wall" },
  "/games/bot-race/": { names: ["Car race", "Computer race"], keywords: "computer opponent" },

  // Other pages
  "/start/": { names: ["Start", "Placement test"], phrases: ["where do I begin", "new here"], keywords: "beginner level" },
  "/badges/": { names: ["Achievements", "Awards", "Medals"], keywords: "trophy trophies" },
  "/certificate/": { names: ["Diploma"], keywords: "print proof wpm" },
  "/about/": { names: ["What is Typid"], keywords: "who made free" },
  "/privacy/": { names: ["Cookies", "Tracking"], phrases: ["what do you save"], keywords: "data stored gdpr" },

  // Settings
  "/settings/#setting-theme-label": { names: ["Dark mode", "Light mode", "Background colour"] },
  "/settings/#setting-customTheme-label": { names: ["Make a theme"] },
  "/settings/#setting-fontSize-label": { names: ["Font size"], phrases: ["bigger text", "bigger letters", "smaller text", "zoom"] },
  "/settings/#setting-volume-label": { phrases: ["too loud", "too quiet"] },
  "/settings/#setting-targetWpm-label": { names: ["Speed goal"] },
  "/settings/#setting-dailyGoalMinutes-label": { names: ["Minutes a day"], phrases: ["change my goal"] },
  "/settings/#setting-storage-label": { phrases: ["where is my data"] },
  "/settings/#setting-sync-label": {
    names: ["Synchronise", "Account"],
    phrases: ["log in", "login", "sign in", "sign up", "register", "password", "other computer", "another computer", "second device", "move to another device"],
  },
  "/settings/#setting-restore-label": { names: ["Import", "Restore a backup", "Backup"], phrases: ["lost my progress"] },
  "/settings/#setting-csv-label": { names: ["CSV", "Export my results"], phrases: ["excel", "spreadsheet"] },
  "/settings/#setting-erase-label": { names: ["Delete my data"], phrases: ["delete my account", "delete my progress", "delete everything", "start over", "clear my data"] },
  "/settings/#setting-reset-label": { names: ["Default settings"] },

  // Vim
  "/vim/exit/": {
    names: ["Exit Vim", "Quit Vim", "Leave Vim", "Close Vim", "Get out of Vim", "Stuck in Vim", "Save and quit", "Exit", "Quit", "Leave", "Close", "Save", "Get out", "Stuck", "Git"],
    phrases: ["git commit", "git opened vim", "commit message", "merge message", "terminal is stuck", "how to close vim", "save a file in vim", "quit without saving", "exit without saving"],
    keywords: "editor stop end terminal",
  },
  // Its box says "Visual mode", and so do the books.
  "/vim/vim-visual/": { names: ["Visual mode"] },
  "/vim/practice/": { names: ["Vim drills"] },
  "/vim/commands/": { names: ["Cheat sheet", "Vim cheat sheet", "Vim keys", "Vim shortcuts"], keywords: "list print" },
  "/vim/certificate/": { keywords: "exam print" },
};
