/**
 * Small texts that the makers of practice put their tasks into (`src/engine/vim/generate.ts`). All written for this
 * site. Plain letters and signs only, lines of 60 characters at most, no text longer than 12 lines.
 *
 * In a bank, "«old|new»" marks the one place that is wrong: what stands there, and what should.
 */
export interface Scene {
  kind: "text" | "code";
  lines: readonly string[];
}

const text = (...lines: string[]): Scene => ({ kind: "text", lines });
const code = (...lines: string[]): Scene => ({ kind: "code", lines });

/** Whole texts, for moving around in and for commands said in words. */
export const SCENES: readonly Scene[] = [
  text(
    "Dear Mr Lindqvist, your parcel is with us in flat 9.",
    "It is heavy, so please bring a friend. Or two friends!",
    "",
    'The boy who brought it said "careful, glass" and ran.',
    "We are home after six (not on Friday), on the third floor.",
    "",
    "Warm wishes from your neighbours, Ines and Omar",
  ),
  text(
    "Pancakes for four hungry people",
    "",
    "Mix two cups of flour, three eggs and a little salt.",
    "Add the milk slowly. Stir until the dough is smooth.",
    "Wait ten minutes (this is the hardest part).",
    "",
    "Bake them in a hot pan, one minute on each side.",
    'My aunt says: "The first pancake is for the cook."',
  ),
  text(
    "Chess club, notes from the last evening",
    "",
    "We have nine new players and only six good boards.",
    "Mrs Banerjee will ask the school for two more boards.",
    "Leo lost his queen again. He laughed, and then he won.",
    "",
    "Next evening: Tuesday at 18:30, room 4 (the warm one).",
    'Bring a friend, and please learn the word "castling".',
    "",
    "Thank you for the cake, Noor!",
  ),
  text(
    "LOST: a grey cat with one white ear",
    "",
    'Her name is Pebble, but she only listens to "dinner".',
    "She was last seen near the bakery, on Sunday evening.",
    "She is shy. She is also very fond of fish.",
    "",
    "Please call 555-0142 (ask for Mateo) at any hour.",
    "Do not run after her; sit down, wait, and open a tin.",
  ),
  text(
    "How to mend a flat bicycle tyre",
    "",
    "1. Turn the bicycle over and take the wheel out.",
    "2. Pull the tyre off (two spoons will do the job).",
    "3. Hold the tube under water: the bubbles show the hole.",
    "",
    "Dry the tube. Rub it, glue it, and press the patch on.",
    "Count to one hundred before you pump the tube up again.",
  ),
  text(
    "Minutes of the garden group, 14 March",
    "",
    "The old shed needs a new roof before the winter-storms.",
    "Kofi knows a carpenter; his price is fair (240 in all).",
    "We voted: seven for the roof, two for a bigger pond.",
    "",
    "Who waters the beans in August? Nobody said a word.",
    'In the end Greta said "fine, I will do it" and smiled.',
    "",
    "The next meeting is in the greenhouse, at half past five.",
  ),
  text(
    "Bats, a report by Samira (class 6)",
    "",
    "Bats are not birds. They have fur, and they drink milk.",
    "A small bat can eat 600 insects in one hour, or more.",
    "They find their way with sound: they call, then listen.",
    "",
    'My brother asked, "Can they see?" Yes, they can see well.',
    "Some bats sleep all winter (their hearts beat slowly).",
  ),
  text(
    "Grandpa's rules for the night train to Lisbon",
    "",
    "Take the bed at the top. Nobody steps on you there.",
    "Keep your ticket, your money and your shoes with you.",
    "Eat before ten; the dining-car closes without a warning.",
    "",
    'If somebody snores, say "excuse me" in a kind voice.',
    "Look out of the window at sunrise. That is the best part.",
  ),
  code(
    "function total(basket, tax) {",
    "  let sum = 0;",
    "  for (const item of basket) {",
    "    sum += item.price * item.count;",
    "  }",
    "",
    "  if (sum > 100) {",
    '    show("free delivery", sum);',
    "  }",
    "  return round(sum * (1 + tax));",
    "}",
  ),
  code(
    "def warmest(days):",
    '    """The day with the highest number."""',
    "    best = days[0]",
    "    for day in days:",
    "        if day.degrees > best.degrees:",
    "            best = day",
    "    return best",
    "",
    'week = load("june.csv", skip=1)',
    "print(warmest(week).name, len(week))",
  ),
  code(
    '<nav class="menu">',
    '  <a href="/">Home</a>',
    '  <a href="/bread">Our bread</a>',
    '  <a href="/visit">Where we are</a>',
    "</nav>",
    "",
    '<main id="top">',
    "  <h1>Good morning</h1>",
    "  <p>We bake from <b>four</b> in the night.</p>",
    "</main>",
  ),
  code(
    ".card {",
    "  margin: 0 auto;",
    "  padding: 12px 16px;",
    "  border: 1px solid grey;",
    "}",
    "",
    ".card h2 {",
    "  color: teal;",
    '  font-family: "Georgia", serif;',
    "}",
  ),
  code(
    "const player = { name: 'Zofia', lives: 3, coins: [] };",
    "",
    "function hit(enemy) {",
    "  if (enemy.asleep) return;",
    "  player.lives -= enemy.power;",
    "  if (player.lives <= 0) {",
    "    end('game over', player.coins.length);",
    "  }",
    "}",
    "",
    "hit({ power: 1, asleep: false });",
  ),
  code(
    "import random",
    "",
    'words = ["lemon", "river", "candle", "planet"]',
    "secret = random.choice(words)",
    "tries = 6",
    "",
    "while tries > 0:",
    "    guess = input('Your guess: ').strip()",
    "    if guess == secret:",
    "        print('Yes!', tries, 'tries left')",
    "        break",
    "    tries -= 1",
  ),
  code(
    "// Turns the light on when somebody comes home.",
    "function onDoor(event) {",
    "  const hour = new Date(event.time).getHours();",
    '  const dark = hour < 7 || hour > (event.summer ? 21 : 17);',
    "",
    "  if (dark && !lamp.on) {",
    '    lamp.set({ on: true, colour: "warm" });',
    "    later(() => lamp.off(), 30 * minutes);",
    "  }",
    "}",
  ),
];

/** One wrong word. */
export const WORDS: readonly string[] = [
  "The train to Leeds leaves at «nine|eight» in the morning.",
  "The party is on «Monday|Friday», so bring some flowers.",
  "Please feed the «dog|cat» while we are away.",
  "The soup needs more «sugar|salt» before we eat.",
  "Our team was better in the «first|second» half.",
  "My new bike is «green|blue», with a loud bell.",
  "The meeting is in room «twelve|nine», near the stairs.",
  "Dr Haddad will see you on «Tuesday|Thursday» at ten.",
  "We still need two «spoons|forks» and a sharp knife.",
  "Turn «left|right» at the old bridge, then stop.",
  "Keep the medicine in a «warm|cool», dark place.",
  "Aunt Rosa plays the «piano|violin» in a small band.",
  "The library is «open|closed» on Sunday afternoons.",
  "Bring a «heavy|light» jacket, it may rain later.",
  "The answer to question four is «true|false», says Mei.",
  "Paint the door «white|yellow» and let it dry.",
  "Our flight to Lima was «early|late», so we had coffee.",
  "She has been a nurse for «ten|thirty» years.",
  "Water the tomatoes every «evening|morning» before school.",
  "The river is too «deep|cold» for swimming in April.",
  "We sold «forty|sixty» tickets for the school play.",
  "let colour = «red|green»;",
  "const area = «width|height» * depth;",
  "if (lives == «one|three») startGame();",
  "for name in «names|guests»:",
  "player.«jump|run»(10);",
  "print(«total|average», unit)",
  "while «raining|sunny»: walk()",
  "door.«open|close»(slowly);",
  "return «first|last» + offset;",
  "sort(books, by=«title|year»)",
];

/** A word too many. */
export const EXTRA_WORDS: readonly string[] = [
  "Thank you for the «very |»kind letter you sent us.",
  "Please knock «loudly |»on the kitchen door.",
  "It was a «really |»good film, but too short.",
  "You can keep the «broken |»lamp and the two chairs.",
  "Put the «wet |»towels in the big basket.",
  "The bus stops «right |»behind the town hall.",
  "Nina found a «small |»key under the mat.",
  "We «only |»have apples, pears and plums today.",
  "Your parcel is «now |»waiting at the front desk.",
  "The «big |»clock in the hall is five minutes slow.",
  "He read the «whole |»book in one evening.",
  "Please do not «ever |»open this window.",
  "The children «still |»sing when it rains.",
  "I will «maybe |»call you after lunch.",
  "async «static |»function load() {",
  "print(«not |»ready)",
  "if «not |»found and hungry:",
  "public «final |»int size = 8;",
  "export «default |»const speed = 4;",
];

/** Several words too many, with a sign at one end. */
export const EXTRA_PARTS: readonly string[] = [
  "Invite «Anna, Ben and |»Carla to the party.",
  "The red«, old and noisy|» tram is late again.",
  "Bring bread«, butter and honey|», please.",
  "Send it to Rafael«, his wife and his boss|».",
  "We visited Oslo«, Bergen and a farm|»; it rained.",
  "Buy six eggs«, a cake and two candles|», then come home.",
  "send(name«, age, town|»);",
  "var «first, second, |»third;",
  "draw(x, y«, colour, size|»);",
  "total = price«, tax, tip|»;",
];

/** A word spelled wrong. */
export const SPELLING: readonly string[] = [
  "We planted three rows of «carrats|carrots» by the wall.",
  "The «wether|weather» will be dry until the weekend.",
  "Please «retrun|return» the key to the front desk.",
  "Take the second «streat|street» after the church.",
  "The «docter|doctor» can see you at half past two.",
  "We had «pancaks|pancakes» with lemon and sugar.",
  "My «sistre|sister» swims twice a week.",
  "The old «brigde|bridge» is closed for repairs.",
  "I «beleive|believe» the cat is under the bed.",
  "He «allways|always» whistles on his way to work.",
  "There are «tweleve|twelve» eggs in a box.",
  "The «libary|library» opens at nine.",
  "Write your «adress|address» on the back.",
  "Her «nieghbour|neighbour» has three parrots.",
  "The «hosre|horse» is asleep behind the barn.",
  "Two «tomatos|tomatoes» are enough for the sauce.",
  "«fucntion|function» add(a, b) {",
  "  «retrun|return» a + b;",
  "console.«lgo|log»(message);",
  "«improt|import» random",
  "«whlie|while» (lives > 0) {",
  "let «widht|width» = 40;",
  "«cosnt|const» limit = 10;",
  "document.«tilte|title» = name;",
  "if (score > «higest|highest») {",
];

/** The end of a line that should go. */
export const TAILS: readonly string[] = [
  "Dinner is at seven«, or maybe a little later|»",
  "The code for the gate is 4471« (do not tell Leo)|»",
  "Buy stamps at the post office« before it rains again|»",
  "Thank you all for coming« and for the many socks|»",
  "The pool opens at ten« if the man with the key comes|»",
  "Uncle Femi will bring the chairs« and his trumpet|»",
  "The test is on page twelve«, and it is very long|»",
  "The blue tent sleeps four people« who like each other|»",
  "let score = 0;« // I think this is right|»",
  "total = price * count«  # ask Mei about this|»",
  "return name;« // never used|»",
  "open(door);« // slowly, please|»",
];

/** The end of a line that should be another one. */
export const NEW_TAILS: readonly string[] = [
  "The party starts at «six in our garden|eight in the hall»",
  "Send the letter to «my old flat|12 Hill Road»",
  "The winner is «somebody else|Amina from class 6»",
  "For lunch we have «bread and cheese|rice with beans»",
  "The next stop is «not known yet|Hill Road»",
  "Please leave your shoes «on the stairs|by the door»",
  "let price = «0; // later|12.5;»",
  "speed = «slow # for now|80»",
  "return «null; // to do|name;»",
];

/** Text between quotes. */
export const QUOTED: readonly string[] = [
  'const title = "«Summer plans|My garden»";',
  'print("«Good morning|Welcome home»")',
  'The sign says "«No entry|Come in»" in big red letters.',
  'let player = "«Guest|Yusuf»";',
  'button.text = "«Stop|Play again»";',
  'Her song is called "«Blue rain|Slow river»", I think.',
  'alert("«Error|Please type your name»");',
  'He wrote "«see you|many thanks»" on the card.',
  'greet("«Hello|Welcome back»", name);',
  '<img src="roof.jpg" alt="«photo|two goats on a roof»">',
  "city = '«Rome|Nairobi»'",
  "say('«yes|not today»', loud);",
  "The cook shouted '«soup|dinner»' from the kitchen.",
  'let search = "«old words|»";',
  "let note = '«call me later|»';",
  'input.value = "«type here|»";',
];

/** Text between round brackets. */
export const BRACKETED: readonly string[] = [
  "resize(«100, 200|640, 480»);",
  "book_table(«2, early|6, late»)",
  "area = multiply(«a, b|width, height»)",
  "if («x > 3|lives == 0») stop();",
  "The shop («near us|on Mill Street») sells good bread.",
  "wait(«500|one_hour»);",
  "The play («two hours|all evening») begins at eight.",
  "Bring your card («the old one|not a copy») on Monday.",
  "save(«draft, true|»);",
  "start(«slow, quiet|»);",
  "refresh(«now, all|»)",
];

/** Brackets that should go with all that is in them. */
export const WITH_BRACKETS: readonly string[] = [
  "We met Olga« (my old teacher)|» at the market.",
  "The key« (the small one)|» opens the shed.",
  "Two tickets« (row 9)|» are waiting for you.",
  "The museum« (closed on Mondays)|» has a new room.",
  "The baker« (a kind man)|» gave us two rolls.",
];

/** Text between square brackets. */
export const SQUARE: readonly string[] = [
  "const sizes = [«1, 2, 3|small, large»];",
  "colours = [«red|green, blue»]",
  "let row = grid[«0|last»];",
  "days = [«1, 2|6, 7»]",
  "let found = [«a, b, c|»];",
];

/** Text between a tag and its end. */
export const TAGGED: readonly string[] = [
  "<h1>«Old news|Our garden»</h1>",
  "<li>«tea|hot chocolate»</li>",
  '<a href="/shop">«click|Go to the shop»</a>',
  "<title>«Page 1|Bird songs»</title>",
  "<p>«Text here|We open at nine.»</p>",
  "<b>«new|sold out»</b>",
];

/** A number that is too small or too big. */
export const NUMBERS: readonly string[] = [
  "There are «7|9» chairs in the small room.",
  "width: «90|100»px;",
  "The bus leaves at «15|18» minutes past the hour.",
  "let lives = «3|5»;",
  "We are «28|30» children in this class.",
  "The story begins on page «41|42».",
  "font-size: «14|16»px;",
  "level = «12|11»",
  "Bake the bread for «35|40» minutes.",
  "const seats = «60|52»;",
  "You need «4|3» lemons for the cake.",
];

/** A word that should be all capitals. */
export const CAPITALS: readonly string[] = [
  "Please do «not|NOT» feed the geese.",
  "«danger|DANGER»: deep water behind this fence.",
  "The museum is «closed|CLOSED» on Mondays.",
  "const «max|MAX» = 10;",
  "# «todo|TODO» ask Priya about the lights",
  "Your code is «abc|ABC», then the number of your house.",
];

/** The missing start of a line. */
export const STARTS: readonly string[] = [
  "«|Dear Ms Novak, »thank you for the plums.",
  "«|Reminder: »the dentist, Thursday at four",
  "«|Hello Tomas, »we found your umbrella.",
  "  «|// »playMusic(loud);",
  "    «|# »print(guess)",
  "  «|return »width * height;",
  "«|const »limit = 10;",
];

/** Lists of things that stand one under another in any order. The last one is code. */
export const LISTS: readonly (readonly string[])[] = [
  ["milk", "six eggs", "two lemons", "brown bread", "a bag of rice", "olive oil", "green tea"],
  ["a warm hat", "the tickets", "sun cream", "a good book", "walking boots", "the charger"],
  ["water the plants", "call the dentist", "wash the car", "pay the phone bill", "post the letter"],
  ["a hammer", "the long ladder", "forty screws", "a tape measure", "wood glue", "sandpaper"],
  ["one grey goat", "two donkeys", "seven hens", "an old goose", "a sheep dog"],
  ["loadMap();", "drawPlayer();", "playMusic();", "checkKeys();", "moveEnemies();", "showScore();"],
];

/** Lines that somebody forgot in their code. */
export const LEFTOVERS: readonly string[] = ['console.log("here");', "debugger;", "// delete me later", 'alert("test 1");', "sleep(5000);"];

/** Lines whose order everybody knows. */
export const IN_ORDER: readonly (readonly string[])[] = [
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  ["1. Fill the kettle", "2. Boil the water", "3. Warm the pot", "4. Add the tea", "5. Wait four minutes"],
  ["spring", "summer", "autumn", "winter"],
  ["step 1: choose a colour", "step 2: clean the wall", "step 3: paint it", "step 4: open a window"],
  ["breakfast", "lunch", "dinner"],
  ["chapter 1", "chapter 2", "chapter 3", "chapter 4"],
];

/** Blocks of lines, with what each is about. */
export const BLOCKS: readonly { about: string; lines: readonly string[] }[] = [
  { about: "the parking", lines: ["You can park behind the school.", "The gate closes at ten."] },
  { about: "the food", lines: ["Bring something to eat for four people.", "Cold food is best, there is no oven.", "Write what is in it on a card."] },
  { about: "the music", lines: ["Paulo brings his drums again.", "Please bring something for your ears."] },
  { about: "the weather", lines: ["It may rain in the afternoon.", "We have one big tent and many towels."] },
  { about: "the dogs", lines: ["Dogs are welcome in the garden.", "They must not come into the kitchen."] },
  { about: "the photos", lines: ["Jun takes the photos this year.", "Say so if you do not want to be in them."] },
  { about: "the money", lines: ["The hall costs 90 for the day.", "Pay Lucia before Friday, please.", "Children do not pay."] },
];

/** Code with a block that can be emptied. */
export const BODIES: readonly { name: string; lines: readonly string[] }[] = [
  { name: "greet", lines: ["function greet(name) {", "  let text = welcome;", "  text += name;", "  show(text);", "}"] },
  { name: "reset", lines: ["function reset() {", "  score = 0;", "  lives = 3;", "  level = 1;", "  draw();", "}"] },
  { name: "tidy", lines: ["void tidy() {", "  closeDoors();", "  washCups();", "  lightsOff();", "}"] },
  { name: ".note", lines: [".note {", "  color: black;", "  margin: 4px;", "  padding: 8px;", "}"] },
];

/** A word that stands in one text many times, and one to put in its place. */
export const REPEATED: readonly { old: string; new: string; lines: readonly string[] }[] = [
  { old: "fish", new: "bird", lines: ["one fish, two fish, red fish", "a fish on a bicycle", "no fish at all, only a boot"] },
  { old: "tea", new: "soup", lines: ["hot tea in the morning, cold tea at night", "tea for two", "more tea, less talk", "the tea is ready"] },
  { old: "item", new: "book", lines: ["for (const item of list) sell(item);", "return item.price;", "log(item, item.name);"] },
  { old: "door", new: "gate", lines: ["The red door is next to the green door.", "Close the door, please.", "Who left the door open?", "This door is new."] },
  { old: "row", new: "line", lines: ["row = first(row, 2)", "print(row)", "save(row, name)", "count(row)"] },
  { old: "Tim", new: "Ana", lines: ["Tim sits beside Tim's mother.", "Ask Tim about the boat.", "The boat is not Tim's.", "Tim only looks after it."] },
  { old: "big", new: "small", lines: ["a big house with a big garden", "a big dog in the big garden", "one big, happy family"] },
  { old: "box", new: "bag", lines: ["Put the box beside the other box.", "This box is empty, that box is full.", "Whose box is it?"] },
  { old: "price", new: "cost", lines: ["if (price > 10) price = 10;", "show(price, name);", "save(price);", "return price;"] },
  { old: "cat", new: "dog", lines: ["My cat likes your cat.", "Your cat likes my bird.", "The cat sleeps. The cat wakes up."] },
];

/** Two gaps in one line: something to add in the middle, and something at the end. */
export const TWO_GAPS: readonly string[] = [
  "We need «|more »milk«| today»",
  "Bring the «|red »cups«| too»",
  "Call «|Aunt »Rosa«| at six»",
  "Close the «|big »window«| tonight»",
  "Feed the «|two »cats«| first»",
  "Wash the «|blue »shirts«| by hand»",
  "Ask «|old »Jonas«| again»",
  "Buy «|some »bread«| for Mei»",
];

/** Lines that begin with the same wrong word, and the right one. */
export const SAME_STARTS: readonly { old: string; new: string; rest: readonly string[] }[] = [
  { old: "red", new: "blue", rest: ["chair", "table", "lamp", "carpet"] },
  { old: "Monday", new: "Friday", rest: ["swimming", "piano lesson", "dinner with Olu", "football"] },
  { old: "let", new: "const", rest: ["width = 40;", "height = 30;", "name = first;", "speed = 2;"] },
  { old: "two", new: "four", rest: ["eggs", "tomatoes", "onions", "lemons"] },
  { old: "public", new: "private", rest: ["int age;", "int size;", "String name;", "String town;"] },
  { old: "small", new: "large", rest: ["coffee", "tea with milk", "orange juice", "soup"] },
];
