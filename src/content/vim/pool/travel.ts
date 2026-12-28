import type { VimPool } from "../types";

/** A list from a railway station. */
const LOST = `LOST AND FOUND, KANDY STATION, MARCH
Mr. Perera, room 3, open from 8 to 4

2 March: a black umbrella, platform 1
2 March: a black umbrella, platform 2
3 March: one glove, left hand, waiting room
3 March: a lunch box with rice, still warm
4 March: a black umbrella, train to Ella
5 March: a school bag, name inside: Dilini
5 March: a letter to a dentist, not opened
6 March: a wooden flute, platform 2
7 March: a black umbrella, ticket office
8 March: glasses in a red case, train to Colombo
9 March: a chess board, all pieces but one
9 March: a birthday cake, platform 1
10 March: half a birthday cake, room 3
11 March: a set of nine keys, stairs
12 March: a cricket bat, train to Ella
12 March: a very small shoe, platform 2
13 March: a black umbrella, room 3
14 March: a dictionary, Tamil and Finnish
15 March: one glove, right hand, platform 1
16 March: a tin of buttons, waiting room
17 March: a bird cage, empty, door open
17 March: a green bird, roof of platform 2
18 March: a phone with nine missed calls from Mum
19 March: a hat with a feather, train to Colombo
20 March: a map of Peru, stairs
21 March: a white chess queen, ticket office
22 March: a violin without strings, platform 1
23 March: a black umbrella, my own, room 3
24 March: a bag of green mangoes, waiting room
25 March: a wedding ring, train to Ella
26 March: a small tent, platform 2

GIVEN BACK
school bag: to Dilini, 6 March
glasses: to a man who first looked for the door
phone: to a boy, and to his mum
chess queen: put into the box with the chess board
wedding ring: to two very happy people
green bird: came down by itself, for a mango

STILL HERE
six black umbrellas, one of them mine
two gloves that do not match
the cricket bat
the map of Peru

RULES
We keep everything for one month.
Food is kept for one hour.
Please say what it looks like before we show it.
Birds are not things. Ring the vet.`;

/** A family plans a party. */
const CHAT = `Chat: a surprise for Grandma Li, who will be 80
Ana: Is everybody here? Do not tell Grandma!
Bo: I am here.
Chidi: Me too. Which day is it?
Ana: Saturday the 14th, at four o'clock.
Bo: She always sleeps at four.
Ana: Then five o'clock.
Dana: I will bake the cake. Lemon or chocolate?
Chidi: Chocolate!
Bo: Lemon!
Dana: Both, then.
Emre: Who picks her up? She must not see the garden.
Ana: You do, Emre. Drive slowly. Very slowly.
Emre: My car can only drive slowly.
Farah: I have 40 paper lamps from the school party.
Chidi: Where do we hang them?
Farah: In the old pear tree.
Bo: Is the tree strong enough?
Farah: For lamps, yes. For you, no.
Dana: How many are we? I must know for the cake.
Ana: 23 with the children.
Emre: 24. The neighbour is coming, too.
Dana: The neighbour with the trumpet?
Emre: Yes. He asked if he may play.
Bo: No.
Chidi: Yes!
Ana: One song. A short one.
Gita: Hello, I am late. What did I miss?
Ana: Saturday the 14th, five o'clock, two cakes, a trumpet.
Gita: What can I bring?
Dana: Plates. We never have enough plates.
Gita: I have 30, and they do not even match.
Bo: What do we give her?
Chidi: A new radio. The old one only knows one station.
Farah: She loves that station.
Ana: What about a book with photos of all of us?
Bo: That is a good idea. Who makes it?
Chidi: I do. Send me your photos by Wednesday.
Emre: Old ones or new ones?
Chidi: Old ones. The older, the funnier.
Gita: I have one where Bo wears a pink hat.
Bo: Do not send that one.
Gita: Sent.
Chidi: It is on the first page now.
Dana: What does the cake say?
Ana: Happy birthday, Grandma Li.
Emre: Can we have the number 80 in lights?
Farah: I will ask my brother. He has a ladder.
Bo: What if it rains?
Ana: Then we all move into the kitchen.
Bo: 24 people in the kitchen?
Ana: It will be warm.
Gita: Who tells Uncle Wei? He cannot keep a secret.
Ana: We tell him on Saturday at half past four.
Emre: Grandma has just called me.
Ana: What did she say?
Emre: She asked which cake she should bake for Saturday.
Bo: She knows?
Emre: She says 24 is a lot of people for one kitchen.
Ana: Uncle Wei?
Emre: Uncle Wei.`;

/** A year on a small island. Every line starts in column 1. */
const LOGBOOK = `LOG BOOK OF THE WEATHER STATION ON PUFFIN ROCK
Written by Tuulikki and Rafael, who live here from May on

2 May
wind: 4, sky: clear
The boat left us here with 60 boxes and one chair.
Rafael says he likes to stand.

3 May
wind: 6, sky: grey
We opened 12 boxes and found eleven kinds of soup.
The wind took one of our hats.

6 May
wind: 3, sky: clear
The puffins have come back. We counted 214.
Tuulikki built a second chair from a soup box.

9 May
wind: 9, sky: black
We could not open the door until noon.
The radio works only if Rafael holds the wire.

14 May
wind: 5, sky: cloudy
We painted the door red, so that we can find it in fog.
A seal looked at us for an hour.

20 May
wind: 2, sky: fog
We could not find the door. Red does not help.
We rang the bell every ten minutes for the fishermen.

28 May
wind: 4, sky: clear
The first young puffins look like balls of wool.
We counted 391 now, but they do not stand still.

5 June
wind: 7, sky: rain
The roof has a hole over the bed of Rafael.
We moved the bed. The hole is still there.

11 June
wind: 3, sky: clear
We repaired the roof with a soup box.
The sun goes down at eleven at night.

21 June
wind: 1, sky: clear
The longest day of the year. We forgot to sleep.
Two whales passed at three in the morning.

30 June
wind: 5, sky: cloudy
The boat brought bread, letters and a second hat.
The wind took it at once.

THINGS TO SEND WITH THE NEXT BOAT
paint, but not red
onions, 5 kg
a very heavy hat
anything that is not soup`;

/** The style sheet of a small shop. */
const STYLES = `/* The look of the website of a small bicycle shop. */

:root {
  --paper: #fdf8ee;
  --ink: #22313a;
  --brick: #b5482f;
  --moss: #5c7a4b;
  --gap: 16px;
}

body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: Georgia, serif;
  line-height: 1.6;
}

header {
  padding: var(--gap);
  border-bottom: 3px solid var(--brick);
}

header h1 {
  margin: 0;
  font-size: 32px;
  letter-spacing: 1px;
}

nav a {
  margin-right: var(--gap);
  color: var(--brick);
  text-decoration: none;
}

nav a:hover {
  text-decoration: underline;
}

.bike {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: var(--gap);
  padding: var(--gap);
}

.bike img {
  width: 100%;
  border-radius: 6px;
}

.bike .price {
  color: var(--moss);
  font-weight: bold;
  font-size: 20px;
}

.bike .sold {
  opacity: 0.4;
}

button {
  padding: 8px 14px;
  border: 0;
  border-radius: 6px;
  background: var(--brick);
  color: white;
}

footer {
  padding: 24px;
  text-align: center;
  font-size: 14px;
}`;

/** A program for the scales at a market. */
const MARKET = `# Program for the scales at a market stall.

PRICES = {
    "apples": 2.40,
    "cherries": 7.90,
    "figs": 6.50,
    "carrots": 1.80,
    "olives": 9.20,
}

BOX_WEIGHT = 0.050
SMALL_CHANGE = 0.05


class Basket:
    def __init__(self, customer):
        self.customer = customer
        self.items = []

    def add(self, name, grams):
        self.items.append((name, grams))

    def total(self):
        money = 0
        for name, grams in self.items:
            money += cost(name, grams)
        return round(money, 2)


def cost(name, grams):
    if name not in PRICES:
        print("We do not sell", name)
        return 0
    kilos = grams / 1000 - BOX_WEIGHT
    if kilos < 0:
        kilos = 0
    return PRICES[name] * kilos


def pay(basket, given):
    price = basket.total()
    if given < price:
        return "That is not enough."
    back = given - price
    if back < SMALL_CHANGE:
        return "Thank you, " + basket.customer
    return "Here are " + str(round(back, 2)) + " back."


def print_bill(basket):
    print("Bill for", basket.customer)
    for name, grams in basket.items:
        print("-", name, grams, "g")
    print("Total:", basket.total())


today = Basket("Mrs. Papadakis")
today.add("figs", 450)
today.add("olives", 300)
today.add("cherries", 1050)
print_bill(today)
print(pay(today, 20))`;

/** The text with the cursor where "▮" stands in `place`. */
const at = (text: string, place: string): string => text.replace(place.replace("▮", ""), () => place);
/** The text with one piece of it changed. */
const swap = (text: string, old: string, next: string): string => text.replace(old, () => next);

export const pool: VimPool = {
  tasks: [
    // ---------------------------------------------------------------- high, middle, low
    {
      id: "travel-umbrella-found",
      say: "The bottom line on the screen, one more black umbrella, was picked up today. Delete it.",
      start: LOST,
      goal: swap(LOST, "13 March: a black umbrella, room 3\n", ""),
      best: "Ldd",
      skills: ["screen-lines", "delete-line"],
    },
    {
      id: "travel-cake-reply",
      say: "Answer Dana's question in the bottom line on the screen. Write under it: Hugo: I eat for two.",
      start: CHAT,
      goal: swap(CHAT, "I must know for the cake.\n", "I must know for the cake.\nHugo: I eat for two.\n"),
      best: "LoHugo: I eat for two.<Esc>",
      skills: ["screen-lines", "open-below"],
      why: "The line is right there on the screen, so one letter takes you to it.",
    },
    {
      id: "travel-wind-seven",
      say: "The wind in the middle line on the screen was 7, not 6. Make it right.",
      start: LOGBOOK,
      goal: swap(LOGBOOK, "wind: 6", "wind: 7"),
      best: "Mf6r7",
      skills: ["screen-lines", "find", "replace-char"],
    },
    {
      id: "travel-top-of-page",
      say: "Go to the top line on the screen, the one about the school bag.",
      start: LOST,
      goal: at(LOST, "▮school bag: to Dilini"),
      before: "<C-f><C-f>L",
      best: "H",
      skills: ["screen-lines"],
    },
    {
      id: "travel-three-stars",
      say: "Three messages are important: the top, the middle and the bottom line on the screen. Put a star and a space in front of each.",
      start: CHAT,
      goal: swap(swap(swap(CHAT, "Farah: For lamps", "* Farah: For lamps"), "Gita: Hello", "* Gita: Hello"), "Chidi: I do. Send", "* Chidi: I do. Send"),
      before: "<C-f>5j",
      best: "HI* <Esc>M.L.",
      skills: ["screen-lines", "insert-line", "dot"],
      why: "H, M and L move, and the dot writes the star again.",
    },

    // ---------------------------------------------------------------- whole pages
    {
      id: "travel-chat-two-pages",
      say: "You were away, and there are many new messages. Turn two pages.",
      start: CHAT,
      goal: CHAT,
      top: 37,
      best: "<C-f><C-f>",
      skills: ["full-page"],
      why: "Two presses for forty lines. With small steps it would take a minute.",
    },
    {
      id: "travel-island-page-back",
      say: "You read the last page of the log book first. Now turn one page back.",
      start: LOGBOOK,
      goal: LOGBOOK,
      before: "G",
      top: 26,
      best: "<C-b>",
      skills: ["full-page"],
    },
    {
      id: "travel-button-colours",
      say: "The colours of the button are three pages further on. Turn three pages.",
      start: STYLES,
      goal: STYLES,
      top: 55,
      best: "<C-f><C-f><C-f>",
      also: ["3<C-f>"],
      skills: ["full-page"],
    },
    {
      id: "travel-lunch-note",
      say: "Turn to the next page. Somebody left a note about lunch in its top line: delete it.",
      start: swap(MARKET, "        self.items = []\n", "        self.items = []\n# lunch at 12, bring soup\n"),
      goal: MARKET,
      best: "<C-f>dd",
      skills: ["full-page", "delete-line"],
      why: "The cursor already waits on the top line of the new page.",
    },

    // ---------------------------------------------------------------- move the page
    {
      id: "travel-photos-middle",
      say: "Chidi's message is at the bottom edge of the screen. Bring it to the middle, to see the answers.",
      start: CHAT,
      goal: at(CHAT, "▮Chidi: I do. Send"),
      before: "<C-f>L",
      top: 29,
      best: "zz",
      skills: ["scroll-to"],
    },
    {
      id: "travel-bike-rule-top",
      say: "You want to work on the rule .bike, where you are. Put this line at the top of the screen.",
      start: STYLES,
      goal: at(STYLES, "▮.bike {"),
      before: "/^.bike<CR>",
      top: 40,
      best: "zt",
      skills: ["scroll-to"],
    },
    {
      id: "travel-before-the-puffins",
      say: "What happened before 28 May? Bring this line to the bottom of the screen, and you can read it.",
      start: LOGBOOK,
      goal: at(LOGBOOK, "▮28 May"),
      before: "/28 May<CR>",
      top: 15,
      best: "zb",
      skills: ["scroll-to"],
      why: "Your line goes down, and the older days fill the screen above it.",
    },
    {
      id: "travel-pay-function",
      say: "Find the line def pay, and put it at the top of the screen, to see the whole function.",
      start: MARKET,
      goal: at(MARKET, "▮def pay"),
      top: 40,
      best: "/def pay<CR>zt",
      skills: ["scroll-to", "search"],
    },

    // ---------------------------------------------------------------- jump back
    {
      id: "travel-cost-function",
      say: "You looked at the function cost. Go back to the place where total uses it.",
      start: at(MARKET, "money += ▮cost(name"),
      goal: at(MARKET, "money += ▮cost(name"),
      before: "/def cost<CR>",
      best: "<C-o>",
      skills: ["jump-back"],
    },
    {
      id: "travel-darker-brick",
      say: "The shop wants a darker red. Change b5482f to a33c25 where the colour --brick is set, and come back to the button.",
      start: at(STYLES, "border-radius: 6px;\n  background: var(--▮brick)"),
      goal: swap(at(STYLES, "border-radius: 6px;\n  background: var(--▮brick)"), "b5482f", "a33c25"),
      best: "/b5<CR>ciwa33c25<Esc><C-o>",
      skills: ["jump-back", "search", "change-word"],
      why: "A trip to the top and home again. Ctrl-o brings you back to the exact letter.",
    },
    {
      id: "travel-which-cake",
      say: "You looked up who wants lemon and who wants chocolate. Go two jumps back, to the word asked.",
      start: at(CHAT, "She ▮asked which cake"),
      goal: at(CHAT, "She ▮asked which cake"),
      before: "/Lemon<CR>/Chocolate!<CR>",
      best: "<C-o><C-o>",
      skills: ["jump-back"],
    },
    {
      id: "travel-second-hat",
      say: "You went back one jump too far. Go forward again, to the second hat.",
      start: at(LOGBOOK, "A ▮seal looked"),
      goal: at(LOGBOOK, "letters and a ▮second hat"),
      before: "/second hat<CR>/heavy hat<CR><C-o><C-o>",
      best: "<C-i>",
      skills: ["jump-back"],
    },

    // ---------------------------------------------------------------- there and back
    {
      id: "travel-small-change",
      say: "You looked at how much SMALL_CHANGE is. Go back to the place where pay uses it.",
      start: at(MARKET, "if back < ▮SMALL_CHANGE"),
      goal: at(MARKET, "if back < ▮SMALL_CHANGE"),
      before: "#",
      best: "``",
      skills: ["last-jump"],
    },
    {
      id: "travel-whose-bed",
      say: "You were at the hole over the bed of Rafael, and looked at the title. Go back to his name.",
      start: at(LOGBOOK, "the bed of ▮Rafael"),
      goal: at(LOGBOOK, "the bed of ▮Rafael"),
      before: "gg",
      best: "``",
      skills: ["last-jump"],
    },
    {
      id: "travel-two-typos",
      say: "Two words have a letter too many: trummpet, here, and laddder, where you came from. Make both right.",
      start: swap(swap(CHAT, "He has a ladder.", "He has a la▮ddder."), "with the trumpet?", "with the trummpet?"),
      goal: CHAT,
      before: "?mmpet<CR>",
      best: "x``x",
      skills: ["last-jump", "delete-char"],
      why: "Two mistakes, two places, and you go from one to the other without looking for it.",
    },
    {
      id: "travel-eighteen-pixels",
      say: "16px here should be 18px, and so should the 14px you came from, at the end of the file.",
      start: at(STYLES, "font-size: 1▮4px"),
      goal: swap(swap(STYLES, "--gap: 16px", "--gap: 18px"), "font-size: 14px", "font-size: 18px"),
      before: "?16px<CR>l",
      best: "r8``.",
      also: ["r8``r8"],
      skills: ["last-jump", "replace-char", "dot"],
    },

    // ---------------------------------------------------------------- marks
    {
      id: "travel-no-trumpet",
      say: "The neighbour has sold his trumpet. Mark t is on the first line about it. Delete all lines from there to here.",
      start: at(CHAT, "▮Emre: 24. The neighbour"),
      goal: CHAT.replace(/Emre: 24\. The neighbour[^]*A short one\.\n/, ""),
      before: "mt/One song<CR>",
      best: "d't",
      skills: ["marks"],
      why: "A mark at one end, the cursor at the other. The number of lines does not matter.",
    },
    {
      id: "travel-cherry-price",
      say: "Mark c is on the 9 in the price of the cherries. Go there, and make 7.90 into 7.50.",
      start: at(MARKET, "\"cherries\": 7.▮90"),
      goal: swap(MARKET, "7.90", "7.50"),
      before: "mcG",
      best: "`cr5",
      skills: ["marks", "replace-char"],
    },
    {
      id: "travel-bike-indent",
      say: "The lines inside .bike lost their spaces. Mark a is on the first of them, and you are on the last. Push them all one step to the right.",
      start: swap(STYLES, "  display: grid;\n  grid-template-columns: 200px 1fr;\n  gap: var(--gap);\n  padding: var(--gap);", "▮display: grid;\ngrid-template-columns: 200px 1fr;\ngap: var(--gap);\npadding: var(--gap);"),
      goal: STYLES,
      before: "ma3j",
      best: ">'a",
      skills: ["marks", "indent-line"],
    },
    {
      id: "travel-count-again",
      say: "Mark this place with m. Then make two numbers right: 241 puffins on 6 May, not 214, and 70 boxes on 2 May, not 60. Come back to your mark.",
      start: at(LOGBOOK, "We counted ▮391 now"),
      goal: swap(swap(at(LOGBOOK, "We counted ▮391 now"), "214", "241"), "60 boxes", "70 boxes"),
      best: "mm?214<CR>ciw241<Esc>?60<CR>r7`m",
      also: ["mm/214<CR>ciw241<Esc>/60<CR>r7`m"],
      skills: ["marks", "change-word", "replace-char"],
      why: "Two places, and one way home. The mark waits for you, wherever you go in between.",
    },

    // ---------------------------------------------------------------- the last change
    {
      id: "travel-flute-finder",
      say: "You put one letter right and then read the next pages. Go back to your last change, at the word flute.",
      start: swap(LOST, "a wooden flute", "a wooden ▮vlute"),
      goal: at(LOST, "a wooden ▮flute"),
      before: "rf<C-f><C-f>",
      best: "g;",
      skills: ["last-change"],
      why: "Turned pages are not jumps, so Ctrl-o does not know the way. The list of changes does.",
    },
    {
      id: "travel-two-changes-ago",
      say: "You changed the price of the figs, then the weight of a box, and then read to the end. Go to the change before the last one, at the figs.",
      start: at(MARKET, "\"figs\": 6.▮50"),
      goal: swap(swap(MARKET, "\"figs\": 6.50", "\"figs\": 6.▮80"), "0.050", "0.060"),
      before: "r8/0.05<CR>3lr6G",
      best: "g;g;",
      skills: ["last-change"],
    },
    {
      id: "travel-door-colour",
      say: "You stopped typing after the word red and turned two pages. Go back to that place, and type on, after a space: and white",
      start: swap(LOGBOOK, "We painted the door red, so", "We painted the door ▮, so"),
      goal: swap(LOGBOOK, "We painted the door red, so", "We painted the door red and white, so"),
      before: "ired<Esc><C-f><C-f>",
      best: "gi and white<Esc>",
      skills: ["last-change"],
      why: "One command takes you to the place and lets you type.",
    },
    {
      id: "travel-new-font",
      say: "You stopped typing after the word Cambria and turned two pages. Go back to that place, and type on: , Georgia",
      start: swap(STYLES, "font-family: Georgia, serif;", "font-family: ▮, serif;"),
      goal: swap(STYLES, "font-family: Georgia, serif;", "font-family: Cambria, Georgia, serif;"),
      before: "iCambria<Esc><C-f><C-f>",
      best: "gi, Georgia<Esc>",
      skills: ["last-change"],
    },

    // ---------------------------------------------------------------- two or more together
    {
      id: "travel-violin-still-here",
      say: "One more thing is still here: the violin of 22 March. Copy its words from the list above, from a to strings, come back, and put them in place of something.",
      start: swap(LOST, "the map of Peru", "the map of Peru\n▮something"),
      goal: swap(LOST, "the map of Peru", "the map of Peru\na violin without strings"),
      best: "?a vi<CR>yt,<C-o>viwP",
      skills: ["jump-back", "search-back", "operate-find", "visual-paste"],
      why: "Go there, copy, come back, paste. You did not type one word of it again.",
    },
    {
      id: "travel-move-a-rule",
      say: "Mark a is on the empty line above the rule .bike .sold, and you are on the last line of that rule. Move all of it to the end of the file.",
      start: swap(STYLES, "}\n\n.bike .sold {", "}\n▮\n.bike .sold {"),
      goal: `${swap(STYLES, "\n.bike .sold {\n  opacity: 0.4;\n}\n", "")}\n\n.bike .sold {\n  opacity: 0.4;\n}`,
      before: "ma3j",
      best: "d'aGp",
      skills: ["marks", "file-ends", "paste"],
    },
    {
      id: "travel-carrot-price",
      say: "Carrots cost 2.10 now. Change the price in the list at the top, and come back to where you are.",
      start: at(MARKET, "today.add(▮\"figs\""),
      goal: swap(at(MARKET, "today.add(▮\"figs\""), "1.80", "2.10"),
      best: "/1.80<CR>C2.10,<Esc><C-o>",
      skills: ["jump-back", "search", "change-to-end"],
      why: "The search goes on from the top of the file, and Ctrl-o knows the way home.",
    },
    {
      id: "travel-read-on-from-here",
      say: "Turn one page. Then take the bottom line you see there, and make it the top line.",
      start: CHAT,
      goal: at(CHAT, "▮Chidi: I do. Send"),
      top: 38,
      best: "<C-f>Lzt",
      skills: ["scroll-to", "screen-lines", "full-page"],
    },
    {
      id: "travel-one-more-puffin",
      say: "You typed that there are 391 puffins, and turned the page. Now one more has landed. Go back to your last change, and make it 392.",
      start: swap(LOGBOOK, "We counted 391 now", "We counted ▮some now"),
      goal: swap(LOGBOOK, "391", "392"),
      before: "ciw391<Esc><C-f>",
      best: "g;ciw392<Esc>",
      skills: ["last-change", "change-word"],
    },
    {
      id: "travel-mixed-platforms",
      say: "Two platforms were mixed up. The glove, where you are, was on platform 1. The tent, where you came from, was on platform 2.",
      start: swap(swap(LOST, "a small tent, platform 2", "a small tent, platform ▮1"), "right hand, platform 1", "right hand, platform 2"),
      goal: LOST,
      before: "?glove<CR>$",
      best: "r1``r2",
      skills: ["last-jump", "replace-char"],
    },
    {
      id: "travel-shorter-chat",
      say: "Delete the top line and the bottom line on the screen. Both are only noise.",
      start: swap(swap(CHAT, "Farah: For lamps, yes", "Bo: Hm hm hm.\nFarah: For lamps, yes"), "Bo: That is a good idea.", "Emre: La la la.\nBo: That is a good idea."),
      goal: CHAT,
      before: "<C-f>5j",
      best: "LddHdd",
      also: ["HddLkdd"],
      skills: ["screen-lines", "delete-line"],
      why: "Start at the bottom. If you delete at the top first, a new line moves up into the screen.",
    },
    {
      id: "travel-copy-the-rules",
      say: "Mark r is on the line RULES, and you are on the last line. Copy these lines and paste them above the first line of the list.",
      start: at(LOST, "▮RULES"),
      goal: `${LOST.slice(LOST.indexOf("RULES"))}\n${LOST}`,
      before: "mrG",
      best: "y'rggP",
      skills: ["marks", "file-ends", "paste-before"],
    },
  ],
  questions: [
    {
      ask: "What does the H in `H`, `M`, `L` stand for?",
      choices: ["High: the top line on the screen", "Head: the first line of the file", "Home: the start of the line"],
      answer: 0,
      why: "High, middle, low. All three are about what you see now.",
      skills: ["screen-lines"],
    },
    {
      ask: "The whole text has five lines, and you see all of them. Where does `M` take you?",
      text: "▮apples\nbread\ncheese\ndates\neggs",
      choices: ["To cheese, in the middle of the text", "To the empty middle of the screen", "To eggs, the last line"],
      answer: 0,
      why: "If the text is shorter than the screen, M takes the middle of the text.",
      skills: ["screen-lines"],
      runs: { keys: "M", gives: "apples\nbread\n▮cheese\ndates\neggs" },
    },
    {
      ask: "Which keys turn one whole page back?",
      choices: ["`Ctrl-b`", "`Ctrl-u`", "`Ctrl-f`"],
      answer: 0,
      why: "b for back and f for forward. Ctrl-u goes up only half a page.",
      skills: ["full-page"],
    },
    {
      ask: "You press `Ctrl-f`, and two lines of the old page are still there. Why?",
      choices: ["So that you do not lose the place", "The file ends there", "You must press it once more to finish"],
      answer: 0,
      why: "The two lines are at the top of the new page now, so you can read on without a gap.",
      skills: ["full-page"],
    },
    {
      ask: "The line you need is at the bottom edge. You want to read what comes after it. Which keys show you the most?",
      choices: ["`zt`", "`zz`", "`zb`"],
      answer: 0,
      why: "At the top of the screen, your line has a whole screen below it. zz shows half as much.",
      skills: ["scroll-to"],
    },
    {
      ask: "You press `zz`. What has changed in the text?",
      choices: ["Nothing", "The line was moved to the middle of the file", "The line was saved"],
      answer: 0,
      why: "Commands with z change what you see, never what is written.",
      skills: ["scroll-to"],
    },
    {
      ask: "You press `G`, then `gg`, then `Ctrl-o` once. Where is the cursor?",
      text: "Quito\nAccra\n▮Hanoi\nTurku\nPerth",
      choices: ["On Perth", "On Hanoi", "On Quito"],
      answer: 0,
      why: "One press takes back one jump, and the last jump was gg, from Perth. A second press takes you to Hanoi.",
      skills: ["jump-back"],
      runs: { keys: "Ggg<C-o>", gives: "Quito\nAccra\nHanoi\nTurku\n▮Perth" },
    },
    {
      ask: "You jump to the last line, delete it, and press `Ctrl-o`. Is the line back?",
      text: "▮tent\nrope\nlamp",
      choices: ["No, only the cursor goes back", "Yes, and the cursor stays there", "Yes, and the cursor goes back"],
      answer: 0,
      why: "Ctrl-o takes back a jump and u takes back a change. They do not mix.",
      skills: ["jump-back"],
      runs: { keys: "Gdd<C-o>", gives: "▮tent\nrope" },
    },
    {
      ask: "You went back too far with `Ctrl-o`. What takes you forward again?",
      choices: ["`Ctrl-i`", "`Ctrl-r`", "`n`"],
      answer: 0,
      why: "Ctrl-r brings back a change, not a jump. Ctrl-i is the partner of Ctrl-o.",
      skills: ["jump-back"],
    },
    {
      ask: "You press two backticks again and again. What happens?",
      choices: ["You go back and forth between two places", "You go further and further back", "You go to the first line"],
      answer: 0,
      why: "Each time you go to the place you just left. That is good for comparing two places.",
      skills: ["last-jump"],
    },
    {
      ask: "You jump to the end with `G` and then press two backticks. Where is the cursor?",
      text: "one cup\ntwo ▮spoons\nthree eggs",
      choices: ["On the s of spoons", "On the t of two", "On the t of three"],
      answer: 0,
      why: "Backticks go to the exact letter, not to the start of the line.",
      skills: ["last-jump"],
      runs: { keys: "G``", gives: "one cup\ntwo ▮spoons\nthree eggs" },
    },
    {
      ask: "Mark a is on the last line. The cursor is on the first line, above it. You press `d'a`. What is left?",
      text: "drums\nflute\nharp\n▮tuba",
      choices: ["Nothing: all four lines are gone", "All of it, because the mark must be above", "Only drums"],
      answer: 0,
      why: "It works both ways, and takes both ends too.",
      skills: ["marks"],
      runs: { keys: "maggd'a", gives: "" },
    },
    {
      ask: "You press `ma` here, and later `ma` in another line. Where does `'a` take you?",
      text: "▮boat\ntrain\nbus",
      choices: ["To the second place", "To the first place", "First to one, then to the other"],
      answer: 0,
      why: "One letter can hold one place. For two places take two letters, such as a and b.",
      skills: ["marks"],
      runs: { keys: "ma2jmagg'a", gives: "boat\ntrain\n▮bus" },
    },
    {
      ask: "Which keys go to mark k, to the exact letter?",
      choices: ["Backtick, then k", "`'k`", "`mk`"],
      answer: 0,
      why: "The plain quote sign goes to the start of the line, and mk sets the mark.",
      skills: ["marks"],
    },
    {
      ask: "You add ! after Oslo, go to the top, and press `gi`. Then you type ? and Esc. What is there now?",
      text: "Rome\nOs▮lo\nBern",
      choices: ["Oslo!?", "Rome? and Oslo!", "Oslo?!"],
      answer: 0,
      why: "gi goes to the place where you stopped typing, right after the !, and you type on from there.",
      skills: ["last-change"],
      runs: { keys: "A!<Esc>gggi?<Esc>", gives: "Rome\nOslo!▮?\nBern" },
    },
    {
      ask: "You changed three places. You press `g;` twice. Where are you?",
      choices: ["At the second change", "At the third change", "At the first change"],
      answer: 0,
      why: "The first g; goes to the change you made last, the next one to the change before it.",
      skills: ["last-change"],
    },
  ],
};
