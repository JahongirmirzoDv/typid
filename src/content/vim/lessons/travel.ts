import type { VimLessons } from "../types";

/** The long text of "What you see". Every line starts in column 1, so H, M and L land in the same place in every Vim. */
const BOAT = `RIVER BOAT 7: SUMMER TIMETABLE
Going up the river, every day from May to September
05:50  Harbour         the captain makes tea
06:10  Old Mill        fishermen get on
06:25  Reed Island     look for the grey herons
06:40  Potter's Quay   clay cups for sale
06:55  Two Bridges     change here for tram 4
07:15  Lime Kiln       steep stairs
07:30  Swan Meadow     cows on the path
07:50  Ferry Street    school children get on
08:05  Glove Factory   closed since 1968
08:20  Weaver's Lane   market on Saturday
08:35  Stone Lion      photo stop, two minutes
08:55  Upper Lock      the boat rises four metres
09:20  Heron Point     only on request
09:35  Plum Orchard    ripe in August
09:50  Bell Tower      it rings when we pass
10:10  Lantern Inn     lunch for the crew
10:30  Quiet Bay       swimming, if you are quick
10:45  Beaver Dam      please do not feed them
11:00  Saw Mill        smells of fresh wood
11:20  Hermit's Hut    nobody has seen him yet
11:40  Echo Rock       shout once, listen twice
12:00  Mountain Lake   last stop, the boat rests
Going down the river, every day from May to September
12:45  Mountain Lake   take a warm jacket
13:05  Echo Rock       shout again
13:25  Hermit's Hut    wave, just in case
13:45  Saw Mill        ice cream at the gate
14:00  Beaver Dam      they are asleep now
14:15  Quiet Bay       swimming, second chance
14:35  Lantern Inn     cake until it is gone
14:55  Bell Tower      open until five
15:10  Plum Orchard    baskets at the pier
15:25  Heron Point     only on request
15:50  Upper Lock      the boat sinks four metres
16:10  Stone Lion      evening light, best photos
16:25  Weaver's Lane   shops close at six
16:40  Glove Factory   still closed
16:55  Ferry Street    school children go home
17:15  Swan Meadow     the cows go home, too
17:30  Lime Kiln       steep stairs, now in the dark
17:50  Two Bridges     last tram at 23:10
18:05  Potter's Quay   cups are half price now
18:20  Reed Island     herons again
18:35  Old Mill        fishermen get off
18:55  Harbour         the captain washes the cups
NOTES FOR PASSENGERS
Children under six travel free.
A bicycle costs as much as a child.
Dogs are welcome if they like water.
Buy your ticket from the captain, not from the cook.
On request means: tell us ten minutes before.
If the river is too high, we stay in the harbour.
If the river is too low, you walk and we carry the boat.
Lost things are kept in the red box for one year.
The red box now holds eleven umbrellas and one trumpet.
Is the trumpet yours? Please ask, and then please play.
We wish you a slow journey.`;

/** The settings file of the check of "What you see". */
const GREENHOUSE = `# Settings of the greenhouse in Rosa's garden
name = Glass House 1
place = Valdivia
language = es
clock = 24h
# light
lamps = 12
lamps_on = 05:30
lamps_off = 20:00
lamp_colour = warm
curtain = automatic
curtain_down = 19:30
cloud_sensor = on
# water
pump = small
water_at = 06:00
water_minutes = 8
second_water_at = 18:00
second_water_minutes = 4
rain_tank = on
tank_litres = 900
tank_warning = 100
mist = on
mist_every = 40
mist_seconds = 15
# air
window_opens_at = 26
window_closes_at = 21
fan = on
fan_speed = 2
fan_night_speed = 1
humidity_low = 55
humidity_high = 80
heater = on
heater_below = 12
heater_max = 18
# beds
bed_1 = tomatoes
bed_2 = tomatoes
bed_3 = chillies
bed_4 = basil
bed_5 = lettuce
bed_6 = empty
soil_check = daily
feed_every = 14
feed_type = seaweed
# door
door_lock = on
door_code_length = 6
door_open_warning = 10
cat_flap = on
cat_name = Pistacho
# messages
send_to = rosa
send_also_to = nobody
morning_report = on
evening_report = on
report_time = 07:15
report_photo = on
alarm_sound = frog
alarm_volume = 6
quiet_from = 22:00
quiet_until = 06:30
# storage
keep_days = 365
save_every = 5
backup = on
backup_day = Sunday
# end of the settings`;

/** The long text of "Come back". */
const PLAY = `THE KEY TO THE LIGHTHOUSE
A small play in one act

PEOPLE
Ingibjorg, keeper of the lighthouse, 71 years old
Themba, her grandson, 12 years old
Captain Szczepanski, who is lost
A seagull

THINGS ON THE STAGE
a table with two cups
a brass telescope
a very old radio
a window, and behind it the sea

SCENE 1
It is evening. The wind is loud.

INGIBJORG: It is nearly dark. Where is the key?
THEMBA: Which key, Grandma?
INGIBJORG: The key to the lamp room. It was on the table.
THEMBA: There are only cups on the table.
INGIBJORG: Then look under the cups.
THEMBA: There is tea under the cups. No key.
The seagull laughs outside.

INGIBJORG: No key, no lamp. No lamp, no ships.
THEMBA: Maybe there are no ships tonight.
The radio begins to crackle.

SCENE 2
The same room. It is quite dark now.

CAPTAIN: Hello? Is anybody there? I see no light.
THEMBA: Hello! This is the lighthouse.
CAPTAIN: You do not look like a lighthouse.
THEMBA: We have lost the key.
CAPTAIN: And I have lost the harbour. Good evening.
INGIBJORG: Ask him what he can see.
THEMBA: Captain, what can you see?
CAPTAIN: Black. More black. A white bird.
INGIBJORG: A white bird? What is it doing?
CAPTAIN: It sits on my ship and eats something shiny.
THEMBA: Shiny?
INGIBJORG: Shiny!

SCENE 3
At the window. A small light moves on the water.

CAPTAIN: Your bird does not want to give it back.
THEMBA: Offer it some bread, Captain.
CAPTAIN: It wants cheese.
INGIBJORG: That is my seagull. He always wants cheese.
CAPTAIN: Now he has my cheese, and I have your key.
THEMBA: But the key is there, and the lamp is here.
INGIBJORG: Themba, open the window. Hold up the lantern.
THEMBA: Captain, can you see a small light?
CAPTAIN: I see it. It is dancing.
THEMBA: That is me. I am cold.
CAPTAIN: Dance on, my boy. I am coming.

SCENE 4
The lamp room. Everybody is there, the seagull too.

INGIBJORG: Turn the key, Themba.
A great white light goes over the sea.
THEMBA: Now everybody can find the harbour.
CAPTAIN: I like it better here. Is there more tea?
INGIBJORG: Under the cups, Captain. Under the cups.

THE END`;

/** The program of the check of "Come back". */
const KIOSK = `// The ticket machine of a small cinema.

const ADULT_PRICE = 9.5;
const CHILD_PRICE = 6;
const GLASSES_PRICE = 1.5;
const MAX_SEATS_PER_ORDER = 8;

const films = [
  { title: "Paper Whale", room: 1, free: 42, is3D: true },
  { title: "Baku Nights", room: 2, free: 17, is3D: false },
  { title: "My Robot Aunt", room: 3, free: 0, is3D: true },
];

function findFilm(title) {
  for (const film of films) {
    if (film.title === title) {
      return film;
    }
  }
  return null;
}

function priceOf(film, adults, children) {
  let price = adults * ADULT_PRICE;
  price += children * CHILD_PRICE;
  if (film.is3D) {
    price += (adults + children) * GLASSES_PRICE;
  }
  return price;
}

function canSell(film, seats) {
  if (seats < 1) {
    return false;
  }
  if (seats > MAX_SEATS_PER_ORDER) {
    return false;
  }
  return seats <= film.free;
}

function sell(title, adults, children) {
  const film = findFilm(title);
  if (film === null) {
    return "We do not show that film.";
  }
  const seats = adults + children;
  if (!canSell(film, seats)) {
    return "There are not enough seats.";
  }
  film.free -= seats;
  const price = priceOf(film, adults, children);
  return printTicket(film, seats, price);
}

function printTicket(film, seats, price) {
  const lines = [];
  lines.push("*** CINEMA AURORA ***");
  lines.push(film.title);
  lines.push("Room " + film.room);
  lines.push("Seats: " + seats);
  lines.push("Total: " + price.toFixed(2));
  lines.push("Enjoy the film!");
  return lines.join(" | ");
}

console.log(sell("Paper Whale", 2, 1));
console.log(sell("My Robot Aunt", 1, 0));
console.log(sell("Baku Nights", 1, 3));`;

/** The long text of "Leave a mark". */
const COOKBOOK = `THE FAMILY COOKBOOK
Written down by Auntie Folake, so that nobody forgets

SHOPPING FOR THE WEEK
rice, 2 kg
onions, 8
tomatoes, 12
red peppers, 4
eggs, 10
flour, 1 kg
butter
milk, 3 bottles
ginger

JOLLOF RICE
For six people, or for two hungry ones.
Fry two onions in oil until they are golden.
Add six tomatoes and two red peppers, all cut small.
Add salt, thyme and one hot pepper.
Cook it slowly for twenty minutes.
Wash three cups of rice and put them in.
Add water until the rice is just covered.
Put the lid on and do not look for half an hour.
Everybody will ask when it is ready. Say: soon.

PANCAKES
For Sunday morning.
Mix two eggs, a cup of flour and a cup of milk.
Let the bowl stand for ten minutes.
Melt some butter in a flat pan.
Pour in a little, and turn it when it stops shining.
The first one is always ugly. The cook eats it.

PEPPER SOUP
Good against rain and bad news.
Boil one chicken in three litres of water.
Add ginger, garlic and two hot peppers.
Add a spoon of salt.
Cook it for an hour with the lid half open.
Take out the bones before the children come.
Drink it from a cup if you have a cold.

GINGER BISCUITS
They stay good for a month. They never last a day.
Mix butter and sugar with your hands.
Add one egg, flour and two spoons of ginger.
Roll small balls and press them flat.
Bake them for twelve minutes.
They are soft at first. Wait, and they get hard.

THINGS I LEARNED
Salt goes in late.
A sharp knife is safer than a dull one.
Cook for one person more than you have invited.
Clean the kitchen while the pot is boiling.
If it burns, open the window and order pizza.

WHO LIKES WHAT
Tunde: no fish
Mei: more ginger
Little Ayo: pancakes, only pancakes
Grandpa: everything, twice`;

const BISCUITS = COOKBOOK.split("\n").slice(42, 49).join("\n");

/** The long text of the check of "Leave a mark". */
const DIARY = `BY BICYCLE FROM TASHKENT TO THE SEA
Diary of Hana and Mateus

Day 1
We left at six, before the heat.
The road was flat and smelled of melons.
Mateus forgot his helmet and rode back for it.
We slept behind a tea house.
Distance: 61 km

Day 2
Wind from the front, all day long.
A boy on a donkey was faster than we were.
He waved and gave us two apples.
Distance: 38 km

Day 3
The first mountain. I pushed, Mateus sang.
At the top there was a small shop with one lamp.
The owner showed us photos of his nine cats.
Distance: 44 km

Day 4
Rain. We stayed in the tent and played cards.
Hana won every game but one.
Distance: 0 km

Day 5
Everything was wet, and everything smelled of sheep.
We crossed the river on an old bridge.
On the other side the sun came out.
We put our socks on a wall, and a goat ate one.
Distance: 52 km

Day 6
Downhill! Two hours without a single push.
We sang so loudly that the dogs ran away.
In the evening we repaired a tyre by torchlight.
Distance: 97 km

Day 7
Rest day in a small town with a big market.
We bought bread, cheese, a sock and a new map.
The old map had a hole where we wanted to go.
Distance: 6 km

Day 8
A long straight road through cotton fields.
A truck driver stopped and gave us cold water.
He said the sea was not far. He was wrong.
Distance: 88 km

Day 9
We saw salt on the ground, white like snow.
Mateus tasted it. It was salt.
Distance: 73 km

Day 10
The sea! It was grey and cold and wonderful.
We put the front wheels in the water.
Then we sat down and did not say anything.
Distance: 41 km

What we would take again: the cards, the lamp
What we would leave at home: the second pan
What we needed most: other people`;

/** The first text of the stage check. */
const FESTIVAL = `LANTERN FESTIVAL ON THE HILL
Three days, four stages, one very long table

FRIDAY
16:00  Gate opens       bring your ticket and a cup
17:00  River Stage      children's choir from Dakar
18:00  Oak Stage        two sisters and one cello
19:00  Long Table       soup for everybody
20:30  River Stage      drums from Salvador
22:00  The Hill         we light the first lanterns
23:00  Tent             quiet stories, loud snoring

SATURDAY
08:00  Long Table       bread, honey, black coffee
09:30  Oak Stage        yoga for stiff people
10:30  Tent             make your own lantern
12:00  Kitchen          learn to fold dumplings
13:00  Long Table       we eat the dumplings
14:30  River Stage      brass band from Guča
15:30  Oak Stage        the slowest race in the world
16:30  Tent             a talk about owls
17:30  Small Stage      open for everybody, be brave
19:00  Long Table       curry, mild and not mild
20:30  River Stage      Aminata and the Night Bus
22:30  The Hill         a thousand lanterns
23:30  Tent             card games

SUNDAY
09:00  Long Table       what is left from Saturday
10:00  Oak Stage        songs without words
11:00  Small Stage      winners of the slow race
12:00  River Stage      everybody sings
13:00  The Hill         we collect the lanterns
14:00  Gate closes      thank you, and good night

THE TEAM
Tickets: Leila Haddad
Kitchen: Paulo Nunes
Music: Rukmini Iyer
Lanterns: Sven Dahl
First aid: Dr. Amara Conteh
Lost children and lost shoes: Mrs. Pham
Weather: nobody, sadly

GOOD TO KNOW
The last bus leaves at 00:15 from the lower gate.
Water is free. Take as much as you like.
Dogs may come, but not into the kitchen.
If you find a red scarf, it belongs to Sven.
If it rains, the River Stage moves into the tent.
Please take your lantern home.`;

/** The program of the stage check. */
const LIBRARY = `# A small program for a school library.
from datetime import date, timedelta

DAYS_TO_KEEP = 14
PRICE_PER_DAY = 0.10
MAX_BOOKS = 5

books = {
    "Maps of the Moon": None,
    "The Baker of Fez": None,
    "How Bees Vote": None,
    "Knots and Ropes": None,
}

readers = {}


def add_reader(name):
    if name in readers:
        return "We know you already."
    readers[name] = []
    return "Welcome, " + name


def lend(title, name, today):
    if title not in books:
        return "We do not have that book."
    if books[title] is not None:
        return "Somebody else is reading it."
    if len(readers[name]) >= MAX_BOOKS:
        return "You have enough to read."
    books[title] = today + timedelta(days=DAYS_TO_KEEP)
    readers[name].append(title)
    return "Bring it back on " + str(books[title])


def give_back(title, name, today):
    due = books[title]
    books[title] = None
    readers[name].remove(title)
    late = (today - due).days
    if late <= 0:
        return "Thank you!"
    return "That makes " + str(late * PRICE_PER_DAY)


def print_shelf():
    for title, due in sorted(books.items()):
        if due is None:
            print(title, "is here")
        else:
            print(title, "comes back on", due)


print(add_reader("Wanjiru"))
print(add_reader("Tomasz"))
start = date(2031, 3, 3)
print(lend("How Bees Vote", "Wanjiru", start))
print(lend("How Bees Vote", "Tomasz", start))
later = start + timedelta(days=17)
print(give_back("How Bees Vote", "Wanjiru", later))
print_shelf()`;

/** The text with the cursor where "▮" stands in `place`. */
const at = (text: string, place: string): string => text.replace(place.replace("▮", ""), () => place);
/** The text with one piece of it changed. */
const swap = (text: string, old: string, next: string): string => text.replace(old, () => next);

export const lessons: VimLessons = {
  "vim-screen": [
    {
      kind: "read",
      title: "High, middle, low",
      instruction: "Read this, then watch the cursor and the page.",
      blocks: [
        { type: "p", text: "Your eyes find a line on the screen long before your cursor is there. Three capital letters take it to what you see: the highest line, the middle line, the lowest line." },
        { type: "keys", keys: ["H", "M", "L"] },
        { type: "p", text: "`Ctrl-f` turns a whole page forward, `Ctrl-b` a page back. Two lines stay on the screen, so you know where you were." },
        { type: "p", text: "`zz` moves the page and not the cursor: your line comes to the middle. `zt` puts it at the top, `zb` at the bottom." },
        { type: "tip", text: "In your own Vim, H and L stop five lines from the edge. That is no mistake: Vim likes to keep five lines around the cursor in view." },
      ],
    },
    {
      kind: "watch",
      title: "Watch: the cursor moves",
      instruction: "Look at the line numbers on the left.",
      start: BOAT,
      beats: [
        { keys: "L", say: "Low: the bottom line on the screen." },
        { keys: "M", say: "Middle: the line in the middle of the screen." },
        { keys: "H", say: "High: the top line on the screen." },
        { keys: "<C-f>", say: "f for forward: the next page. Lines 19 and 20 are still there, now at the top." },
        { keys: "<C-b>", say: "b for back: the page before." },
      ],
    },
    {
      kind: "watch",
      title: "Watch: the page moves",
      instruction: "The cursor stays on its line. Look at the text around it.",
      start: BOAT,
      beats: [
        { keys: "/Echo<CR>", say: "A search. The line is found, but it is at the bottom edge, and you cannot see what comes after it." },
        { keys: "zz", say: "This line to the middle. Now you see about ten lines above it and below it." },
        { keys: "zt", say: "t for top: this line to the top edge. Good for reading on from here." },
        { keys: "zb", say: "b for bottom: this line to the bottom edge. Good for seeing what came before." },
      ],
    },
    {
      kind: "fingers",
      title: "Three small groups",
      instruction: "Say the words while you press: high, middle, low. Forward, back. Middle.",
      skills: ["screen-lines", "full-page", "scroll-to"],
      times: 4,
    },
    {
      kind: "do",
      title: "With the keys shown",
      instruction: "Follow the keys that light up.",
      hint: "guided",
      tasks: [
        {
          say: "The boat is at Beaver Dam at 10:45. Go to that line, the bottom one on the screen.",
          start: BOAT,
          goal: at(BOAT, "▮10:45  Beaver Dam"),
          best: "L",
          skills: ["screen-lines"],
        },
        {
          say: "You have read this page. Turn to the next one.",
          start: BOAT,
          goal: BOAT,
          top: 19,
          best: "<C-f>",
          skills: ["full-page"],
        },
        {
          say: "You are on the bottom line. Bring this line to the middle of the screen, to see what comes after it.",
          start: BOAT,
          goal: at(BOAT, "▮10:45  Beaver Dam"),
          before: "L",
          top: 11,
          best: "zz",
          skills: ["scroll-to"],
        },
      ],
    },
    {
      kind: "do",
      title: "Now by yourself",
      instruction: "Look at the screen first, then move. The keys are there if you ask for them.",
      hint: "prompted",
      tasks: [
        {
          say: "The line in the middle of the screen, 07:50 Ferry Street, stands there twice. Delete one of them.",
          start: swap(BOAT, "07:50  Ferry Street    school children get on\n", "07:50  Ferry Street    school children get on\n07:50  Ferry Street    school children get on\n"),
          goal: BOAT,
          best: "Mdd",
          skills: ["screen-lines", "delete-line"],
          why: "You see that it is in the middle, so say that. No counting, no line number to read.",
        },
        {
          say: "You are at the end of the timetable. Turn one page back.",
          start: BOAT,
          goal: BOAT,
          before: "G",
          top: 22,
          best: "<C-b>",
          skills: ["full-page"],
        },
        {
          say: "You need a boat home. Put the line Going down the river at the top of the screen.",
          start: BOAT,
          goal: at(BOAT, "▮Going down the river"),
          before: "/Going down<CR>",
          top: 25,
          best: "zt",
          skills: ["scroll-to"],
          why: "Now the whole screen is filled with the part you want to read.",
        },
        {
          say: "Turn to the next page. Its top line, Old Pier, was taken by a flood: delete it.",
          start: swap(BOAT, "10:30  Quiet Bay       swimming, if", "10:25  Old Pier        gone since the flood\n10:30  Quiet Bay       swimming, if"),
          goal: BOAT,
          best: "<C-f>dd",
          skills: ["full-page", "delete-line"],
          why: "After Ctrl-f the cursor waits on the top line of the new page.",
        },
        {
          say: "The top line on the screen, Quiet Bay, needs a note. Add (cold!) at its end, after a space.",
          start: BOAT,
          goal: swap(BOAT, "swimming, if you are quick", "swimming, if you are quick (cold!)"),
          before: "<C-f>L",
          best: "HA (cold!)<Esc>",
          skills: ["screen-lines", "append-line"],
        },
      ],
    },
    {
      kind: "ask",
      title: "Cursor or page?",
      instruction: "Pick the right answer.",
      questions: [
        {
          ask: "On the screen you see lines 41 to 60 of a long file. Where does `L` take you?",
          choices: ["To line 60", "To the last line of the file", "To line 41"],
          answer: 0,
          why: "H, M and L know only what is on the screen. G is the key for the last line of the file.",
          skills: ["screen-lines"],
        },
        {
          ask: "What does `zz` do with the cursor?",
          choices: ["It stays on its line, and the page moves", "It goes to the line in the middle", "It goes to the end of the file"],
          answer: 0,
          why: "zz, zt and zb move the page. To go to the line in the middle, press M.",
          skills: ["scroll-to"],
        },
        {
          ask: "In your own Vim you press `L`, and the cursor stops five lines above the bottom edge. What went wrong?",
          choices: ["Nothing: Vim keeps five lines in view", "The file ends there", "Caps Lock is on"],
          answer: 0,
          why: "Vim likes to show you what comes next. A setting named scrolloff says how many lines.",
          skills: ["screen-lines"],
        },
        {
          ask: "You press `Ctrl-f` and then `Ctrl-b`. What do you see?",
          choices: ["The page you came from", "The page after the next one", "The start of the file"],
          answer: 0,
          why: "One page forward, one page back.",
          skills: ["full-page"],
        },
      ],
    },
    {
      kind: "do",
      title: "See it, or know it?",
      instruction: "No keys shown now. For a place that you do not see there is another way.",
      hint: "unaided",
      tasks: [
        {
          say: "Take the bottom line on the screen, and make it the top line.",
          start: BOAT,
          goal: at(BOAT, "▮10:45  Beaver Dam"),
          top: 20,
          best: "Lzt",
          skills: ["scroll-to", "screen-lines"],
        },
        {
          say: "Somebody wants to buy baskets. Find that word in the timetable and go there.",
          start: BOAT,
          goal: at(BOAT, "▮baskets at the pier"),
          best: "/bask<CR>",
          skills: ["search"],
          why: "You know the word but not the place, so search. H, M and L are for what you see.",
        },
        {
          say: "The notes start at the top of the screen. Bring this line to the bottom, to see the last boats above it.",
          start: BOAT,
          goal: at(BOAT, "▮NOTES FOR PASSENGERS"),
          before: "48Gzt",
          top: 29,
          best: "zb",
          skills: ["scroll-to"],
        },
        {
          say: "You know the first two pages already. Turn two pages.",
          start: BOAT,
          goal: BOAT,
          top: 37,
          best: "<C-f><C-f>",
          skills: ["full-page"],
          why: "Ctrl-d goes only half a page, so you would press it twice as often.",
        },
      ],
    },
    {
      kind: "check",
      title: "Check",
      instruction: "A new file, no help. Look at the screen before you press anything.",
      tasks: [
        {
          say: "Three settings are switched off by a # in front: the top, the middle and the bottom line on the screen. Delete the three #.",
          start: swap(swap(swap(GREENHOUSE, "second_water_minutes", "#second_water_minutes"), "window_closes_at", "#window_closes_at"), "bed_1", "#bed_1"),
          goal: GREENHOUSE,
          before: "<C-f>5j",
          best: "HxMxLx",
          skills: ["screen-lines", "delete-char"],
          why: "Three places, three letters. You never had to read a line number.",
        },
        {
          say: "The part about the beds is two pages further on. Turn two pages.",
          start: GREENHOUSE,
          goal: at(GREENHOUSE, "▮# beds"),
          top: 37,
          best: "<C-f><C-f>",
          skills: ["full-page"],
        },
        {
          say: "You are on the line bed_1, at the bottom edge. Bring it to the middle, to see the other beds.",
          start: GREENHOUSE,
          goal: at(GREENHOUSE, "▮bed_1"),
          before: "<C-f>L",
          top: 29,
          best: "zz",
          skills: ["scroll-to"],
        },
        {
          say: "The rain tank has a hole. In the bottom line on the screen, change on to empty.",
          start: GREENHOUSE,
          goal: swap(GREENHOUSE, "rain_tank = on", "rain_tank = empty"),
          best: "L$ciwempty<Esc>",
          skills: ["screen-lines", "line-end", "change-word"],
        },
        {
          say: "You are at the end of the file. Turn one page back.",
          start: GREENHOUSE,
          goal: GREENHOUSE,
          before: "G",
          top: 32,
          best: "<C-b>",
          skills: ["full-page"],
        },
        {
          say: "Find quiet_from, and put that line at the top of the screen.",
          start: GREENHOUSE,
          goal: at(GREENHOUSE, "▮quiet_from"),
          top: 62,
          best: "/quiet<CR>zt",
          skills: ["scroll-to", "search"],
        },
      ],
      questions: [
        {
          ask: "Which keys bring the line you are on to the top of the screen?",
          choices: ["`zt`", "`H`", "`gg`"],
          answer: 0,
          why: "H would take the cursor to another line. zt keeps the cursor and moves the page.",
          skills: ["scroll-to"],
        },
        {
          ask: "What is the way to the line in the middle of what you see?",
          choices: ["`M`", "`zz`", "`m`"],
          answer: 0,
          why: "Capital M, for middle. zz brings your line to the middle, and a small m sets a mark: that comes soon.",
          skills: ["screen-lines"],
        },
      ],
    },
  ],

  "vim-jumps": [
    {
      kind: "read",
      title: "The way back",
      instruction: "Read this, then watch it happen.",
      blocks: [
        { type: "p", text: "You are writing on page 40, and you need a name from page 1. Going there is easy. But where were you before? Vim remembers." },
        { type: "keys", keys: ["Ctrl", "o"] },
        { type: "p", text: "`Ctrl-o` takes you back to where you were before the jump, to the exact letter. Press it again, and you go one more jump back. `Ctrl-i` goes forward again. Think of o for old." },
        { type: "p", text: "Two backticks also take you to the place before the last jump. Press them again, and you are back here. So you can look at two places in turn. The backtick is a small slanted sign, on many keyboards left of the 1." },
        { type: "tip", text: "A jump is a long move: a search, `G`, `gg`, `}`. Small steps and turned pages do not count, so Ctrl-o does not know about them." },
      ],
    },
    {
      kind: "watch",
      title: "Watch: who is the captain?",
      instruction: "See somebody look up a name, and come back twice.",
      start: at(PLAY, "I have ▮your key."),
      beats: [
        { keys: "gg", say: "To the top of the play, to look up a name. That is a jump." },
        { keys: "/Szcz<CR>", say: "Search for the captain. There he is. That is a second jump." },
        { keys: "<C-o>", say: "One jump back: the top of the play." },
        { keys: "<C-o>", say: "One more jump back: scene 3, on the exact letter where we began." },
        { keys: "<C-i>", say: "Forward again: the top of the play." },
      ],
    },
    {
      kind: "fingers",
      title: "Back and forward",
      instruction: "The letters o and i are neighbours. Press the backtick twice. If nothing appears, your keyboard waits for one more key: press Space.",
      skills: ["jump-back", "last-jump"],
      times: 4,
    },
    {
      kind: "do",
      title: "With the keys shown",
      instruction: "Follow the keys that light up.",
      hint: "guided",
      tasks: [
        {
          say: "You were at the word shiny in scene 2 and looked at the title. Go back to shiny.",
          start: at(PLAY, "something ▮shiny."),
          goal: at(PLAY, "something ▮shiny."),
          before: "gg",
          best: "<C-o>",
          skills: ["jump-back"],
        },
        {
          say: "Compare two places: you came from the list of people and are at the end now. Go back to the captain.",
          start: at(PLAY, "Captain ▮Szczepanski"),
          goal: at(PLAY, "Captain ▮Szczepanski"),
          before: "G",
          best: "``",
          skills: ["last-jump"],
        },
      ],
    },
    {
      kind: "do",
      title: "Now by yourself",
      instruction: "Each task says where you came from. The keys are there if you ask for them.",
      hint: "prompted",
      tasks: [
        {
          say: "You searched twice and want to be where you began. Go two jumps back, to the word lantern in scene 3.",
          start: at(PLAY, "Hold up the ▮lantern."),
          goal: at(PLAY, "Hold up the ▮lantern."),
          before: "/lamp room<CR>/radio<CR>",
          best: "<C-o><C-o>",
          skills: ["jump-back"],
          why: "Each press takes you one jump further back. You did not have to remember a line number.",
        },
        {
          say: "You went back one jump too far. Go forward again, to the word Shiny! that Ingibjorg says.",
          start: at(PLAY, "Where is ▮the key?"),
          goal: at(PLAY, "INGIBJORG: ▮Shiny!"),
          before: "/Shiny!<CR>/Dance on<CR><C-o><C-o>",
          best: "<C-i>",
          skills: ["jump-back"],
        },
        {
          say: "Two words have one s too many: lighthousse, here, and cheesse, where you came from. Make both right.",
          start: swap(swap(PLAY, "It wants cheese.", "It wants chee▮sse."), "like a lighthouse.", "like a lighthousse."),
          goal: PLAY,
          before: "?ousse<CR>3l",
          best: "x``x",
          skills: ["last-jump", "delete-char"],
          why: "Two backticks go to the other place, on the exact letter. Press them again, and you would be back.",
        },
      ],
    },
    {
      kind: "ask",
      title: "Is it a jump?",
      instruction: "Pick the right answer.",
      questions: [
        {
          ask: "You press `j` three times, and then `Ctrl-o`. Where is the cursor?",
          text: "▮Monday\nTuesday\nWednesday\nThursday",
          choices: ["Still on Thursday", "On Monday", "On Wednesday"],
          answer: 0,
          why: "Small steps are not jumps, so there is nothing to go back to. After 3j it would be the same.",
          skills: ["jump-back"],
          runs: { keys: "jjj<C-o>", gives: "Monday\nTuesday\nWednesday\n▮Thursday" },
        },
        {
          ask: "You press `G`, then two backticks, and then two backticks again. Where is the cursor?",
          text: "▮red\nblue\ngreen\ngrey",
          choices: ["On grey", "On red", "On green"],
          answer: 0,
          why: "The first time they take you back to red. The second time they take you to grey again.",
          skills: ["last-jump"],
          runs: { keys: "G````", gives: "red\nblue\ngreen\n▮grey" },
        },
        {
          ask: "You read down with `Ctrl-d` for five pages. Will `Ctrl-o` bring you back to where you began?",
          choices: ["No, turning pages is not a jump", "Yes, with one press", "Yes, with five presses"],
          answer: 0,
          why: "Vim remembers the place before a search, gg, G or }. If you want to come back after reading, set a mark: that is the next lesson.",
          skills: ["jump-back"],
        },
      ],
    },
    {
      kind: "do",
      title: "Back, or on?",
      instruction: "No keys shown now. Do you want an old place or a new one?",
      hint: "unaided",
      tasks: [
        {
          say: "Themba is 13 now. Change his 12 in the list of people, and come back to where you are.",
          start: at(PLAY, "Dance on, ▮my boy."),
          goal: swap(at(PLAY, "Dance on, ▮my boy."), "12 years old", "13 years old"),
          best: "/12<CR>lr3<C-o>",
          also: ["/12<CR>ciw13<Esc><C-o>"],
          skills: ["jump-back", "search", "replace-char"],
          why: "Go there, change it, come back. The search also goes on from the top, and Ctrl-o knows where you were.",
        },
        {
          say: "You searched for seagull. Go on to the next place with that word.",
          start: PLAY,
          goal: at(PLAY, "The ▮seagull laughs"),
          before: "/seagull<CR>",
          best: "n",
          skills: ["search-next"],
          why: "You want a new place, so n. Ctrl-o would take you back to where you began.",
        },
        {
          say: "The first scene says SCENE 11, and the one you came from says SCENE 22. Make them SCENE 1 and SCENE 2.",
          start: swap(swap(PLAY, "SCENE 2", "SCENE 2▮2"), "SCENE 1", "SCENE 11"),
          goal: PLAY,
          before: "?E 11<CR>$",
          best: "x``x",
          skills: ["last-jump", "delete-char"],
        },
      ],
    },
    {
      kind: "check",
      title: "Check",
      instruction: "A new file, no help. This is what reading a program is like.",
      tasks: [
        {
          say: "You looked at the function priceOf. Go back to the place where sell uses it.",
          start: at(KIOSK, "const price = ▮priceOf(film"),
          goal: at(KIOSK, "const price = ▮priceOf(film"),
          before: "/function priceOf<CR>",
          best: "<C-o>",
          skills: ["jump-back"],
        },
        {
          say: "You followed two names, one after the other. Go back to where you began, two jumps ago: the word film in canSell(film, seats).",
          start: at(KIOSK, "canSell(▮film, seats))"),
          goal: at(KIOSK, "canSell(▮film, seats))"),
          before: "/function canSell<CR>/MAX_SEATS<CR>",
          best: "<C-o><C-o>",
          skills: ["jump-back"],
        },
        {
          say: "Children pay 7 now. Go to where CHILD_PRICE is set, change 6 to 7, and come back to where you are.",
          start: at(KIOSK, "children * CHILD_PR▮ICE"),
          goal: swap(at(KIOSK, "children * CHILD_PR▮ICE"), "CHILD_PRICE = 6", "CHILD_PRICE = 7"),
          best: "#f6r7<C-o>",
          skills: ["jump-back", "star", "find", "replace-char"],
          why: "# finds the name further up, and Ctrl-o brings you home. The change in between does no harm.",
        },
        {
          say: "One bracket is too many here, and one at the place you came from. Delete both.",
          start: swap(swap(KIOSK, "seats, price);", "seats, price▮));"), "findFilm(title);", "findFilm(title));"),
          goal: KIOSK,
          before: "?title));<CR>f)",
          best: "x``x",
          skills: ["last-jump", "delete-char"],
        },
        {
          say: "You went back too far. Go one jump forward, to the function findFilm.",
          start: at(KIOSK, "const ▮films"),
          goal: at(KIOSK, "▮function findFilm"),
          before: "/function findFilm<CR>/function sell<CR><C-o><C-o>",
          best: "<C-i>",
          skills: ["jump-back"],
        },
      ],
      questions: [
        {
          ask: "You searched for a word far away and read it. How do you get back to where you were?",
          choices: ["`Ctrl-o`", "`u`", "`Ctrl-u`"],
          answer: 0,
          why: "u takes back a change, and you changed nothing. Ctrl-o takes back a jump.",
          skills: ["jump-back"],
        },
        {
          ask: "Two backticks take you back. What do they do when you press them once more?",
          choices: ["They take you to the place you just left", "They go one jump further back", "Nothing"],
          answer: 0,
          why: "They go back and forth between two places. To go further back, press Ctrl-o.",
          skills: ["last-jump"],
        },
      ],
    },
  ],

  "vim-marks": [
    {
      kind: "read",
      title: "A letter for a place",
      instruction: "Read this, then watch it happen.",
      blocks: [
        { type: "p", text: "Ctrl-o knows only where you came from. With a mark you choose the place yourself. `ma` means: mark this place, and call it a. You can use every letter from a to z." },
        { type: "keys", keys: ["`", "a"] },
        { type: "p", text: "A backtick and a: go to mark a, to the exact letter. With a plain quote sign, `'a`, you go to the first letter of that line. That is best for whole lines: `d'a` deletes all lines from here to mark a." },
        { type: "p", text: "One place Vim marks by itself: the place of your last change. `g;` goes there. `gi` goes to where you stopped typing, and you can type on at once." },
        { type: "tip", text: "Set a mark before you go for a long read. Then you can walk as far as you like." },
      ],
    },
    {
      kind: "watch",
      title: "Watch: a mark in the recipe",
      instruction: "See somebody cook, look at the shopping list, and come back.",
      start: at(COOKBOOK, "Fry two ▮onions"),
      beats: [
        { keys: "ma", say: "m: mark this place. a: call it a. Nothing moves." },
        { keys: "gg", say: "Up to the top." },
        { keys: "/onions<CR>", say: "On to the shopping list: are there onions? Yes, eight." },
        { keys: "`a", say: "Backtick, a: back to mark a, on the exact letter." },
        { keys: "G", say: "Down to the last line." },
        { keys: "'a", say: "Quote sign, a: back to the line of mark a, at its start." },
      ],
    },
    {
      kind: "watch",
      title: "Watch: where was I typing?",
      instruction: "See a change, a long read, and two ways back to the change.",
      start: at(COOKBOOK, "one hot ▮pepper."),
      beats: [
        { keys: "A Or two.<Esc>", say: "Add two words at the end of the line." },
        { keys: "<C-f><C-f>", say: "Read on, two pages. Turning pages is not a jump, so Ctrl-o would not help now." },
        { keys: "g;", say: "g and semicolon: back to the last change." },
        { keys: "<C-f><C-f>", say: "Read on again." },
        { keys: "gi", say: "g and i: back to where you stopped typing, and you are in Insert mode." },
        { keys: " Never three.<Esc>", say: "So you just type on." },
      ],
    },
    {
      kind: "fingers",
      title: "Mark it, find it",
      instruction: "Mark a, go to mark a. Then: back to the last change.",
      skills: ["marks", "last-change"],
      times: 4,
    },
    {
      kind: "do",
      title: "With the keys shown",
      instruction: "Follow the keys that light up.",
      hint: "guided",
      tasks: [
        {
          say: "Mark this place with a. Then make two numbers right in the shopping list: 6 red peppers, not 4, and 5 bottles of milk, not 3. Come back to your mark.",
          start: at(COOKBOOK, "Mix two ▮eggs"),
          goal: swap(swap(at(COOKBOOK, "Mix two ▮eggs"), "red peppers, 4", "red peppers, 6"), "milk, 3 bottles", "milk, 5 bottles"),
          best: "ma/4<CR>r6/3<CR>r5`a",
          skills: ["marks", "search", "replace-char"],
          why: "You went to two places. The mark does not care how many there were: it is always the same way home.",
        },
        {
          say: "You put one letter right in the pepper soup, in the word spoon, and then turned the page. Go back to your last change.",
          start: swap(COOKBOOK, "Add a spoon of salt.", "Add a ▮zpoon of salt."),
          goal: at(COOKBOOK, "Add a ▮spoon of salt."),
          before: "rs<C-f>",
          best: "g;",
          skills: ["last-change"],
        },
      ],
    },
    {
      kind: "do",
      title: "Now by yourself",
      instruction: "The task tells you the name of the mark. The keys are there if you ask for them.",
      hint: "prompted",
      tasks: [
        {
          say: "Mark b is on the 3 in milk, 3 bottles. Go there, and make it 4 bottles.",
          start: at(COOKBOOK, "milk, ▮3 bottles"),
          goal: swap(COOKBOOK, "milk, 3 bottles", "milk, 4 bottles"),
          before: "mb/PEPPER SOUP<CR>jj",
          best: "`br4",
          skills: ["marks", "replace-char"],
          why: "The mark is on the exact letter, so you can change it at once.",
        },
        {
          say: "Mark a is on the first line of the pancakes. Delete everything from there to here, the end of the pepper soup.",
          start: at(COOKBOOK, "▮PANCAKES"),
          goal: COOKBOOK.replace(/PANCAKES[^]*if you have a cold\.\n/, ""),
          before: "ma/a cold<CR>",
          best: "d'a",
          skills: ["marks"],
          why: "The quote sign takes whole lines. You did not count them, and you saw both ends before you deleted.",
        },
        {
          say: "You stopped typing after the word garlic and turned the page. Go back to that place, and type on: , a lemon",
          start: swap(COOKBOOK, "garlic and two hot peppers.", "▮ and two hot peppers."),
          goal: swap(COOKBOOK, "garlic and two hot peppers.", "garlic, a lemon and two hot peppers."),
          before: "igarlic<Esc><C-f>",
          best: "gi, a lemon<Esc>",
          skills: ["last-change"],
          why: "gi goes to the place and starts typing there. g; would only take you there.",
        },
      ],
    },
    {
      kind: "ask",
      title: "Where will you land?",
      instruction: "Pick the right answer.",
      questions: [
        {
          ask: "You mark milk with `ma` and go down. Then you press `'a`, with the quote sign. Where is the cursor?",
          text: "buy some ▮milk\ncall Sven",
          choices: ["At the start of the line, on buy", "On milk", "On call"],
          answer: 0,
          why: "The quote sign goes to the first letter of the marked line. The backtick goes to the exact letter.",
          skills: ["marks"],
          runs: { keys: "maj'a", gives: "▮buy some milk\ncall Sven" },
        },
        {
          ask: "You mark tea with `ma`, go two lines down, and press `d'a`. What is left?",
          text: "▮tea\ncoffee\njuice\nwater",
          choices: ["Only water", "tea and water", "coffee, juice and water"],
          answer: 0,
          why: "All lines from the mark to the cursor go, both ends too.",
          skills: ["marks"],
          runs: { keys: "ma2jd'a", gives: "water" },
        },
        {
          ask: "You mark green with `ma`. Then you put a new line at the top of the text. Where does `'a` take you now?",
          text: "red\nblue\n▮green",
          choices: ["To green", "To blue, because everything moved down", "To the new line"],
          answer: 0,
          why: "A mark belongs to its line and moves with it.",
          skills: ["marks"],
          runs: { keys: "maggOnew<Esc>'a", gives: "new\nred\nblue\n▮green" },
        },
        {
          ask: "What does `gi` do that `g;` does not do?",
          choices: ["It lets you type at once", "It goes to the first change", "It takes the last change back"],
          answer: 0,
          why: "i for insert, as always. g; takes you to the change and stays in Normal mode.",
          skills: ["last-change"],
        },
      ],
    },
    {
      kind: "do",
      title: "Which way back?",
      instruction: "No keys shown now. A jump, a mark, or a change: what do you want to go back to?",
      hint: "unaided",
      tasks: [
        {
          say: "You put one letter right in the rice recipe and one in the biscuits, and then read the end. Go to the change before the last one, at the word thyme.",
          start: swap(swap(COOKBOOK, "salt, thyme", "salt, ▮dhyme"), "twelve minutes", "dwelve minutes"),
          goal: at(COOKBOOK, "salt, ▮thyme"),
          before: "rt/dwelve<CR>rtG",
          best: "g;g;",
          skills: ["last-change"],
          why: "Each g; goes one change further back. With g and a comma you come forward again.",
        },
        {
          say: "You searched for pizza and laughed. Go back to where you were, to the word knife.",
          start: at(COOKBOOK, "A sharp ▮knife"),
          goal: at(COOKBOOK, "A sharp ▮knife"),
          before: "/pizza<CR>",
          best: "<C-o>",
          skills: ["jump-back"],
          why: "One jump, so Ctrl-o is enough. A mark is for longer walks.",
        },
        {
          say: "Mark a is on the first line of the biscuits. Copy all lines from there to here, and paste them at the end of the book.",
          start: at(COOKBOOK, "▮GINGER BISCUITS"),
          goal: `${COOKBOOK}\n${BISCUITS}`,
          before: "ma/get hard<CR>",
          best: "y'aGp",
          skills: ["marks", "paste", "file-ends"],
        },
      ],
    },
    {
      kind: "check",
      title: "Check",
      instruction: "A new text, no help.",
      tasks: [
        {
          say: "On day 5 they rode 55 km, not 52. Mark d is on that number. Go there, and make it 55.",
          start: at(DIARY, "Distance: ▮52 km"),
          goal: swap(DIARY, "Distance: 52 km", "Distance: 55 km"),
          before: "mdG",
          best: "`dciw55<Esc>",
          skills: ["marks", "change-word"],
        },
        {
          say: "You put one letter right and then read on for two pages. Go back to your last change, at the word donkey.",
          start: swap(DIARY, "A boy on a donkey", "A boy on a ▮bonkey"),
          goal: at(DIARY, "A boy on a ▮donkey"),
          before: "rd<C-f><C-f>",
          best: "g;",
          skills: ["last-change"],
        },
        {
          say: "Mark a is on the line Day 6. You are at the end of day 7. Delete all lines from the mark to here.",
          start: at(DIARY, "▮Day 6"),
          goal: DIARY.replace(/Day 6[^]*Distance: 6 km\n/, ""),
          before: "ma/: 6 km<CR>",
          best: "d'a",
          skills: ["marks"],
          why: "Ten lines or a hundred: a mark at one end, the cursor at the other.",
        },
        {
          say: "You stopped typing after the word photos and turned two pages. Go back to that place, and type on, after a space: and drawings",
          start: swap(DIARY, "showed us photos of", "showed us ▮ of"),
          goal: swap(DIARY, "showed us photos of", "showed us photos and drawings of"),
          before: "iphotos<Esc><C-f><C-f>",
          best: "gi and drawings<Esc>",
          skills: ["last-change"],
        },
        {
          say: "Mark a and mark b stand on the two letters that are too many. Go to each of them, and delete it.",
          start: swap(swap(DIARY, "Day 10", "Day 1▮00"), "The first mountain", "The first mounttain"),
          goal: DIARY,
          before: "mbgg/ttain<CR>magg",
          best: "`ax`bx",
          skills: ["marks", "delete-char"],
        },
      ],
      questions: [
        {
          ask: "What does `mk` do?",
          choices: ["Marks this place and calls it k", "Goes to mark k", "Moves the line k lines up"],
          answer: 0,
          why: "m sets a mark. To go there, press a backtick and k.",
          skills: ["marks"],
        },
        {
          ask: "You turned three pages to read. What takes you to where you last changed the text?",
          choices: ["`g;`", "`Ctrl-o`", "`n`"],
          answer: 0,
          why: "Turning pages is not a jump, so Ctrl-o does not know the place. The list of changes does.",
          skills: ["last-change"],
        },
      ],
    },
  ],

  "vim-travel-check": [
    {
      kind: "read",
      title: "Go there, change it, come back",
      instruction: "Read what comes, then start.",
      blocks: [
        { type: "p", text: "Nine tasks and three questions in two long texts, with no help: the program of a festival, and the program of a school library." },
        { type: "p", text: "Before you move, ask yourself: do I see the place, do I know a word there, or have I been there?" },
        { type: "list", items: ["I see it: H, M, L", "I know a word there: search", "I have been there: Ctrl-o, a mark, or the last change"] },
        { type: "tip", text: "At work this week: after each search, come back with Ctrl-o. Do not scroll back by hand." },
      ],
    },
    {
      kind: "check",
      title: "Check",
      instruction: "Take your time: only the way counts, not the speed.",
      tasks: [
        {
          say: "The bottom line on the screen says that the kites are cancelled. Delete it.",
          start: swap(FESTIVAL, "15:30  Oak Stage", "15:00  The Hill         kites (cancelled)\n15:30  Oak Stage"),
          goal: FESTIVAL,
          best: "Ldd",
          skills: ["screen-lines", "delete-line"],
        },
        {
          say: "You read the last page first. Turn one page back.",
          start: FESTIVAL,
          goal: FESTIVAL,
          before: "G",
          top: 14,
          best: "<C-b>",
          skills: ["full-page"],
        },
        {
          say: "Put the line SUNDAY, where you are, at the top of the screen, to read only about that day.",
          start: FESTIVAL,
          goal: at(FESTIVAL, "▮SUNDAY"),
          before: "/SUNDAY<CR>",
          top: 28,
          best: "zt",
          skills: ["scroll-to"],
        },
        {
          say: "Who helps if somebody falls in the slow race? Look at the line First aid: in the team, copy the full name, come back, and put it in place of ???.",
          start: swap(FESTIVAL, "the slowest race in the world", "slow race, help: ▮???"),
          goal: swap(FESTIVAL, "the slowest race in the world", "slow race, help: Dr. Amara Conteh"),
          best: "/aid:<CR>2wy$<C-o>viwP",
          skills: ["jump-back", "search", "copy-move", "visual-paste"],
          why: "Jump, copy, jump back, paste. You never had to remember a line number, or how the name is spelled.",
        },
        {
          say: "You looked at MAX_BOOKS at the top of the program. Go back to the place in lend where it is used.",
          start: at(LIBRARY, ">= ▮MAX_BOOKS"),
          goal: at(LIBRARY, ">= ▮MAX_BOOKS"),
          before: "#",
          best: "``",
          skills: ["last-jump"],
        },
        {
          say: "Mark p is on the price for one day, 0.10. Go there, and make it 0.20.",
          start: at(LIBRARY, "0.▮10"),
          goal: swap(LIBRARY, "0.10", "0.20"),
          before: "mpG",
          best: "`pr2",
          skills: ["marks", "replace-char"],
        },
        {
          say: "You put one letter right and then turned two pages. Go back to your last change, at the word enough.",
          start: swap(LIBRARY, "You have enough", "You have ▮anough"),
          goal: at(LIBRARY, "You have ▮enough"),
          before: "re<C-f><C-f>",
          best: "g;",
          skills: ["last-change"],
        },
        {
          say: "Mark a is on the first line of the function add_reader. Delete the lines from there to here.",
          start: at(LIBRARY, "▮def add_reader"),
          goal: LIBRARY.replace(/def add_reader[^]*"Welcome, " \+ name\n/, ""),
          before: "ma/Welcome<CR>",
          best: "d'a",
          skills: ["marks"],
        },
        {
          say: "You stopped typing after the words that book, and turned two pages. Go back to that place, and type on, after a space: yet",
          start: swap(LIBRARY, "We do not have that book.", "We do not have ▮."),
          goal: swap(LIBRARY, "We do not have that book.", "We do not have that book yet."),
          before: "ithat book<Esc><C-f><C-f>",
          best: "gi yet<Esc>",
          skills: ["last-change"],
        },
      ],
      questions: [
        {
          ask: "You press `gg` and then `Ctrl-o`. Where is the cursor?",
          text: "Lima\nOslo\nCai▮ro\nQuito",
          choices: ["On Cairo, on the same letter as before", "At the start of Cairo", "On Lima"],
          answer: 0,
          why: "gg is a jump, and Ctrl-o remembers the exact letter you jumped from.",
          skills: ["jump-back"],
          runs: { keys: "gg<C-o>", gives: "Lima\nOslo\nCai▮ro\nQuito" },
        },
        {
          ask: "Which keys move the page and leave the cursor on its line?",
          choices: ["`zz`", "`Ctrl-f`", "`M`"],
          answer: 0,
          why: "zz, zt and zb move the page. The other two take the cursor with them.",
          skills: ["scroll-to"],
        },
        {
          ask: "You will read for ten minutes and then come back to this letter. What is the safest way?",
          choices: ["`ma` now, and later a backtick and a", "`Ctrl-o` later", "Remember the line number"],
          answer: 0,
          why: "A mark stays where it is, however far you walk and however often you jump.",
          skills: ["marks"],
        },
      ],
    },
  ],
};
