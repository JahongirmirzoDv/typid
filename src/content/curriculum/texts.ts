/**
 * Hand-written practice text for the units whose keys need it: capitals,
 * punctuation, numbers and symbols. Everything here was written for Typid.
 *
 * A line may only use characters the learner knows by the unit it belongs to;
 * `curriculum.test.ts` checks every line of `HAND_WRITTEN` against its unit.
 *
 * Only `build.ts` and its helpers import this file. It never reaches the browser.
 */

// ------------------------------------------------------------- capitals

/**
 * Names, places, days and months for each capital letter: real reasons to
 * press Shift. Every word is one capital followed by lower-case letters.
 */
export const CAPITAL_WORDS: Readonly<Record<string, readonly string[]>> = {
  A: ["April", "August", "Asia", "Athens", "Alice", "Adam"],
  B: ["Berlin", "Brazil", "Ben", "Bali"],
  C: ["China", "Cairo", "Chile", "Canada", "Carl"],
  D: ["December", "Denmark", "Dublin", "Dan"],
  E: ["Egypt", "Europe", "Emma", "Earth"],
  F: ["February", "Friday", "France", "Fiji"],
  G: ["Greece", "Ghana", "Grace", "Geneva"],
  H: ["Henry", "Hanoi", "Hawaii", "Hugo", "Holland"],
  I: ["India", "Italy", "Iceland", "Irene", "Ireland"],
  J: ["June", "July", "Japan", "Jack", "January"],
  K: ["Kenya", "Kim", "Kyoto", "Kansas"],
  L: ["London", "Lima", "Lily", "Lisbon"],
  M: ["Monday", "March", "Mars", "Max", "Milan", "May"],
  N: ["November", "Nina", "Norway", "Nepal"],
  O: ["October", "Oslo", "Olive", "Ohio"],
  P: ["Paris", "Peru", "Pam", "Poland"],
  Q: ["Qatar", "Quebec", "Quinn"],
  R: ["Rome", "Russia", "Rosa", "Rio"],
  S: ["Sunday", "Saturday", "September", "Spain", "Sam"],
  T: ["Tuesday", "Thursday", "Tokyo", "Texas", "Tom"],
  U: ["Uma", "Utah", "Uganda", "Ukraine"],
  V: ["Venus", "Vienna", "Vietnam", "Vera"],
  W: ["Wednesday", "Wales", "Warsaw", "Will"],
  X: ["Xavier", "Xena", "Xander"],
  Y: ["York", "Yemen", "Yara", "Yukon"],
  Z: ["Zurich", "Zambia", "Zoe", "Zara"],
};

/** The days of the week and the months of the year, in order. */
export const DAYS_AND_MONTHS: readonly string[] = [
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Sentences whose only capitals are typed by the right hand, so all are held with left Shift. */
const LEFT_SHIFT_SENTENCES: readonly string[] = [
  "I like June and July.",
  "Kim lives in London.",
  "My friend Hugo is from Peru.",
  "Our plane lands in Oslo on Monday.",
  "In October, Lily moved to Paris.",
  "You can see Mars and Jupiter tonight.",
  "Nina and Max play in the park.",
  "Jack met Pam in Italy.",
  "Hold the key, press the letter, let go.",
  "Many people visit Japan in November.",
  "Uma walks up Hill Lane with Olive.",
  "Keep your left pinky down for J, K and L.",
  "Yes, I know Henry and Irene.",
  "Please meet Noah in Lima on Monday.",
];

/** Sentences that bring in the capitals of the left hand, held with right Shift. */
const RIGHT_SHIFT_SENTENCES: readonly string[] = [
  "Sam and Tess fly to Rome on Friday.",
  "Dad drove from Texas to Florida.",
  "We saw Venus at dawn.",
  "The Alps are cold in December.",
  "Grace and Ben study in Berlin.",
  "Every Saturday, Zoe visits Carl.",
  "Quinn sent a card from Qatar.",
  "Egypt, Greece and Spain are warm in August.",
  "Xavier and Wendy start work on Tuesday.",
  "A fast train runs from Vienna to Zurich.",
  "Canada is far from Brazil.",
  "Rosa and Dan climbed in Wales.",
  "First Tom, then Adam, then Eve.",
  "Both Shift keys share the work, so both hands stay relaxed.",
];

// ---------------------------------------------------------- punctuation

const QUESTION_COLON_SENTENCES: readonly string[] = [
  "Where are you going?",
  "Note: bring a coat.",
  "What time is it?",
  "Dear Sam: thank you for the book.",
  "Is this seat free?",
  "We need three things: flour, eggs and milk.",
  "Who left the door open?",
  "Remember this rule: eyes on the screen.",
  "Can you feel the bumps on F and J?",
  "Time: half past nine.",
  "Why is the sky blue?",
  "One more thing: have fun.",
  "Did you find the question mark?",
  "To do: water the plants.",
];

const APOSTROPHE_QUOTE_SENTENCES: readonly string[] = [
  "It's a lovely day.",
  '"Come in," she said.',
  "Don't forget Sam's hat.",
  'He asked, "Is it far?"',
  "We can't stop now.",
  '"Yes," said Tom, "I\'m ready."',
  "That's Ann's bike, isn't it?",
  'She called it "a good start".',
  "I'll see you at nine o'clock.",
  '"Wait," he said. "Who\'s there?"',
  "They're sure it wasn't Kim's.",
  'The sign said "Open".',
  'Let\'s type the word "quote".',
];

const HYPHEN_EXCLAMATION_SENTENCES: readonly string[] = [
  "What a well-made chair!",
  "Stop! Look both ways.",
  "My sister is twenty-one today!",
  "It's a part-time job.",
  "Well done! That's a first-class result.",
  "Wow, a ten-year-old car that still runs!",
  "Check-in opens at six.",
  "Hurry up - the bus is here!",
  "Her father-in-law lives next door.",
  "Yes! We won the quiz.",
  "A long-term plan beats a short-term fix.",
  "Watch out! The floor is wet.",
];

// -------------------------------------------------------------- numbers

/**
 * Short phrases with a number in them, for the number key units. "{n}" is
 * replaced by a number made of the digits known so far.
 */
export const NUMBER_PHRASES: readonly string[] = [
  "{n} days",
  "page {n}",
  "room {n}",
  "{n} miles",
  "bus {n}",
  "{n} apples",
  "about {n} people",
  "chapter {n}",
  "{n} minutes",
  "gate {n}",
  "row {n}, seat {n}",
  "{n} steps",
  "only {n} left",
  "we need {n} more",
  "floor {n}",
  "{n} out of {n}",
  "add {n} and {n}",
  "lesson {n}",
  "{n} cups of rice",
  "track {n}",
  "in {n} weeks",
  "box {n} of {n}",
  "flat {n}",
  "{n} years old",
];

/**
 * Sentences with numbers written the way they appear in real life: dates,
 * times, decimals, phone-style numbers. They use no symbol from the later
 * symbols stage (no "$", no "%").
 */
const NUMBER_SENTENCES: readonly string[] = [
  "The train leaves at 7:45 from platform 12.",
  "We moved here on 3 March 1998.",
  "Call 555-0142 before 9:30 tonight.",
  "The bill came to 24.50 for 2 people.",
  "Her birthday is 14/02/2011.",
  "Room 308 is on floor 3.",
  "It is 6.5 km to the lake.",
  "The shop opens at 8:00 and closes at 17:30.",
  "Add 250 g of flour and 2 eggs.",
  "Bus 61 runs every 15 minutes.",
  "The match ended 3-2 after 90 minutes.",
  "In 1969, people first walked on the moon.",
  "A year has 365 days, or 366 in a leap year.",
  "My code is 4071, not 4017.",
  "Is 19.99 a fair price for 4 tickets?",
  "Water boils at 100 degrees and freezes at 0.",
  "Lesson 7 starts on page 132.",
  "She ran 10 km in 58 minutes.",
  "The meeting moved from 10:15 to 14:45.",
  "There are 26 letters and 10 digits.",
  "Flight 829 lands at 23:05.",
  "He was born on 30/11/1985.",
  "Take 1 tablet every 8 hours for 5 days.",
  "The tower is 324 metres tall.",
];

// -------------------------------------------------------------- symbols

const AT_HASH_DOLLAR_LINES: readonly string[] = [
  "Write to sam@example.com today.",
  "Ticket #47 costs $12.50.",
  "We are #1!",
  "Send $20 to kim@example.org.",
  "Room #8 is free.",
  "It costs $5, not $50.",
  "Ask amy@example.net about order #316.",
  "Is $99 too much for seat #4?",
  "Tag it #home or #work.",
  "Meet me @ 6 for a $3 coffee.",
  "Lee paid $7.25 for lunch.",
  "Find us at hello@example.com.",
];

const PERCENT_CARET_AND_STAR_LINES: readonly string[] = [
  "Save 20% today & 30% tomorrow.",
  "Salt & pepper, please.",
  "Type 5 * 4 to multiply.",
  "2^3 is 2 * 2 * 2.",
  "We are 100% ready.",
  "Tom & Ann scored 95%.",
  "See the note marked *.",
  "10^2 is 100.",
  "Add 15% for *fast* delivery.",
  "Black & white, 50% each.",
  "3 * 3 is 9 & 3^2 is 9.",
  "Search for cat* to find cats.",
];

const ROUND_BRACKET_LINES: readonly string[] = [
  "Call me (after six) tonight.",
  "Add the eggs (two) & stir.",
  "print(name)",
  "The sum is (4 * 5) * 2.",
  "See the map (page 12).",
  "Open (or close) the door.",
  "Our cat (Milo) is 3.",
  "max(7, 9) is 9.",
  "(1) Sit up. (2) Relax.",
  "She won (again)!",
  "It rained (a lot) on Friday.",
  "Prices rose (by 4%) this year.",
];

const UNDERSCORE_EQUALS_PLUS_LINES: readonly string[] = [
  "2 + 2 = 4",
  'user_name = "sam"',
  "total = price + tax",
  "first_name + last_name",
  "x = x + 1",
  "7 + 8 = 15",
  'file_name = "notes_2.txt"',
  "a + b = c",
  "score += 10",
  "max_speed = 60",
  "1 + 1 = 2, not 11.",
  "day_one + day_two = a weekend",
];

const SQUARE_CURLY_LINES: readonly string[] = [
  "list[0] = 5",
  '{ name: "Kim", age: 30 }',
  "[1, 2, 3]",
  "items[2] + items[3]",
  "{a, b} = pair",
  'colours = ["red", "blue"]',
  "if (x) { y = 1 }",
  "[note] Read this first.",
  "grid[3][4] = 0",
  "{ } is an empty block.",
  'names = { first: "Ada" }',
  "Press [Enter] to go on.",
];

const BACKSLASH_PIPE_BACKTICK_TILDE_LINES: readonly string[] = [
  "Open C:\\notes\\today.txt",
  "yes | no | maybe",
  "Type `ls` and press Enter.",
  "It takes ~5 minutes.",
  "cd ~/notes",
  "a | b means a or b.",
  "Use \\n for a new line.",
  "`code` goes in backticks.",
  "cat file.txt | sort",
  "~10% of keys are symbols.",
  "D:\\photos\\2024",
  "red | green | blue",
  "Run `npm test` first.",
];

const ANGLE_BRACKET_LINES: readonly string[] = [
  "3 < 5 and 9 > 7",
  "<b>bold</b>",
  "x -> y",
  "if (a > b) { swap }",
  "<p>Hello</p>",
  "Is 10 > 9? Yes.",
  "a <= b",
  "File > Save",
  "<h1>Title</h1>",
  "2 < 3 < 4",
  "Edit > Copy, then Edit > Paste.",
  "score >= 90",
];

/** Hand-written lines by the id of the unit they were written for. */
export const HAND_WRITTEN: Readonly<Record<string, readonly string[]>> = {
  "caps-left-shift": LEFT_SHIFT_SENTENCES,
  "caps-right-shift": RIGHT_SHIFT_SENTENCES,
  "caps-question-colon": QUESTION_COLON_SENTENCES,
  "caps-apostrophe-quote": APOSTROPHE_QUOTE_SENTENCES,
  "caps-hyphen-exclamation": HYPHEN_EXCLAMATION_SENTENCES,
  "numbers-dates-prices-times": NUMBER_SENTENCES,
  "symbols-at-hash-dollar": AT_HASH_DOLLAR_LINES,
  "symbols-percent-caret-ampersand-star": PERCENT_CARET_AND_STAR_LINES,
  "symbols-round-brackets": ROUND_BRACKET_LINES,
  "symbols-underscore-equals-plus": UNDERSCORE_EQUALS_PLUS_LINES,
  "symbols-square-curly-brackets": SQUARE_CURLY_LINES,
  "symbols-backslash-pipe-backtick-tilde": BACKSLASH_PIPE_BACKTICK_TILDE_LINES,
  "symbols-angle-brackets": ANGLE_BRACKET_LINES,
};

/** The ids of the symbol units that have hand-written lines, in course order. */
export const SYMBOL_LINE_UNITS: readonly string[] = [
  "symbols-at-hash-dollar",
  "symbols-percent-caret-ampersand-star",
  "symbols-round-brackets",
  "symbols-underscore-equals-plus",
  "symbols-square-curly-brackets",
  "symbols-backslash-pipe-backtick-tilde",
  "symbols-angle-brackets",
];

// ------------------------------------------------- short items for a key

/**
 * Short things to type for one punctuation mark or symbol, each showing the
 * character the way it is really used. The "real words" step of a key unit
 * draws on these; items with a character the learner does not know yet are
 * left out.
 */
export const KEY_WORDS: Readonly<Record<string, readonly string[]>> = {
  "?": ["Who?", "What?", "Why?", "When?", "Where?", "How?", "Really?", "Ready?", "Yes?", "Sure?", "Which?", "Now?"],
  ":": ["Note:", "To:", "From:", "Time:", "Date:", "Name:", "Total:", "Tip:", "List:", "Answer:", "Dear Kim:", "Step one:"],
  "'": ["don't", "it's", "can't", "I'm", "we'll", "she's", "isn't", "that's", "you're", "didn't", "let's", "o'clock", "Sam's", "won't"],
  '"': ['"yes"', '"no"', '"hello"', '"stop"', '"go"', '"why"', '"maybe"', '"thanks"', '"home"', '"wait"', '"okay"', '"now"'],
  "-": ["well-known", "part-time", "up-to-date", "twenty-one", "check-in", "long-term", "self-made", "ice-cream", "one-way", "left-hand", "full-time", "right-hand"],
  "!": ["Yes!", "Stop!", "Wow!", "Go!", "Look!", "Help!", "Great!", "Hello!", "No!", "Wait!", "Run!", "Thanks!"],
  "@": ["sam@home", "@anna", "kim@work", "me@example.com", "@home", "tom@school", "you@example.org", "@lee", "ask@example.net", "@work"],
  "#": ["#1", "#home", "#42", "#typing", "#7", "#work", "#100", "#news", "#3", "#music"],
  $: ["$5", "$20", "$1.50", "$99", "$7", "$300", "$12.99", "$40", "$8.25", "$1000"],
  "%": ["50%", "100%", "5%", "25%", "99%", "10%", "75%", "0.5%", "20%", "80%"],
  "^": ["2^3", "x^2", "10^6", "a^b", "5^2", "n^2", "2^10", "e^x", "3^3", "y^4"],
  "&": ["R&D", "you&me", "salt&pepper", "Q&A", "rock&roll", "up&down", "B&B", "black&white", "in&out", "A&E"],
  "*": ["3*4", "a*b", "*note", "5*5", "file*", "x*y", "2*10", "*new", "7*8", "word*"],
  "(": ["(yes)", "(a)", "(one)", "f(x)", "(no)", "sum(a)", "(1)", "(maybe)", "(b)", "go()"],
  ")": ["(ok)", "a)", "(two)", "f(n)", "1)", "(why)", "b)", "(3)", "max(x)", "2)"],
  _: ["user_name", "first_name", "my_file", "last_name", "to_do", "snake_case", "file_1", "_id", "is_ok", "word_list"],
  "=": ["x=5", "a=b", "y=2", "name=sam", "n=10", "id=7", "k=v", "sum=0", "page=2", "q=cat"],
  "+": ["2+2", "a+b", "1+1", "x+y", "5+10", "C++", "you+me", "7+3", "n+1", "9+9"],
  "[": ["[a]", "[1]", "x[0]", "[ok]", "list[2]", "[x]", "[10]", "a[i]", "[yes]", "[b]"],
  "]": ["[c]", "[2]", "y[1]", "[no]", "row[3]", "[y]", "[20]", "b[j]", "[go]", "[d]"],
  "{": ["{a}", "{x}", "{id}", "{1}", "{key}", "{ok}", "{b}", "{name}", "{0}", "{n}"],
  "}": ["{c}", "{y}", "{row}", "{2}", "{sum}", "{no}", "{d}", "{item}", "{9}", "{m}"],
  "\\": ["a\\b", "C:\\", "\\n", "x\\y", "\\t", "D:\\data", "one\\two", "\\\\", "up\\down", "dir\\file"],
  "|": ["a|b", "yes|no", "x|y", "on|off", "1|2", "in|out", "cat|dog", "up|down", "red|blue", "this|that"],
  "`": ["`a`", "`code`", "`x`", "`ls`", "`npm`", "`git`", "`run`", "`key`", "`id`", "`go`"],
  "~": ["~5", "~/", "~home", "~10", "~/docs", "~1", "~sam", "~100", "~/notes", "~2"],
  "<": ["<a>", "a<b", "<p>", "1<2", "<b>", "x<y", "<h1>", "3<5", "<li>", "<br>"],
  ">": ["</a>", "b>a", "</p>", "2>1", "->", "y>x", "=>", "5>3", "</li>", ">>"],
};
