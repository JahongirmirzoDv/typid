import type { VimJob } from "./types";

/** Longer texts with a list of notes to work through, for the practice mode "Real jobs". */
export const jobs: readonly VimJob[] = [
  {
    id: "job-lentil-soup",
    title: "A recipe from Teta Samira",
    language: "text",
    start:
      "▮LENTIL SOUP\nfrom the kitchen of Teta Samira\n\nFor 4 people, 35 minutes\n\nThings you need\n- 200 g red lentils\n- 1 onion\n- 2 carrots\n- 1 spoon of cumin\n- 1 litre of water\n- salt and half a lemon\n\nWhat to do\nCut the onion and the carrots into small peaces.\nFry them until they smell sweet.\nAdd the lentils, the cumin and the water.\nLet it boil. Let it boil for 20 minutes, then try it.\nPress the lemon over the soup, and serve it hot.\nWash the lentils until the water is clear.\n\nMy grandchildren eat it with bread (see page 12).\nThe cumin must be fresh.",
    notes: [
      { say: "With the washing it takes 45 minutes, not 35.", has: ["people, 45 minutes"], gone: ["35 minutes"], best: "/35<CR>10<C-a>", skills: ["count-up", "search"] },
      { say: "Teta says 300 g of lentils, or the soup is thin.", has: ["- 300 g red"], gone: ["200 g"], best: "/200<CR>r3", skills: ["replace-char", "search"] },
      { say: "The oil is missing. Write - 2 spoons of oil on a new line under the carrots.", has: ["- 2 carrots\n- 2 spoons of oil\n"], best: "/carr<CR>o- 2 spoons of oil<Esc>", skills: ["open-below", "search"] },
      { say: "peaces means something else. Write pieces.", has: ["small pieces."], gone: ["peaces"], best: "/pea<CR>cwpieces<Esc>", skills: ["change-move", "search"] },
      { say: "Let it boil stands there twice. Take the short sentence out.", has: ["\nLet it boil for 20"], gone: ["Let it boil. "], best: "/Let<CR>das", skills: ["sentence-object", "search"] },
      { say: "Washing comes first. Put the line that starts with Wash right under What to do.", has: ["What to do\nWash the lentils until the water is clear.\n"], gone: ["hot.\nWash"], best: "/Wash<CR>dd?What<CR>p", skills: ["delete-line", "paste", "search-back"] },
      { say: "There is no page 12 any more. The line should end after bread.", has: ["with bread.\n"], gone: ["(see page"], best: "/ (<CR>xda(", skills: ["a-parens", "delete-char", "search"] },
      { say: "Write ground cumin, and not only cumin, in all three places.", has: ["of ground cumin", "the ground cumin and", "The ground cumin must"], gone: [" of cumin", "he cumin"], best: ":%s/cumin/ground &/<CR>", skills: ["substitute-all", "substitute-groups"] },
    ],
    goal: "LENTIL SOUP\nfrom the kitchen of Teta Samira\n\nFor 4 people, 45 minutes\n\nThings you need\n- 300 g red lentils\n- 1 onion\n- 2 carrots\n- 2 spoons of oil\n- 1 spoon of ground cumin\n- 1 litre of water\n- salt and half a lemon\n\nWhat to do\nWash the lentils until the water is clear.\nCut the onion and the carrots into small pieces.\nFry them until they smell sweet.\nAdd the lentils, the ground cumin and the water.\nLet it boil for 20 minutes, then try it.\nPress the lemon over the soup, and serve it hot.\n\nMy grandchildren eat it with bread.\nThe ground cumin must be fresh.",
  },
  {
    id: "job-sports-day",
    title: "The plan for sports day",
    language: "text",
    start:
      "▮SPORTS DAY ON THE HILL\nfriday, 14 june\n\n 9:00  Hello and warm-up\n 9:30  Sack race, children under 8, two rounds\n10:00  Long jump\n10:30  Relay race, all classes\n11:00  Tug of war, parents and teachers\n12:00  Lunch\n13:00  Egg race, children under 8\n14:00  Prizes\n\nTeam captains\nred: Mateo Quispe\nblue: Anneli Saar\ngreen: Femi Adeyemi\nyellow: nobody yet\n\nPlease bring\nwater, a hat, sun cream, sport shoes, a towel\n\nIf it rains, we meet in the big hall.\nIf it rains a lot, we all stay in bed.",
    notes: [
      { say: "The day and the month need capital letters: Friday, 14 June.", has: ["Friday, 14 June"], best: "j~3w~", skills: ["toggle-case", "count-move"] },
      { say: "The sand is wet. Delete the line with the long jump.", has: ["two rounds\n10:30  Relay"], best: "/Long<CR>dd", skills: ["delete-line", "search"] },
      { say: "Both races are for children under 10, not under 8.", has: ["Sack race, children under 10", "Egg race, children under 10"], gone: ["under 8"], best: ":%s/r 8/r 10/<CR>", skills: ["substitute-all", "substitute"] },
      { say: "The cook wants lunch at 11:45.", has: ["11:45  Lunch"], gone: ["12:00"], best: "/Lun<CR>0cW11:45<Esc>", skills: ["change-move", "line-start", "search"] },
      { say: "Yuna Kang is the captain of the yellow team.", has: [": Yuna Kang\n"], gone: ["nobody"], best: "/nob<CR>CYuna Kang<Esc>", skills: ["change-to-end", "search"] },
      { say: "Write the four team colours in capitals: RED, BLUE, GREEN, YELLOW.", has: ["RED: ", "BLUE: ", "GREEN: ", "YELLOW: "], best: ":-3,.norm gUw<CR>", skills: ["normal", "ranges", "case-operator"] },
      { say: "Give each thing to bring its own line, with - and a space in front.", has: ["bring\n- water\n- a hat\n- sun cream\n- sport shoes\n- a towel\n"], best: "/water<CR>I- <Esc>:s/, /\\r- /g<CR>", skills: ["substitute-groups", "substitute-flag-g", "insert-line"] },
      { say: "Nobody will laugh about the last line. Delete it.", has: ["we meet in the big hall."], gone: ["big hall.\n", "a lot"], best: "Gdd", skills: ["delete-line", "file-ends"] },
    ],
    goal: "SPORTS DAY ON THE HILL\nFriday, 14 June\n\n 9:00  Hello and warm-up\n 9:30  Sack race, children under 10, two rounds\n10:30  Relay race, all classes\n11:00  Tug of war, parents and teachers\n11:45  Lunch\n13:00  Egg race, children under 10\n14:00  Prizes\n\nTeam captains\nRED: Mateo Quispe\nBLUE: Anneli Saar\nGREEN: Femi Adeyemi\nYELLOW: Yuna Kang\n\nPlease bring\n- water\n- a hat\n- sun cream\n- sport shoes\n- a towel\n\nIf it rains, we meet in the big hall.",
  },
  {
    id: "job-garden-club",
    title: "Notes from the garden club",
    language: "text",
    start:
      "▮Garden club, 3 March\n\nHere: Ngozi, Piotr, Mei, Hassan\nNot here: Lucia\n\n1. The water pipe\nThe pipe behind the shed is broken. Hassan knows\nsomebody who can repair it for about 90 euros.\n\n2. The shed\nWe paint the shed in April. Piotr brings the paint.\nThe colour is green. Or blue. Mei asks the others.\n\n3. The party\nThe party is on 20 May. Everybody brings a salad.\neverybody brings a plate and a cup.\n\nTo do\nPiotr: buy paint\nMei: ask about the colour\nNgozi: send the invitations\nHassan: call the pipe man\nHassan: find the key of the shed\n\nNEXT MEETING: 7 APRIL AT SIX",
    notes: [
      { say: "Lucia came at the end. Write her name after Hassan in the line Here, and delete the line Not here.", has: ["Mei, Hassan, Lucia\n\n1. The water pipe"], best: "2jA, Lucia<Esc>jdd", skills: ["append-line", "delete-line", "count-move"] },
      { say: "Hassan asked again: it costs 120 euros.", has: ["about 120 euros"], gone: ["90 euros"], best: "/90<CR>cw120<Esc>", skills: ["change-move", "search"] },
      { say: "We call it a hut, not a shed. Change it everywhere.", has: ["behind the hut is", "2. The hut\n", "paint the hut in", "key of the hut"], gone: ["shed"], best: ":%s/shed/hut/<CR>", skills: ["substitute-all", "substitute"] },
      { say: "Everybody wants blue. The line should only say: The colour is blue.", has: ["\nThe colour is blue.\n"], gone: ["Or blue", "asks the others"], best: "?green<CR>Cblue.<Esc>", skills: ["change-to-end", "search-back"] },
      { say: "So the work of Mei is done. Delete her line in the list.", gone: ["\nMei:", "ask about", "the colour\n", "To do\n\n", "\n\nNgozi"], best: "/Mei:<CR>dd", skills: ["delete-line", "search"] },
      { say: "The second sentence about the party needs a capital letter: Everybody.", has: ["\nEverybody brings a plate"], gone: ["everybody"], best: "?every<CR>~", skills: ["toggle-case", "search-back"] },
      { say: "Put the lines under To do in the order of the names.", has: ["To do\nHassan: call the pipe man\nHassan: find", "invitations\nPiotr: buy paint\n\n"], best: "}2jV3j:sort<CR>", skills: ["sort", "range-selection", "visual-lines"] },
      { say: "The last line shouts. Write it like this: Next meeting: 7 April at six", has: ["\nNext meeting: 7 April at six"], best: "Gguu~f7w~", skills: ["case-operator", "toggle-case", "find"] },
    ],
    goal: "Garden club, 3 March\n\nHere: Ngozi, Piotr, Mei, Hassan, Lucia\n\n1. The water pipe\nThe pipe behind the hut is broken. Hassan knows\nsomebody who can repair it for about 120 euros.\n\n2. The hut\nWe paint the hut in April. Piotr brings the paint.\nThe colour is blue.\n\n3. The party\nThe party is on 20 May. Everybody brings a salad.\nEverybody brings a plate and a cup.\n\nTo do\nHassan: call the pipe man\nHassan: find the key of the hut\nNgozi: send the invitations\nPiotr: buy paint\n\nNext meeting: 7 April at six",
  },
  {
    id: "job-lost-parrot",
    title: "A note for the front door",
    language: "text",
    start:
      "▮LOST PARROT\n\nOur parrot Coco flew away on monday. He is green, with\na yellow head, and he is 22 years old.\n\nCoco can say three things:\n\"hello\"\n\"where is my tea\"\n\"goal\"\n\nHe likes nuts. He likes music. He does not like cats.\nHe is shy at first.\n\nDid you see him?\nPlease call\nAna Luz Vargas,\nflat 14,\nphone 555 0163.\n\nWe give 50 euros to the person who finds Coco.\n\nDo not run after Coco. Sing to him, and he comes.",
    notes: [
      { say: "Coco is the cat. The parrot is called Rio. Change the name everywhere.", has: ["parrot Rio flew", "\nRio can", "finds Rio.", "after Rio."], gone: ["Coco"], best: ":%s/Coco/Rio/<CR>", skills: ["substitute-all", "substitute"] },
      { say: "Monday needs a capital letter.", has: ["on Monday."], gone: ["monday"], best: "/mon<CR>~", skills: ["toggle-case", "search"] },
      { say: "He had his birthday last week. He is 23 now.", has: ["is 23 years"], gone: ["22"], best: "j0<C-a>", skills: ["count-up", "line-start"] },
      { say: "Put a star and a space in front of the three things he says.", has: ["things:\n* \"hello\"\n* \"where is my tea\"\n* \"goal\"\n"], best: "/\"h<CR><C-v>jjI* <Esc>", skills: ["block-insert", "block", "search"] },
      { say: "Make one sentence of the first two about food and music: He likes nuts and music.", has: ["\nHe likes nuts and music. He does"], gone: ["He likes music"], best: "/\\. He l<CR>c3w and<Esc>", skills: ["change-move", "count-operator", "search"] },
      { say: "He is not shy at all. Delete that line.", has: ["like cats.\n\nDid you see"], best: "/shy<CR>dd", skills: ["delete-line", "search"] },
      { say: "Put the four lines from Please call to the phone number on one line.", has: ["him?\nPlease call Ana Luz Vargas, flat 14, phone 555 0163.\n"], best: "/Pl<CR>4J", skills: ["join", "search"] },
      { say: "The last paragraph is important. Put it above the one with the 50 euros.", has: ["and he comes.\n\nWe give 50 euros"], gone: ["\n\n\n", "finds Coco.\n", "finds Rio.\n"], best: "Gdap{P", skills: ["paragraph-object", "paste-before", "paragraph-move"] },
    ],
    goal: "LOST PARROT\n\nOur parrot Rio flew away on Monday. He is green, with\na yellow head, and he is 23 years old.\n\nRio can say three things:\n* \"hello\"\n* \"where is my tea\"\n* \"goal\"\n\nHe likes nuts and music. He does not like cats.\n\nDid you see him?\nPlease call Ana Luz Vargas, flat 14, phone 555 0163.\n\nDo not run after Rio. Sing to him, and he comes.\n\nWe give 50 euros to the person who finds Rio.",
  },
  {
    id: "job-quiz-game",
    title: "A quiz for the phone",
    language: "javascript",
    start:
      "▮// A small quiz for the phone.\nlet questions = [\n  { ask: \"How many legs has a spider?\", answer: \"8\" },\n  { ask: \"What is 7 times 6?\", answer: \"42\" },\n  { ask: \"How many days has June?\", answer: \"30\" },\n];\nlet points = 0;\nlet number = 0;\n\nfunction show(text, color) {\n  document.querySelector(\"#box\").textContent = text;\n}\n\nfunction next() {\n  alert(\"next\");\n  if (number === questions.length) {\n    show(\"The end. Points: \" + points, \"green\");\n    return;\n  }\n  show(questions[number].ask, \"black\");\n}\n\nfunction check(guess) {\n  alert(\"check \" + guess);\n  if (guess === questions[number].answer) {\n    points = points + 1;\n  }\n  number = number + 1;\n  next();\n}\n\ndocument.querySelector(\"#start\").onclick = next;",
    notes: [
      { say: "The list of questions never changes. Write const there, not let.", has: ["const questions = ["], gone: ["let questions"], best: "jcwconst<Esc>", skills: ["change-move"] },
      { say: "Ask about May and not June. The answer is 31.", has: ["days has May?\", answer: \"31\""], gone: ["June"], best: "/June<CR>cwMay<Esc><C-a>", skills: ["change-move", "count-up", "search"] },
      { say: "The two alert lines were only for a test. Take them out.", has: ["() {\n  if (", "(guess) {\n  if ("], best: ":g/alert/d<CR>", skills: ["global"] },
      { say: "number is the place in the list. Call it index, everywhere.", has: ["let index = 0;", "if (index ===", "[index].ask", "[index].answer", "index = index + 1;"], gone: ["number"], best: ":%s/number/index/g<CR>", skills: ["substitute-all", "substitute-flag-g"] },
      { say: "show does nothing with the colour. Take it out, there and in both calls.", has: ["show(text)", "+ points);", ".ask);"], gone: [", color", ", \"green\"", ", \"black\""], best: "gg/, \"<CR>dt)n.?, c<CR>2dw", skills: ["operate-find", "dot", "search", "search-next", "search-back"] },
      { say: "At the end say something nicer: Well done! Points: with a space after it.", has: ["show(\"Well done! Points: \" +"], gone: ["The end."], best: "?The<CR>ct:Well done! Points<Esc>", skills: ["operate-find", "search-back"] },
      { say: "Many pages have something called next already. Call the function nextQuestion.", has: ["function nextQuestion() {", "  nextQuestion();", "onclick = nextQuestion;"], gone: ["next(", "= next;"], best: ":%s/\\<next\\>/&Question/<CR>", skills: ["substitute-all", "substitute-groups", "search-patterns"] },
      { say: "Write the counting of the points in the short form: points += 1;", has: ["    points += 1;"], gone: ["points = points"], best: "?= po<CR>c3w+=<Esc>", skills: ["change-move", "count-operator", "search-back"] },
    ],
    goal: "// A small quiz for the phone.\nconst questions = [\n  { ask: \"How many legs has a spider?\", answer: \"8\" },\n  { ask: \"What is 7 times 6?\", answer: \"42\" },\n  { ask: \"How many days has May?\", answer: \"31\" },\n];\nlet points = 0;\nlet index = 0;\n\nfunction show(text) {\n  document.querySelector(\"#box\").textContent = text;\n}\n\nfunction nextQuestion() {\n  if (index === questions.length) {\n    show(\"Well done! Points: \" + points);\n    return;\n  }\n  show(questions[index].ask);\n}\n\nfunction check(guess) {\n  if (guess === questions[index].answer) {\n    points += 1;\n  }\n  index = index + 1;\n  nextQuestion();\n}\n\ndocument.querySelector(\"#start\").onclick = nextQuestion;",
  },
  {
    id: "job-bird-count",
    title: "Counting birds",
    language: "python",
    start:
      "▮# Counts the birds in a notebook file.\nimport csv\nimport os\n\nLEAST = 3\n\ndef load(path):\n  birds = []\n  with open(path) as file:\n    for row in csv.reader(file):\n      birds.append(row[0])\n  return birds\n\ndef count(birds):\n  d = {}\n  for bird in birds:\n    if bird in d:\n      d[bird] = d[bird] + 1\n    else:\n      d[bird] = 1\n  return d\n\ndef show(d, title):\n  for name in sorted(d):\n    # print(d)\n    # print(len(d))\n    # print(\"-----\")\n    if d[name] > LEAST:\n      print(name, d[name])\n\ndef main():\n  birds = load(\"march.csv\")\n  birds = load(\"april.csv\")\n  show(count(birds), \"Birds in April\")\nmain()",
    notes: [
      { say: "os is never used. Delete its line.", has: ["import csv\n\nLEAST"], best: "2jdd", skills: ["delete-line", "count-move"] },
      { say: "Wren and wren are the same bird. Write row[0].lower() where the row goes into the list.", has: ["birds.append(row[0].lower())"], best: "/]<CR>na.lower()<Esc>", skills: ["append", "search", "search-next"] },
      { say: "d says nothing. Call it counts, everywhere.", has: ["counts = {}", "bird in counts:", "counts[bird] = counts[bird] + 1", "counts[bird] = 1", "return counts\n", "show(counts,", "sorted(counts)", "if counts[name]", "counts[name])"], gone: ["  d = {}", "d[bird]", "return d\n", "(d,", "sorted(d)", "d[name]"], best: ":%s/\\<d\\>/counts/g<CR>", skills: ["substitute-all", "substitute-flag-g", "search-patterns"] },
      { say: "The three print lines with a # are from last week. Take them out.", has: ["):\n    if "], best: "/# p<CR>3dd", skills: ["count-operator", "delete-line", "search"] },
      { say: "Nobody sees the title. Write print(title) as the first line inside show.", has: ["title):\n  print(title)\n"], best: "kOprint(title)<Esc>", skills: ["open-above"] },
      { say: "Show the birds that came exactly 3 times, too: >= and not only >.", has: ["] >= LEAST"], gone: ["> LEAST"], best: "/ LEA<CR>i=<Esc>", skills: ["insert", "search"] },
      { say: "We only want April. Delete the line that loads March.", has: ["main():\n  birds = load(\"april.csv\")"], best: "/mar<CR>dd", skills: ["delete-line", "search"] },
      { say: "Put an empty line above the last line, as between the other parts.", has: ["April\")\n\nmain()"], best: "GO<Esc>", skills: ["open-above", "file-ends"] },
    ],
    goal: "# Counts the birds in a notebook file.\nimport csv\n\nLEAST = 3\n\ndef load(path):\n  birds = []\n  with open(path) as file:\n    for row in csv.reader(file):\n      birds.append(row[0].lower())\n  return birds\n\ndef count(birds):\n  counts = {}\n  for bird in birds:\n    if bird in counts:\n      counts[bird] = counts[bird] + 1\n    else:\n      counts[bird] = 1\n  return counts\n\ndef show(counts, title):\n  print(title)\n  for name in sorted(counts):\n    if counts[name] >= LEAST:\n      print(name, counts[name])\n\ndef main():\n  birds = load(\"april.csv\")\n  show(count(birds), \"Birds in April\")\n\nmain()",
  },
  {
    id: "job-bakery-page",
    title: "The page of a bakery",
    language: "html",
    start:
      "▮<!doctype html>\n<html lang=\"en\">\n<head>\n  <title>Untitled page</title>\n  <link rel=\"stylesheet\" href=\"old.css\">\n</head>\n<body>\n  <h1>Welcome to our website</h1>\n  <p>We bake <b>every</b> morning, from five on.</p>\n\n  <h2>Bread</h2>\n  <ul>\n    <li>Rye bread 4.20</li>\n    <li>White bread 3.10</li>\n    <li>Flat bread 2.80</li>\n  </ul>\n\n  <!-- <p>Closed in August</p> -->\n  <!-- <p>Closed on 1 May</p> -->\n\n  <h2>Find us</h2>\n  <p>12 Mill Lane, next to the post office</p>\n  <img src=\"shop.jpg\">\n  <a href=\"map.html\">here</a>\n</body>\n</html>",
    notes: [
      { say: "The page still has no real title. Make it: Dana's Bakery", has: ["<title>Dana's Bakery</title>"], best: "/Unt<CR>citDana's Bakery<Esc>", skills: ["tag-object", "search"] },
      { say: "The style file has a new name: bakery.css", has: ["href=\"bakery.css\""], gone: ["old.css"], best: "/old<CR>cwbakery<Esc>", skills: ["change-move", "search"] },
      { say: "Everybody welcomes everybody. Make the big heading: Fresh bread since 1962", has: ["<h1>Fresh bread since 1962</h1>"], best: "/Wel<CR>citFresh bread since 1962<Esc>", skills: ["tag-object", "search"] },
      { say: "The word every does not have to be bold. Take the two b tags away and keep the word.", has: ["bake every morning"], gone: ["<b>", "</b>"], best: "/eve<CR>ditvatP", skills: ["tag-object", "visual-paste", "visual-object", "search"] },
      { say: "Flat bread sells best. Put it first in the list.", has: ["<ul>\n    <li>Flat bread 2.80</li>\n    <li>Rye"], gone: ["White bread 3.10</li>\n    <li>Flat"], best: "/Flat<CR>dd2kP", skills: ["delete-line", "paste-before", "count-move"] },
      { say: "The two lines about closed days are old. Delete them and the empty line under them.", has: ["</ul>\n\n  <h2>Find us"], best: "/--<CR>dap", skills: ["paragraph-object", "search"] },
      { say: "Some people cannot see the picture. Add alt=\"Our shop\" after the src part.", has: ["<img src=\"shop.jpg\" alt=\"Our shop\">"], best: "/jpg<CR>f>i alt=\"Our shop\"<Esc>", skills: ["insert", "find", "search"] },
      { say: "A link should say where it goes. Change here to: How to find our shop", has: [">How to find our shop</a>"], gone: [">here<"], best: "/her<CR>citHow to find our shop<Esc>", skills: ["tag-object", "search"] },
    ],
    goal: "<!doctype html>\n<html lang=\"en\">\n<head>\n  <title>Dana's Bakery</title>\n  <link rel=\"stylesheet\" href=\"bakery.css\">\n</head>\n<body>\n  <h1>Fresh bread since 1962</h1>\n  <p>We bake every morning, from five on.</p>\n\n  <h2>Bread</h2>\n  <ul>\n    <li>Flat bread 2.80</li>\n    <li>Rye bread 4.20</li>\n    <li>White bread 3.10</li>\n  </ul>\n\n  <h2>Find us</h2>\n  <p>12 Mill Lane, next to the post office</p>\n  <img src=\"shop.jpg\" alt=\"Our shop\">\n  <a href=\"map.html\">How to find our shop</a>\n</body>\n</html>",
  },
  {
    id: "job-shop-style",
    title: "The colours of a shop",
    language: "css",
    start:
      "▮/* Our blue is #1d4ed8. */\nbody {\n  font-family: sans-serif;\n  margin: 0px;\n}\n\nh1 {\n  border: 1px solid red;\n  color: #1d4ed8;\n  font-size: 24px;\n}\n\n.button {\n  border: 1px solid red;\n  background: #1d4ed8;\n  color: #fff;\n  padding: 4px 8px;\n}\n\n.old-banner {\n  width: 100%;\n  background: yellow;\n}\n\n.menu li {\n  display: inline;\n  padding: 4px 8px;\n  color: #1d4ed8;\n}\n\n.footer { color: grey; margin: 40px; text-align: left; }",
    notes: [
      { say: "Our blue is darker now: #1e3a8a. Change it everywhere.", has: ["blue is #1e3a8a", "color: #1e3a8a;\n  font", "background: #1e3a8a;", "color: #1e3a8a;\n}"], gone: ["#1d4ed8"], best: ":%s/1d4ed8/1e3a8a/<CR>", skills: ["substitute-all", "substitute"] },
      { say: "Zero needs no px. Write margin: 0;", has: ["  margin: 0;"], gone: [" 0px"], best: "gg/0p<CR>lde", skills: ["delete-move", "search"] },
      { say: "The heading is too small. Make it 32px.", has: ["font-size: 32px;"], gone: ["24px"], best: "/24<CR>8<C-a>", skills: ["count-up", "search"] },
      { say: "The red borders were only for a test. Take both lines out.", has: ["h1 {\n  color:", ".button {\n  background:"], best: ":g/red/d<CR>", skills: ["global"] },
      { say: "Say white on the button, not #fff.", has: ["  color: white;"], gone: ["#fff"], best: "/#f<CR>ct;white<Esc>", skills: ["operate-find", "search"] },
      { say: "Buttons and menu items need more room: 8px 16px in place of 4px 8px, both times.", has: ["padding: 8px 16px;\n}", "padding: 8px 16px;\n  color"], gone: ["4px 8px"], best: ":%s/4px 8px/8px 16px/<CR>", skills: ["substitute-all", "substitute"] },
      { say: "No page uses .old-banner any more. Delete the whole rule and the empty line under it.", has: ["px;\n}\n\n.menu li {"], best: "/old<CR>dap", skills: ["paragraph-object", "search"] },
      { say: "Write the rule for .footer like the others: each part on its own line, two spaces in.", has: [".footer {\n  color: grey;\n  margin: 40px;\n  text-align: left;\n}"], best: "G:s/\\([{;]\\) /\\1\\r  /g<CR><lt><lt>", skills: ["substitute-groups", "substitute-flag-g", "indent-line"] },
    ],
    goal: "/* Our blue is #1e3a8a. */\nbody {\n  font-family: sans-serif;\n  margin: 0;\n}\n\nh1 {\n  color: #1e3a8a;\n  font-size: 32px;\n}\n\n.button {\n  background: #1e3a8a;\n  color: white;\n  padding: 8px 16px;\n}\n\n.menu li {\n  display: inline;\n  padding: 8px 16px;\n  color: #1e3a8a;\n}\n\n.footer {\n  color: grey;\n  margin: 40px;\n  text-align: left;\n}",
  },
];
