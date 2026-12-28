/** The tasks of the placement. All of them are written for it: no lesson and no check uses their texts. */
import type { VimStageId, VimTask } from "@/content/vim/types";

export interface PlacementTask {
  /** The stages it shows, one or two. */
  stages: readonly VimStageId[];
  task: VimTask;
}

/** Forty lines, for a text that is longer than the window. */
const STOPS = [
  "The old mill", "Bridge Street", "Market square", "The two ponds", "Station road", "The bakery", "Hill school", "The long wall", "Baker's yard", "The post office",
  "Green gate", "The library", "Rose garden", "The fire station", "Church lane", "The swimming pool", "West park", "The hospital", "Apple farm", "The museum",
  "River walk", "The toy factory", "North tower", "The cinema", "Castle view", "The town hall", "Willow corner", "The sports field", "Fox hollow", "The lighthouse",
  "Harbour steps", "The fish market", "Sandy beach", "The boat house", "Cliff path", "The ice cream shop", "Pine wood", "The camp site", "Lake view", "The last stop",
];

export const PLACEMENT: readonly PlacementTask[] = [
  {
    stages: ["start"],
    task: {
      say: "The weather was not terrible. Change that word to lovely, and take out the whole line under it.",
      start: "Dear Nora,\nthe weather here was terr▮ible all week.\nWe had rain and more rain.\nSee you on Sunday.",
      goal: "Dear Nora,\nthe weather here was lovely all week.\nSee you on Sunday.",
      best: "ciwlovely<Esc>jdd",
      skills: ["change-word", "delete-line"],
      why: "ciw changes the whole word from anywhere inside it, and dd deletes the whole line.",
    },
  },
  {
    stages: ["move"],
    task: {
      say: "In the last line, milkk has one k too many. Take it out.",
      start:
        "▮Things for Saturday:\nask Tom about the tent\nfind the big blue bag\ncall the farm before ten\nwash the green cups\ncharge both lamps\nbuy bread and cheese\npack the rain coats\nbring the small table\ntake four litres of milkk with you",
      goal: "Things for Saturday:\nask Tom about the tent\nfind the big blue bag\ncall the farm before ten\nwash the green cups\ncharge both lamps\nbuy bread and cheese\npack the rain coats\nbring the small table\ntake four litres of milk with you",
      best: "/kk<CR>x",
      also: ["/milkk<CR>ex", "Gwwwwex"],
      skills: ["search", "file-ends", "word-forward"],
      why: "Search for a bit of what you see, and you are there.",
    },
  },
  {
    stages: ["type"],
    task: {
      say: "Put My and a space at the start of the line, a full stop at its end, and a new line above it that says Pets.",
      start: "two ca▮ts sleep on the red chair\nand the dog sleeps under it.",
      goal: "Pets\nMy two cats sleep on the red chair.\nand the dog sleeps under it.",
      best: "IMy <Esc>A.<Esc>OPets<Esc>",
      skills: ["insert-line", "append-line", "open-above"],
      why: "I and A go to the ends of the line and start typing, and O opens a line above.",
    },
  },
  {
    stages: ["grammar"],
    task: {
      say: "Delete the word really, and the two lines under this one.",
      start: "We ▮really need a new plan for the garden.\nThis line is not true any more.\nNor is this one.\nThe roses can stay.",
      goal: "We need a new plan for the garden.\nThe roses can stay.",
      best: "dwj2dd",
      also: ["dwjdddd"],
      skills: ["delete-move", "delete-line", "count-operator"],
      why: "An action and a move make a sentence: dw for a word, dd for a line.",
    },
  },
  {
    stages: ["aim"],
    task: {
      say: "The sum is not needed. Delete it, up to the = sign.",
      start: "Total: ▮12 + 7.5 * (3 - x) / y = 99 coins",
      goal: "Total: = 99 coins",
      best: "dt=",
      skills: ["till", "operate-find"],
      why: "t and a character is a move, so d can delete up to it.",
    },
  },
  {
    stages: ["objects"],
    task: {
      say: "Change the text between the quotes to hello.",
      start: '▮show(title, "good morning to you", 3);',
      goal: 'show(title, "hello", 3);',
      best: 'ci"hello<Esc>',
      skills: ["inner-quotes"],
      why: 'ci" finds the quotes on the line and changes what is inside.',
    },
  },
  {
    stages: ["search"],
    task: {
      say: "The cat is a dog now. Change the word in all four places.",
      start: "▮Our cat is called Pip.\nEvery morning the cat waits at the door.\nFeed the cat before eight.\nA wet cat is not a happy one.",
      goal: "Our dog is called Pip.\nEvery morning the dog waits at the door.\nFeed the dog before eight.\nA wet dog is not a happy one.",
      best: "/cat<CR>cgndog<Esc>...",
      also: ["/cat<CR>ciwdog<Esc>n.n.n."],
      skills: ["change-match", "search", "dot"],
      why: "cgn changes the next match, and the dot does the one after it.",
    },
  },
  {
    stages: ["visual"],
    task: {
      say: "Put # and a space in front of all six lines.",
      start: "▮wake up\nmake tea\nread the news\nfeed the cat\nlock the door\ntake the bus",
      goal: "# wake up\n# make tea\n# read the news\n# feed the cat\n# lock the door\n# take the bus",
      best: "<C-v>5jI# <Esc>",
      also: [":%norm I# <CR>"],
      skills: ["block-insert", "block"],
      why: "Ctrl-v selects a column, and I types in front of all its lines.",
    },
  },
  {
    stages: ["registers"],
    task: {
      say: "Put a copy of the first line in the place of each line that says old line.",
      start: "▮Best wishes from everybody at the lake house\nold line\nSee you in June.\nold line",
      goal: "Best wishes from everybody at the lake house\nBest wishes from everybody at the lake house\nSee you in June.\nBest wishes from everybody at the lake house",
      best: "yyjVPjjVP",
      also: ['yyjVpjjV"0p', 'yyjdd"0Pjjdd"0p'],
      skills: ["visual-paste", "yank-register", "copy-line"],
      why: "P over a selection keeps your copy, so you can paste it again.",
    },
  },
  {
    stages: ["travel", "shape"],
    task: {
      say: "Write line 30, The lighthouse, all in capitals, and bring it to the top of the window.",
      start: `▮${STOPS.join("\n")}`,
      goal: STOPS.map((stop, i) => (i === 29 ? stop.toUpperCase() : stop)).join("\n"),
      top: 30,
      best: "30GgUUzt",
      also: [":30<CR>gUUzt", "/light<CR>gUUzt"],
      skills: ["scroll-to", "case-operator", "go-to-line"],
      why: "gUU makes the whole line capitals, and zt brings it to the top.",
    },
  },
  {
    stages: ["ex"],
    task: {
      say: "Change every red to green, and delete every line that has the word draft.",
      start:
        "▮red door, red wall\ndraft: maybe a red roof\nred chair, red table\ndraft: ask for a price\nred lamp\ndraft: no lamp at all\nred cup, red plate\ndraft: buy six\nred bag\ndraft: too small",
      goal: "green door, green wall\ngreen chair, green table\ngreen lamp\ngreen cup, green plate\ngreen bag",
      best: ":g/draft/d<CR>:%s/red/green/g<CR>",
      skills: ["substitute-all", "global"],
      why: ":g works on every line that has a text, and :%s on the whole file.",
    },
  },
  {
    stages: ["macros"],
    task: {
      say: "Give every line the same look as in the goal: a colon for the comma, no space, and the word years at the end.",
      start: "▮Anna, 12\nBen, 9\nCharlotte, 31\nDaniel, 7\nEmma, 44\nFelix, 10\nGrace, 28",
      goal: "Anna:12 years\nBen:9 years\nCharlotte:31 years\nDaniel:7 years\nEmma:44 years\nFelix:10 years\nGrace:28 years",
      best: "qa0f,2s:<Esc>A years<Esc>jq9@a",
      also: [":%s/, \\(.*\\)/:\\1 years/<CR>"],
      skills: ["record", "play", "play-count"],
      why: "Record it once, end on the next line, and play it as often as there are lines.",
    },
  },
];
