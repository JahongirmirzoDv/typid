/**
 * Original practice text for lessons, tests and tips.
 *
 * Every line in this file was written for Typid: nothing is copied from books,
 * websites or other typing tutors, so it needs no entry in `credits.ts`.
 * Spelling is British with -ize endings ("colour", "organize").
 *
 * - `SENTENCES`: single sentences for capitals-and-punctuation lessons and tests.
 * - `PARAGRAPHS`: longer titled passages for checkpoints and endurance practice.
 * - `PANGRAMS`: sentences that use all 26 letters, for the alphabet checkpoint.
 * - `TRICKY_WORDS`: words people often misspell or stumble over.
 * - `TIPS`: one-line typing advice to show between lessons.
 */

/** A titled passage of several sentences, typed as one block with no line breaks. */
export interface Paragraph {
  /** A short heading to show above the text; it is not typed. */
  title: string;
  /** 350 to 700 characters: letters, spaces and , . ' " ? ! : ; - ( ) only. No digits. */
  text: string;
}

/**
 * Sentences of 30 to 90 characters with normal capitals and end punctuation.
 * They use only letters, spaces and , ' . ? ! so they suit learners who have
 * just met Shift and the basic punctuation keys. Every letter of the alphabet
 * appears in at least 40 of them. Grouped by subject in the source, in this order:
 * nature, daily life, learning, travel, food, science, sport, work, weather, typing.
 */
export const SENTENCES: string[] = [
  // Nature
  "The river bends twice before it reaches the quiet village.",
  "A fox trotted across the frozen field just before sunrise.",
  "Tall pines sway gently when the evening breeze arrives.",
  "Bees zigzag between the flowers on warm afternoons.",
  "The old oak drops hundreds of acorns every autumn.",
  "Have you ever watched a spider build its web at dawn?",
  "Moss grows thick on the shady side of the stone wall.",
  "A pair of swans glided across the lake without a sound.",
  "Jays love to bury acorns and forget where they put them.",
  "The meadow buzzes with crickets on hot summer nights.",
  "Six ducklings followed their mother along the muddy bank.",
  "Quails hide in the tall grass at the edge of the farm.",
  "A lizard dozed on the warm rock for most of the morning.",
  "Owls can turn their heads much farther than we can.",
  "The waterfall roars loudest after a week of heavy rain.",
  "Wild jasmine fills the garden with a sweet evening scent.",
  "Foxgloves and daisies grow side by side along the path.",
  "The squirrel leaped from branch to branch with amazing ease.",
  "Dragonflies hover above the pond like tiny helicopters.",
  "A hedgehog shuffled through the leaves looking for supper.",
  "Every snowflake that lands on your glove has six sides.",
  "The mountain looked purple and hazy in the fading light.",
  "Frogs began to sing as soon as the first drops fell.",
  "An eagle circled high above the valley, barely moving its wings.",
  "Tiny green shoots pushed up through the soil after the rain.",
  "The tide left behind shells, pebbles and a very surprised crab.",
  "Otters are known to juggle small pebbles with their paws.",
  "A zebra's stripes are as unique as a person's fingerprints.",
  "Maple leaves turn orange, red and gold before they fall.",
  "The forest floor was soft with moss and fallen needles.",
  "Jellyfish have drifted through the oceans for millions of years.",
  "Deer came down to the stream to drink in the quiet dusk.",
  "A woodpecker knocked on the trunk like a patient visitor.",
  "The desert blooms for a few days after a rare shower.",
  "Ivy climbed the old brick wall and wrapped around the gate.",
  "Herons stand perfectly still and wait for a fish to pass.",
  "The breeze carried the smell of pine and wet earth.",
  "Glaciers move so slowly that you cannot see them flow.",
  "A family of badgers lives under the roots of that beech tree.",
  "Butterflies taste with their feet, which is quite a trick.",
  "The lake froze over and the ducks walked across it.",
  "Exotic orchids grow high in the branches of jungle trees.",
  "Wolves howl to keep in touch with the rest of the pack.",
  "A kingfisher flashed past in a blur of blue and orange.",
  "Thick fog rolled in from the sea and hid the lighthouse.",
  "Sunflowers turn their faces to follow the morning sun.",
  "The cave was cool, quiet and full of dripping water.",
  "Ants can carry objects many times heavier than themselves.",
  "Bamboo is a grass, yet it can grow taller than a house.",
  "A quiet pond can be home to a dozen kinds of insects.",
  "The jungle wakes up early with squawks, chirps and buzzing.",
  "Penguins huddle together to keep warm in the freezing wind.",
  "Baby turtles hurry across the sand to reach the waves.",
  "Fireflies blinked above the grass like tiny lanterns.",
  "The oxen grazed lazily beside the wooden fence.",
  "Lichens grow very slowly on rocks, walls and old branches.",
  "A fox and her cubs relaxed in the last patch of sunshine.",
  "Bluebells cover the woodland floor every spring.",
  "Pebbles on the beach are polished smooth by the waves.",
  "The equinox brings nearly equal hours of daylight and darkness.",
  // Daily life
  "Please remember to water the plants before you leave.",
  "I always make my bed as soon as I get up.",
  "The kettle whistles when the water is ready for tea.",
  "We fixed the squeaky door with a single drop of oil.",
  "Jamal walks his dog around the block every evening.",
  "Could you pick up some milk on your way home?",
  "My grandmother knits a new scarf for me every winter.",
  "The laundry dried quickly in the warm breeze.",
  "Zoe organized her bookshelf by size and then by colour.",
  "Our neighbours brought over a box of fresh plums.",
  "I lost my keys again, and they were in my jacket pocket.",
  "The alarm rings at six, but I snooze it until quarter past.",
  "Julia packed her lunch, her notebook and an extra jumper.",
  "We queue for the bus at the corner by the bakery.",
  "He fixed the leaky tap with a wrench and a lot of patience.",
  "Sunday mornings are for pancakes and lazy conversations.",
  "The cat squeezed itself into a box that was far too small.",
  "Don't forget to switch off the lights when you go out.",
  "I like to jot down three good things before I go to sleep.",
  "The vacuum cleaner makes the dog jump every single time.",
  "Our kitchen smells amazing when Dad makes his spicy soup.",
  "She keeps a jar of coins on the shelf for rainy days.",
  "Wash your hands, dry them well and come to the table.",
  "The zip on my backpack broke just before the trip.",
  "We painted the bedroom a soft shade of yellow.",
  "A good night's sleep makes everything easier the next day.",
  "The twins take turns to choose the bedtime story.",
  "I prefer to read by the window when the light is good.",
  "Mix the paint well before you start on the fence.",
  "He jogs for twenty minutes before breakfast each day.",
  "It's my turn to wash the dishes and yours to dry them.",
  "The fridge hums quietly in the corner of the kitchen.",
  "My little sister asks a dozen questions before breakfast.",
  "We keep extra blankets in the box under the bed.",
  "The postman waved as he cycled past our gate.",
  "Fold the towels neatly and put them in the cupboard.",
  "Grandpa dozes in his armchair after a big lunch.",
  "I wrote the shopping list on the back of an envelope.",
  "Jenny fixed her bike chain and was back on the road in minutes.",
  "The quilt on my bed was made by my great aunt.",
  "Take a deep breath, relax your shoulders and begin again.",
  "We always eat together on Friday evenings.",
  "The puzzle on the table has been there for a week.",
  "A quick tidy up now saves a long clean up later.",
  "He irons his shirts while listening to jazz on the radio.",
  "The baby giggles whenever the dog wags its tail.",
  "I set six places at the table and lit a candle.",
  "Mum's old car still starts on the first try, just about.",
  "Leave your muddy boots by the door, please.",
  "The clock in the hall is exactly five minutes fast.",
  "We borrowed a ladder to fix the light above the stairs.",
  "A warm bath is the best way to end a busy day.",
  "Jasper fed the fish and topped up their tank.",
  "My desk is tidy on Monday and crazy by Friday.",
  "They share a quiet cup of tea before the house wakes up.",
  "The recycling goes out on Tuesday and the rubbish on Friday.",
  "I can never find matching socks in the morning.",
  "Our front door is bright red, so it is easy to find.",
  "Text me when you arrive so I know you are safe.",
  "She hums the same tune every time she waters the garden.",
  // Learning
  "Practise a little every day and the skill will grow.",
  "Mistakes are proof that you are trying something new.",
  "Ask a question whenever something does not make sense.",
  "The quiz covers the six chapters we read this month.",
  "Reading aloud helps you notice where a sentence stumbles.",
  "Our teacher explains hard ideas with simple examples.",
  "I learned to juggle by dropping the balls a thousand times.",
  "Take a short break when your mind begins to wander.",
  "A good dictionary is a quiet and patient friend.",
  "She memorized the poem by writing it out by hand.",
  "Zero is a number that took people a long time to invent.",
  "The more you explain an idea, the better you understand it.",
  "Jot down the key points while the lesson is still fresh.",
  "Curiosity is the engine that keeps learning moving.",
  "He solved the puzzle by working backwards from the answer.",
  "Learning a language opens a door to another world.",
  "Every expert was once a beginner who refused to quit.",
  "Sketch the problem first, then look for the next step.",
  "We quizzed each other on capital cities during the journey.",
  "Slow and correct beats fast and sloppy every time.",
  "The library is quiet, warm and full of surprises.",
  "Check your work twice before you hand it in.",
  "A new word is easier to remember if you use it right away.",
  "History is full of people who asked brave questions.",
  "Mix up your subjects to keep your brain awake.",
  "Good notes are short, clear and written in your own words.",
  "The science fair project took six weeks to complete.",
  "I finally understand fractions, and it feels amazing.",
  "Teach a friend what you learned and you will learn it twice.",
  "An hour of focus is worth a whole afternoon of distraction.",
  "Julian reads one chapter each night before he sleeps.",
  "Equations look scary until you take them one step at a time.",
  "Our class visited the museum to see the dinosaur bones.",
  "Knowledge grows when it is shared with others.",
  "It's fine to be puzzled, because puzzles can be solved.",
  "Practise the tricky part slowly until it feels easy.",
  "The exam was hard, but I was well prepared for it.",
  "Maps, graphs and charts can explain what words cannot.",
  "She organizes her notes with coloured tabs and labels.",
  "Learning to type is like learning to ride a bicycle.",
  "Give your eyes a rest by looking out of the window.",
  "Why not review yesterday's lesson before starting a new one?",
  "The quickest way to improve is to fix one thing at a time.",
  "A journal helps you see how far you have come.",
  "Experts make it look easy because they practised for years.",
  "Every puzzle you solve makes the next one less scary.",
  "We learned how volcanoes work by building a model.",
  "Sleep helps your brain store what you studied today.",
  "Be kind to yourself when a lesson does not go well.",
  "Small goals are easier to reach and just as rewarding.",
  "I keep a list of words that I always spell wrong.",
  "The professor's joke made the whole lecture hall relax.",
  "Break a big task into pieces and begin with the smallest.",
  "Zigzag through the topics and come back to the hard ones.",
  "Being wrong is just the first step towards being right.",
  "Our maths club meets on Wednesdays after lunch.",
  "Read the question carefully before you write your answer.",
  "A quiet desk and a clear plan make study much easier.",
  "You will be amazed by what ten minutes a day can do.",
  "Next week we will explore how plants make their own food.",
  // Travel
  "The train leaves at dawn, so pack your bag tonight.",
  "We crossed the bridge just as the sun came up.",
  "A window seat is the best place to watch the clouds.",
  "The ferry rocked gently as it left the harbour.",
  "Jordan forgot his passport and had to dash back home.",
  "Our taxi zipped through the quiet streets before sunrise.",
  "Keep your ticket safe until the end of the journey.",
  "The map showed a shortcut through the old quarter.",
  "We explored the market and tasted six kinds of cheese.",
  "Every journey begins with a single step out of the door.",
  "The mountain road zigzags all the way to the summit.",
  "Have you packed a jumper in case the evening is cold?",
  "A friendly local showed us the way to the museum.",
  "The plane rose above the clouds into bright sunshine.",
  "I always buy a postcard for my grandparents.",
  "The express train does not stop at the smaller stations.",
  "We pitched the tent beside a quiet, sparkling lake.",
  "Suitcases with wheels make long walks far less painful.",
  "The bus was late, so we had time for a quick snack.",
  "Venice is a city where many streets are made of water.",
  "Travel light and you will enjoy the journey much more.",
  "The night sky in the desert is crowded with stars.",
  "Our guide explained the history of the ancient walls.",
  "A rattling truck carried us across the dusty plain to the camp.",
  "I love the buzz of a busy station on a Friday evening.",
  "Remember to exchange some money before you fly.",
  "The queue at the border moved faster than we expected.",
  "We cycled along the coast and stopped at every beach.",
  "A long flight is a good excuse to finish a book.",
  "The village square was lively with music and dancing.",
  "Jet lag made me sleepy at lunch and wide awake at midnight.",
  "The hotel was small, cosy and just a short walk from the sea.",
  "Follow the yellow signs and you will find the exit.",
  "Our kayak glided quietly past the sleeping seals.",
  "The view from the top was worth every single step.",
  "Zurich greeted us with rain, bells and wonderful chocolate.",
  "Pack an extra pair of socks, because feet get wet.",
  "We asked for directions in three different languages.",
  "The old tram rattles up the hill every ten minutes.",
  "Maya keeps a journal of every place she visits.",
  "It took six hours to drive across the wide valley.",
  "Small cafes are the best places to watch a city wake up.",
  "The lighthouse keeper waved as our boat sailed by.",
  "Next summer we hope to visit the lakes in the north.",
  "Don't judge a town until you have walked its back streets.",
  "A cable car lifted us quickly above the treetops.",
  "We missed the last bus and enjoyed a moonlit walk instead.",
  "The airport was calm and quiet at five in the morning.",
  "Local buses are slow, cheap and full of friendly faces.",
  "I can't wait to explore the caves along the coast.",
  "A good pair of boots is the best travel companion.",
  "The journey home always seems quicker than the way out.",
  "Six of us squeezed into a tiny car for the ride to the pier.",
  "The station clock, the whistle and the steam felt magical.",
  "Where would you go if you could travel anywhere?",
  "We watched the sunset from the deck of the ferry.",
  "Luggage tags make it easy to recognize your bag.",
  "The quay was busy with fishing boats and hungry gulls.",
  // Food
  "Fresh bread smells best when it is still warm.",
  "Squeeze a lemon over the fish just before serving.",
  "My aunt makes the best apple pie in the whole valley.",
  "Mix the flour, eggs and milk until the batter is smooth.",
  "A pinch of salt brings out the flavour of ripe tomatoes.",
  "We picked juicy blackberries along the garden wall.",
  "The pizza came out of the oven bubbling and golden.",
  "Would you like extra cheese on your baked potato?",
  "Chop the onions quickly before they make you cry.",
  "Jam on toast is a simple and perfect breakfast.",
  "The soup needs a few more minutes and a little pepper.",
  "Zucchini grows so fast that we give it to the neighbours.",
  "A good curry fills the whole house with a warm smell.",
  "Rinse the rice until the water runs clear.",
  "He drizzled honey over a bowl of yoghurt and walnuts.",
  "Frozen peas are a quick way to add colour to a meal.",
  "The bakery sells out of croissants before eight.",
  "I prefer my porridge with banana and a dash of cinnamon.",
  "Grandma's recipe book is full of notes and jam stains.",
  "Mangoes are sweetest when they are soft and fragrant.",
  "Knead the dough for six minutes, then let it rest.",
  "A crisp salad is welcome on a hot summer evening.",
  "The quiche was light, cheesy and gone in five minutes.",
  "Roast the vegetables with olive oil and a sprig of rosemary.",
  "Jelly wobbles on the plate and makes everyone smile.",
  "We shared a huge bowl of noodles at the night market.",
  "Taste the sauce and adjust the seasoning before you serve.",
  "Popcorn jumps in the pan when the kernels get hot.",
  "Fresh basil makes a plain tomato sandwich taste special.",
  "The chef whisked the eggs until they were pale and fluffy.",
  "Pancakes with maple syrup are worth getting up for.",
  "Beans on toast is quick, cheap and surprisingly filling.",
  "A squeeze of lime wakes up a bowl of plain rice.",
  "Let the cake cool completely before you add the icing.",
  "I burned the first batch, but the next six were excellent.",
  "Dumplings take patience to fold and seconds to eat.",
  "The orchard is full of pears, plums and buzzing wasps.",
  "Ginger and garlic sizzled in the hot pan.",
  "Share a meal with a friend and it tastes even better.",
  "He packed a box of sandwiches, carrots and juice.",
  "The spice market was a maze of colours and smells.",
  "Oats, raisins and honey make a quick and tasty snack.",
  "Peel the oranges and divide them into equal pieces.",
  "A slow breakfast is my favourite part of the weekend.",
  "Why does toast always land butter side down?",
  "Vanilla, cocoa and a pinch of salt make magic together.",
  "We grilled corn on the fire and ate it with our hands.",
  "The waiter recommended the mixed mushroom risotto.",
  "Kiwi, mango and pineapple make an exotic fruit salad.",
  "Drink a glass of water before you reach for a snack.",
  "Our picnic had six kinds of sandwich and a jug of lemonade.",
  "The stew bubbled quietly on the stove all afternoon.",
  "Crunchy apples are perfect for a lunch box.",
  "I'm learning to bake bread, and my kitchen is a mess.",
  "Sprinkle some zest on top to make the dessert sparkle.",
  "She cut the cake into a dozen equal squares.",
  "Pickled onions add a sharp kick to a cheese sandwich.",
  "Is there anything better than hot soup on a cold day?",
  // Science
  "Light from the sun takes about eight minutes to reach us.",
  "Water expands when it freezes, which is why ice floats.",
  "A magnet attracts iron but ignores wood and plastic.",
  "The moon pulls on the oceans and causes the tides.",
  "Plants turn sunlight, water and air into food.",
  "Jupiter is so large that all the other planets could fit inside it.",
  "Sound travels faster through water than through air.",
  "Oxygen makes up about a fifth of the air we breathe.",
  "Every experiment begins with a clear question.",
  "Quartz crystals help many clocks keep accurate time.",
  "A prism splits white light into a band of colours.",
  "Bones are light, strong and constantly renewing themselves.",
  "The galaxy we live in contains billions of stars.",
  "Zinc, copper and iron are metals found in the earth.",
  "Bats find their way in the dark by listening to echoes.",
  "Gravity keeps our feet on the ground and the moon in orbit.",
  "A microscope reveals a busy world in a drop of pond water.",
  "Volcanoes erupt when molten rock pushes up from below.",
  "Your heart beats about a hundred thousand times a day.",
  "X rays let doctors see the bones inside your body.",
  "Electricity flows easily through copper wire.",
  "Scientists test an idea many times before they trust it.",
  "Fossils are clues left behind by ancient plants and animals.",
  "The equator is an imaginary line around the middle of the earth.",
  "Hot air rises, which is how a balloon can lift a basket.",
  "A year is the time the earth takes to circle the sun.",
  "Lightning is a giant spark that jumps through the sky.",
  "Atoms are far too small to see with an ordinary microscope.",
  "Salt dissolves in water, but sand just sinks to the bottom.",
  "Mixing blue and yellow paint makes a shade of green.",
  "Telescopes collect light from objects very far away.",
  "Venus is the hottest planet, even though Mercury is closer to the sun.",
  "A lever lets you lift a heavy load with a small push.",
  "The brain uses a surprising amount of the body's energy.",
  "Rainbows appear when sunlight passes through raindrops.",
  "Quiet labs and careful notes lead to good discoveries.",
  "Wind is simply air moving from one place to another.",
  "Ice at the poles reflects sunlight back into space.",
  "Bacteria are tiny, and most of them are harmless or helpful.",
  "Why is the sky blue and the sunset orange?",
  "A pendulum swings at a steady pace, which makes it useful in clocks.",
  "Engineers explore how to make bridges both light and strong.",
  "Seeds can wait for years until conditions are just right.",
  "The axis of the earth is tilted, which gives us seasons.",
  "Friction slows things down and also keeps us from slipping.",
  "Frozen comets grow long tails when they approach the sun.",
  "A hypothesis is just a careful word for an idea you can test.",
  "Squid and octopuses can change colour in the blink of an eye.",
  "Yeast makes bread rise by producing tiny bubbles of gas.",
  "Measure twice, record everything and repeat the experiment.",
  "Mars looks red because its dust is rich in rusty iron.",
  "Vibrations in the air are what our ears hear as sound.",
  "Dissolved minerals give some lakes a bright turquoise colour.",
  "Jets of hot water shoot from geysers at regular intervals.",
  "An ecosystem is a community of living things and their home.",
  "The freezing point of water is the melting point of ice.",
  "Black holes have gravity so strong that light cannot escape.",
  "Curious people have always looked up and wondered.",
  // Sport
  "The goalkeeper dived to her left and saved the penalty.",
  "Stretch your legs before you start a long run.",
  "Our team won the relay by less than a second.",
  "He practises his jump shot for an hour after school.",
  "The crowd cheered as the runners turned the final bend.",
  "Swimming is a great way to exercise every muscle.",
  "Jess scored twice in the last five minutes of the match.",
  "A good coach knows when to push and when to praise.",
  "The cyclists zoomed down the hill in a colourful line.",
  "Tennis demands quick feet and an even quicker mind.",
  "We played football in the park until it got dark.",
  "The marathon route passes six bridges and a zoo.",
  "Keep your eye on the ball and your knees slightly bent.",
  "She trains before dawn while the pool is quiet.",
  "The referee blew the whistle and the game began.",
  "Judo teaches balance, respect and how to fall safely.",
  "Every champion started as a beginner who kept showing up.",
  "The boxer skipped rope to warm up before the session.",
  "Our hockey team practises on a frozen pond in winter.",
  "A fair game is more fun than an easy victory.",
  "He jogged around the lake, then relaxed on the grass.",
  "The gymnast landed perfectly and smiled at the judges.",
  "Basketball players learn to dribble without looking down.",
  "Win or lose, we always shake hands at the end.",
  "The surfers waited patiently for the next big wave.",
  "Yoga helps you breathe slowly and stretch gently.",
  "A quick sprint at the end secured the bronze medal.",
  "The kayak race starts at the bridge and ends at the quay.",
  "Volleyball on the beach is harder than it looks.",
  "She fixed her laces, took a breath and ran onto the pitch.",
  "The skier zigzagged down the slope in a spray of snow.",
  "Practise the basics until you can do them without thinking.",
  "Table tennis rewards sharp eyes and relaxed wrists.",
  "Our captain always thanks the other team after a match.",
  "Rowing together takes rhythm, trust and strong arms.",
  "The archer breathed out slowly and released the arrow.",
  "Jumping rope is a quick way to warm up on a cold day.",
  "Fencing is like chess played at lightning speed.",
  "They climbed the rock face using ropes and steady nerves.",
  "A good warm up protects your muscles from injury.",
  "The quarterback threw a long pass down the field.",
  "Skating backwards took me six lessons to learn.",
  "Badminton is fast, light and great fun in the garden.",
  "The whole village turned out to watch the cricket final.",
  "Running with a friend makes the miles go by quickly.",
  "He equalled the school record in the high jump.",
  "Drink plenty of water before, during and after exercise.",
  "The horse cleared every jump and trotted home proudly.",
  "Zach learned to swim in the lake near his grandparents' house.",
  "Sportsmanship means playing hard and staying kind.",
  "The final whistle blew and the players hugged each other.",
  "Golf looks relaxed, but it takes exact timing.",
  "Our relay squad practised baton changes all week.",
  "A steady pace will carry you farther than a wild dash.",
  "Mixed teams often make the most exciting matches.",
  "The diver jumped, twisted twice and barely made a splash.",
  // Work
  "A clear plan makes a big project feel manageable.",
  "Please send me the report before the end of the day.",
  "We hold a quick meeting every Monday morning.",
  "Jo answered sixty emails before her first coffee.",
  "The carpenter measured the plank twice and cut it once.",
  "Good teamwork means listening as much as talking.",
  "Finish the hardest task first and the rest feels lighter.",
  "The nurse checked on every patient before the shift ended.",
  "I organize my desk at the end of each week.",
  "Our office has a quiet zone for people who need to focus.",
  "The baker starts work long before the sun comes up.",
  "A deadline can be stressful, but it also helps you focus.",
  "He explained the budget with a simple pie chart.",
  "Farmers rise early, whatever the weather brings.",
  "Save your work often, just in case the power fails.",
  "The mechanic fixed the engine and adjusted the brakes.",
  "Thank your colleagues when they help you out.",
  "Quality matters more than speed in most jobs.",
  "She juggles two projects and still leaves on time.",
  "The pilot greeted the passengers and checked the weather.",
  "A short walk at lunch can refresh a tired mind.",
  "We need six volunteers to help set up the hall.",
  "The plumber arrived early and solved the problem quickly.",
  "Write the summary first so the reader knows what to expect.",
  "The journalist asked sharp questions and took careful notes.",
  "Every job is easier when you have the right tools.",
  "Our boss brings a box of pastries on the last Friday of the month.",
  "The firefighters practise drills until every move is automatic.",
  "I keep a list of small tasks for quiet afternoons.",
  "A tidy inbox is a rare and wonderful thing.",
  "The gardener prunes the roses every March.",
  "Ask for help early instead of struggling in silence.",
  "He typed up the minutes and shared them with the team.",
  "The vet examined the puppy and gave it a gentle pat.",
  "Flexible hours let parents collect their children from school.",
  "A kind word from a manager can brighten a whole week.",
  "The librarian knows exactly where every book belongs.",
  "We reviewed the project and listed what went well.",
  "Zara designs websites that are simple and quick to use.",
  "Take regular breaks to rest your eyes and stretch your back.",
  "The electrician labelled every switch in the fuse box.",
  "Being on time shows respect for other people.",
  "The chef tasted each dish before it left the kitchen.",
  "My job is to make complex ideas easy to understand.",
  "Typing quickly saves hours over the course of a year.",
  "The bus driver knows most of the passengers by name.",
  "Jake emptied the dishwasher before anyone asked.",
  "A good question can be worth more than a quick answer.",
  "The architect sketched six versions of the new library.",
  "We celebrated the launch with pizza and a quiz.",
  "Plan your day in the morning and review it in the evening.",
  "The tailor adjusted the jacket until it fitted perfectly.",
  "Double check the figures before you send the invoice.",
  "Her first job was delivering newspapers on a bicycle.",
  "The team relaxed once the final exam papers were marked.",
  "Work is easier to enjoy when you can see your progress.",
  // Weather
  "Dark clouds gathered over the hills before the storm.",
  "The forecast says it will be sunny by the weekend.",
  "Rain drummed on the roof all through the night.",
  "A gentle breeze kept the afternoon pleasantly cool.",
  "Fog covered the valley like a thick grey blanket.",
  "Snow fell quietly and covered the garden by morning.",
  "Thunder rumbled in the distance long after the flash.",
  "The puddles froze overnight and cracked under our boots.",
  "July was the hottest month we have had for years.",
  "Take an umbrella, because the sky looks uncertain.",
  "The wind whistled through the gaps in the old fence.",
  "A double rainbow appeared just as the rain eased off.",
  "Frost sparkled on the grass in the early light.",
  "It drizzled all morning but brightened up after lunch.",
  "Hailstones bounced off the pavement like tiny marbles.",
  "The blizzard closed the roads for six long hours.",
  "Warm sunshine quickly dried the wet benches.",
  "Mist hung over the river until the middle of the morning.",
  "The sky turned pink and orange just before sunset.",
  "Is it going to rain, or should we risk the picnic?",
  "Leaves swirled across the yard in the gusty wind.",
  "A heatwave makes the whole city move in slow motion.",
  "The first frost of the year arrived without warning.",
  "Lightning lit up the bay for a brief, dazzling moment.",
  "Spring showers bring out the snails and the daffodils.",
  "The breeze from the sea makes even hot days bearable.",
  "Icicles hung from the roof like a row of glass teeth.",
  "We watched the storm from the safety of the porch.",
  "Clear skies at night often mean a chilly morning.",
  "The weather changed quickly as we climbed higher.",
  "Sunshine after rain makes everything smell fresh.",
  "A hazy sun rose slowly over the frozen fields.",
  "The gale rattled the windows and shook the trees.",
  "It's too hot to move, so let's relax in the shade.",
  "Raindrops raced each other down the window pane.",
  "The clouds parted and the mountain came into view.",
  "Autumn brings crisp mornings and golden afternoons.",
  "Expect showers in the west and sunshine in the east.",
  "A sudden gust flipped my umbrella inside out.",
  "Winter evenings are perfect for blankets and books.",
  "The air felt heavy and still before the thunder came.",
  "Morning dew soaked my shoes as I crossed the lawn.",
  "The jet stream steers storms across the ocean.",
  "Our snowman survived for exactly six days.",
  "Bright spells are expected between the heavy showers.",
  "The thermometer showed zero when we left the house.",
  "A quiet snowfall makes the whole world seem softer.",
  "Wear a hat, because the midday sun is very strong.",
  "The drizzle was so fine that it felt like walking in a cloud.",
  "Waves crashed over the sea wall during the high tide.",
  "Just when we gave up, the sun came out again.",
  "A cold front will bring rain and cooler air tomorrow.",
  "The squall passed quickly and left the sky washed clean.",
  "Humid days make my hair curl and my shirt stick.",
  "We could see our breath in the freezing morning air.",
  "What a perfect day for flying a kite on the hill!",
  // Typing
  "Rest your fingers on the home row before you begin.",
  "Feel for the small bumps on the F and J keys.",
  "Keep your eyes on the screen and trust your fingers.",
  "Accuracy comes first, and speed will follow by itself.",
  "Press the space bar with the side of your thumb.",
  "Use the opposite Shift key when you type a capital.",
  "Relax your wrists and let your fingers do the reaching.",
  "Each finger has its own keys and its own job.",
  "Return to the home row after every reach.",
  "Type in a steady rhythm instead of short, rushed bursts.",
  "The letter Q belongs to your left little finger.",
  "Reach down for Z and X without moving your whole hand.",
  "A few quiet minutes of practice every day is enough.",
  "Sit up straight and keep both feet flat on the floor.",
  "Don't worry about mistakes, just fix them and keep going.",
  "The quickest typists are also the most relaxed.",
  "Your index fingers do the most work on the keyboard.",
  "Look away from the keys and picture where each letter lives.",
  "Just ten minutes of typing a day adds up quickly.",
  "The more you type without looking, the easier it gets.",
  "Shake out your hands if they begin to feel tense.",
  "Exact fingering feels slow at first and fast later.",
  "Hit Enter with your right little finger, then come back.",
  "Squeeze in a short session whenever you have a free moment.",
  "Typing is a skill for life, just like swimming or cycling.",
  "Zoom in on your weakest keys and give them extra practice.",
  "Your hands will remember what your eyes forget.",
  "Breathe, relax your jaw and let the words flow.",
];

/**
 * Paragraphs of 350 to 700 characters on neutral subjects (nature, science,
 * everyday things, typing itself). Between them they practise quotation marks,
 * colons, semicolons, hyphens and parentheses; none contains a digit.
 */
export const PARAGRAPHS: Paragraph[] = [
  {
    title: "How Bees Share Directions",
    text:
      "When a honeybee finds a good patch of flowers, she flies home and dances. The dance is a " +
      "short, wiggling run repeated in a figure of eight. Its angle shows the direction of the " +
      "food compared with the sun, and its length shows the distance: a longer run means a " +
      "longer flight. Other bees crowd around, follow her steps in the dark hive, and then set " +
      "off on their own. It is a remarkable system; a creature smaller than a paperclip can " +
      "give directions to a field far away.",
  },
  {
    title: "Why the Sky Is Blue",
    text:
      "Sunlight looks white, but it is really a mixture of every colour. As it passes through " +
      "the air, tiny gas molecules scatter the light in all directions. Blue light is scattered " +
      "far more strongly than red, so blue reaches your eyes from every part of the sky. At " +
      "sunset the light travels through much more air (the sun is low on the horizon), and most " +
      "of the blue is scattered away before it arrives. What remains is the warm orange and red " +
      "glow that makes people stop and stare.",
  },
  {
    title: "The Water Cycle",
    text:
      "Every drop of water you drink has been used before. The sun warms the sea, and water " +
      "rises into the air as invisible vapour. High above the ground it cools and gathers into " +
      "clouds; when the droplets grow heavy enough, they fall as rain or snow. Streams carry " +
      "the water downhill to rivers, and rivers carry it back to the sea. The whole journey can " +
      "take days or thousands of years, but it never really ends. In a sense, the glass on your " +
      "table holds some very well-travelled water.",
  },
  {
    title: "Tides and the Moon",
    text:
      "Stand on a beach for a few hours and you will see the sea creep up the sand and slide " +
      "back again. The moon is the main cause. Its gravity tugs on the oceans and raises a " +
      "gentle bulge of water on the side of the earth that faces it; a second bulge forms on " +
      "the far side. As the earth turns, most coasts pass through both bulges each day, which " +
      "is why there are usually two high tides and two low tides. Sailors have planned their " +
      "journeys around this rhythm for thousands of years.",
  },
  {
    title: "How Bread Rises",
    text:
      "Bread begins with four simple things: flour, water, salt and yeast. Yeast is a tiny " +
      "living fungus, and it loves the sugars hidden in flour. As it feeds, it gives off " +
      "bubbles of gas that become trapped in the stretchy dough, so the loaf slowly swells. " +
      "Kneading helps by lining up the proteins in the flour into long, elastic strands. Bakers " +
      "often say, \"The dough will tell you when it is ready.\" Press it gently with a finger: if " +
      "the dent springs back slowly, it is time to bake.",
  },
  {
    title: "A River's Journey",
    text:
      "A river usually starts small: a spring on a hillside, a melting patch of snow, or a " +
      "marsh that overflows. At first it is fast and narrow, tumbling over rocks and cutting a " +
      "steep valley. Lower down it slows, widens and begins to wander in long, lazy bends. It " +
      "drops the sand and mud it has carried, building flat, fertile land along its banks " +
      "(which is why so many old towns stand beside rivers). Finally it meets the sea, and the " +
      "fresh water mixes with the salt.",
  },
  {
    title: "Why Leaves Change Colour",
    text:
      "Leaves are green because they are packed with a pigment that captures sunlight. All " +
      "summer long this green hides the other colours inside the leaf. When the days grow " +
      "shorter and cooler, the tree stops making the green pigment and draws useful materials " +
      "back into its branches. The yellows and oranges, which were there all along, finally " +
      "show through. Some trees also make new red and purple pigments in bright, chilly " +
      "weather. So an autumn hillside is not dying; it is tidying up before a long rest.",
  },
  {
    title: "The Clever Octopus",
    text:
      "An octopus has three hearts, blue blood and no bones at all, so it can squeeze through " +
      "any gap larger than its hard beak. It is also surprisingly clever. In aquariums, " +
      "octopuses have learned to open jars, solve simple mazes and even slip out of their tanks " +
      "at night. Most of the nerve cells are not in the head but in the arms, and each arm can " +
      "explore on its own. Divers sometimes describe meeting one as \"being studied by something " +
      "curious.\" It is hard to disagree.",
  },
  {
    title: "The Home Row",
    text:
      "Touch typing starts in one place: the middle row of letters. Your left fingers rest on " +
      "A, S, D and F; your right fingers rest on J, K, L and the semicolon. Both thumbs hover " +
      "over the space bar. Feel the F and J keys and you will find a small bump on each, put " +
      "there so your index fingers can find home without a glance. Every other key is a short " +
      "reach from this position (up, down or sideways), and after each reach the finger comes " +
      "straight back. Home is where every word begins.",
  },
  {
    title: "Reading a Map",
    text:
      "A map is a picture of the land seen from above and shrunk to fit in your pocket. The " +
      "scale tells you how much it has been shrunk: on a walking map, the width of your thumb " +
      "might stand for a whole kilometre. Thin brown lines called contours join places of equal " +
      "height; when they are packed tightly together, the slope is steep. Symbols show " +
      "churches, bridges, woods and marshes. With a little practice you can look at a flat " +
      "sheet of paper and \"see\" the hills rise up from it.",
  },
  {
    title: "Lighthouses",
    text:
      "Long before satellites, sailors relied on lighthouses to find their way at night. Each " +
      "tower stands at a dangerous or important point: a reef, a headland or the mouth of a " +
      "harbour. To avoid confusion, every lighthouse has its own pattern of flashes, so a " +
      "captain could count the seconds and know exactly which light was ahead. Keepers once " +
      "lived in these lonely towers, trimming lamps and polishing lenses through every storm. " +
      "Today most lights are automatic, yet the towers still stand - bright, patient and " +
      "reassuring.",
  },
  {
    title: "The Humble Pencil",
    text:
      "A pencil contains no lead at all. Its dark core is a mixture of graphite and clay, baked " +
      "hard and glued between two strips of wood. More clay makes a harder, lighter line; more " +
      "graphite makes a softer, darker one. That is what the letters on the side mean: \"H\" for " +
      "hard and \"B\" for black. A single ordinary pencil can draw a line many kilometres long, " +
      "and it works just as well upside down. Not bad for something that is so often chewed, " +
      "dropped and lost behind a sofa.",
  },
  {
    title: "Why We Sleep",
    text:
      "Sleep can look like doing nothing, but your body is busy. While you rest, your muscles " +
      "repair themselves and your brain sorts through the day. Useful memories are " +
      "strengthened; clutter is cleared away. This is why a skill you practised in the evening " +
      "often feels easier the next morning. People who sleep too little find it harder to " +
      "concentrate, learn and stay cheerful. So if you want to type faster, here is some " +
      "pleasant advice: practise for a short while, then get a good night's sleep.",
  },
  {
    title: "Honey Lasts and Lasts",
    text:
      "Honey is one of the few foods that almost never spoils. Bees collect watery nectar, then " +
      "fan it with their wings until most of the water has gone. What is left is so thick and " +
      "sweet that microbes cannot grow in it. Sealed in a jar, honey can stay good for a very " +
      "long time (it may turn cloudy and solid, but gentle warmth makes it runny again). A " +
      "single bee makes only a tiny amount in her whole life - less than a teaspoon - so every " +
      "jar is the work of thousands.",
  },
  {
    title: "The Great Bird Journeys",
    text:
      "Every year, billions of birds travel between their summer and winter homes. Some fly a " +
      "few hundred kilometres; others cross whole oceans without stopping. How do they find the " +
      "way? Scientists believe birds use several tools at once: the position of the sun, the " +
      "pattern of the stars, landmarks such as rivers and coasts, and even the magnetic field " +
      "of the earth. Young birds of some species make their first journey alone, guided only by " +
      "instinct. It is one of nature's quiet miracles.",
  },
  {
    title: "Why We Have Seasons",
    text:
      "Many people think summer comes when the earth is closer to the sun, but that is not the " +
      "reason. The earth is tilted, like a spinning top that leans to one side. For part of the " +
      "year the northern half leans towards the sun and enjoys long, warm days; the southern " +
      "half has winter. Six months later the situation is reversed. Near the equator the tilt " +
      "makes little difference, so the weather there stays warm all year. The seasons, in other " +
      "words, are a matter of angle rather than distance.",
  },
  {
    title: "Inside a Volcano",
    text:
      "Deep under the ground, rock can become so hot that it melts. This molten rock is lighter " +
      "than the solid rock around it, so it slowly rises and collects in huge chambers. When " +
      "the pressure grows too great, it bursts out through a crack or a crater: an eruption. " +
      "Some volcanoes explode violently, hurling ash high into the sky; others pour out slow " +
      "rivers of glowing lava. Over time the layers of ash and lava pile up into a mountain. " +
      "Many islands, including some very famous holiday spots, were built this way.",
  },
  {
    title: "How a Rainbow Forms",
    text:
      "To see a rainbow you need two things: sunshine behind you and rain in front of you. Each " +
      "raindrop acts like a tiny prism. Light enters the drop, bends, bounces off the back and " +
      "bends again as it leaves. Because each colour bends by a slightly different amount, the " +
      "white sunlight is spread into a band: red on the outside, violet on the inside. A " +
      "rainbow is really a full circle, but the ground usually hides the lower half. From an " +
      "aeroplane, lucky passengers sometimes see the whole ring.",
  },
  {
    title: "The Public Library",
    text:
      "A library is one of the few places where you can stay as long as you like and nobody " +
      "expects you to buy anything. Inside are stories, maps, music, newspapers and (very " +
      "often) a friendly person who can help you find exactly what you need. The idea is simple " +
      "and generous: books are shared, so everyone can read more than they could ever afford to " +
      "own. \"Borrow, enjoy, return\" is the whole agreement. In a noisy world, the quiet of the " +
      "reading room is a small gift.",
  },
  {
    title: "A Cup of Tea",
    text:
      "Tea is the most popular drink in the world after water. Every kind - black, green, white " +
      "- comes from the leaves of the same evergreen shrub; the difference lies in how the " +
      "leaves are dried and treated. Customs vary widely. In some countries tea is taken with " +
      "milk; in others with mint, lemon, butter or spices. Some people brew it in a pot, some " +
      "in a glass, and some whisk it into a bright green foam. Whatever the method, the message " +
      "is usually the same: \"Sit down. Stay a while.\"",
  },
  {
    title: "The Bicycle",
    text:
      "The bicycle is a wonderfully efficient machine. A person on a bike uses less energy to " +
      "travel a kilometre than a person walking, and far less than any car. The secret is in " +
      "the wheels and gears: once you are rolling, very little effort is wasted. Bicycles are " +
      "also simple enough to repair at the roadside with a few tools. They are quiet, they take " +
      "up little space, and they keep the rider fit. It is no surprise that the basic design - " +
      "two wheels, a chain and a diamond-shaped frame - has barely changed in over a century.",
  },
  {
    title: "Patterns in the Stars",
    text:
      "On a clear, dark night you can see thousands of stars. Long ago, people joined the " +
      "brightest ones into pictures and gave them names: a hunter, a bear, a swan, a pair of " +
      "twins. These patterns, called constellations, helped travellers find their way and " +
      "farmers decide when to plant. The stars in a constellation are not really neighbours; " +
      "some are far more distant than others and only appear side by side from here. Still, the " +
      "old pictures remain useful. Find one, and it will lead you to the next.",
  },
  {
    title: "A Pot of Soup",
    text:
      "Soup may be the most forgiving dish there is. Begin by softening an onion in a little " +
      "oil; add whatever vegetables you have, cover them with water or stock, and let the pot " +
      "simmer. Half an hour later you can serve it as it is or blend it until smooth. A handful " +
      "of beans, rice or pasta makes it more filling. Taste it before serving and adjust the " +
      "salt. Cooks in every country have their own version, and nearly all of them would agree " +
      "on one rule: soup is better the next day.",
  },
  {
    title: "Life in the Desert",
    text:
      "A desert is not defined by heat but by dryness: some of the driest places on earth are " +
      "freezing cold. Plants and animals that live there are experts at saving water. Cactuses " +
      "store it in their thick stems; some seeds wait for years and sprout only after rain. " +
      "Many animals hide underground during the day and come out in the cool of the night. " +
      "Camels can go for a long time without drinking, and when they finally reach water they " +
      "can swallow an astonishing amount in a few minutes.",
  },
  {
    title: "Coral Reefs",
    text:
      "A coral reef looks like a garden of coloured rock, but it is built by animals. Each " +
      "coral is a colony of tiny, soft creatures that make hard cups of limestone around " +
      "themselves. Over thousands of years the cups pile up into ridges and towers. Reefs cover " +
      "a very small part of the sea floor, yet they shelter roughly a quarter of all ocean " +
      "species: fish, turtles, crabs, sponges and many more. Because corals need clear, warm, " +
      "shallow water, reefs are found mostly in the tropics.",
  },
  {
    title: "A Letter's Journey",
    text:
      "Drop a letter into a postbox and a long relay begins. A driver collects it and takes it " +
      "to a sorting centre, where machines read the address and send it down the right chute. " +
      "From there it travels by van, train or aeroplane to another centre near its destination. " +
      "Early the next morning a postal worker sorts the letters for one route (street by " +
      "street, door by door) and sets out. Days later, and perhaps a thousand kilometres away, " +
      "someone hears the gentle thump of paper on the mat.",
  },
  {
    title: "Kinds of Cloud",
    text:
      "Clouds are made of tiny drops of water or crystals of ice, so light that they float. " +
      "Their shapes tell you what the air is doing. Puffy white heaps mean rising warm air and, " +
      "usually, fair weather. Flat grey sheets bring drizzle and dull days. Thin, wispy streaks " +
      "very high up are made of ice and often arrive ahead of a change. And when a heap grows " +
      "tall and dark with a flat top, take shelter: a thunderstorm is on its way. Learn a few " +
      "shapes and the sky becomes a forecast.",
  },
  {
    title: "How Mountains Grow",
    text:
      "The surface of the earth is broken into enormous plates that drift a few centimetres " +
      "each year - about as fast as your fingernails grow. Where two plates push against each " +
      "other, the rock between them crumples and rises, like a rug pushed against a wall. Over " +
      "millions of years these wrinkles become mountain ranges. The highest peaks on the planet " +
      "are still rising today. At the same time, wind, rain and ice slowly wear them down; " +
      "every mountain is a contest between lifting and wearing away.",
  },
  {
    title: "The Game of Chess",
    text:
      "Chess is played on a board of sixty-four squares with thirty-two pieces, and its rules " +
      "can be learned in an afternoon. Mastering it is another matter. After only a few moves, " +
      "the number of possible positions is larger than anyone could ever study. Good players do " +
      "not try to calculate everything; they recognize patterns they have seen before. " +
      "Beginners are often given three pieces of advice: control the centre, bring out your " +
      "pieces early, and keep your king safe. The rest is practice.",
  },
  {
    title: "Running a Long Way",
    text:
      "A marathon is a little over forty-two kilometres, and nobody runs one by accident. " +
      "Training takes months. Runners build up slowly, adding a little distance each week so " +
      "that muscles, bones and lungs have time to adapt. Most of the training is done at an " +
      "easy pace (slow enough to hold a conversation). On the day itself, experienced runners " +
      "repeat one piece of advice: \"Start slower than you think you should.\" The race is long, " +
      "and patience in the first half is rewarded in the second.",
  },
  {
    title: "Turning Scraps into Soil",
    text:
      "Compost is nature's way of recycling. Pile up fruit peel, vegetable scraps, dead leaves " +
      "and grass cuttings, and an army of tiny creatures will move in: bacteria, fungi, worms " +
      "and beetles. As they feed, the heap warms up and slowly shrinks. After some months the " +
      "scraps have become a dark, crumbly material that smells of the forest floor. Mixed into " +
      "a garden bed, it feeds plants and helps the soil hold water. Nothing is wasted; last " +
      "year's leftovers become next year's tomatoes.",
  },
  {
    title: "Echoes",
    text:
      "Shout towards a distant cliff and, a moment later, your own voice comes back. Sound " +
      "travels through the air as a wave; when it meets a hard surface, it bounces. If the " +
      "surface is far enough away, the returning sound arrives late enough to be heard " +
      "separately: an echo. Bats and dolphins use the same trick to \"see\" with their ears, " +
      "sending out clicks and listening for the reply. Ships map the sea floor in this way too. " +
      "A simple shout across a valley is the beginning of a very useful idea.",
  },
  {
    title: "Glass",
    text:
      "Glass is made mostly from sand. Heated in a furnace until it melts, the sand becomes a " +
      "thick, glowing liquid that can be poured, pressed or blown into shape. A glass-blower " +
      "gathers a blob on the end of a long pipe and breathes into it, turning the pipe all the " +
      "while so the bubble stays even. As it cools, the liquid stiffens into a clear solid. " +
      "People have made glass for thousands of years, and it remains hard to improve on: it is " +
      "strong, clean, and can be melted down and used again and again.",
  },
  {
    title: "A Short History of Paper",
    text:
      "Before paper, people wrote on clay, bark, animal skins and strips of reed. Paper itself " +
      "was invented in China about two thousand years ago. The method was simple but clever: " +
      "plant fibres were soaked, beaten to a pulp, spread on a screen and left to dry into a " +
      "thin, even sheet. The secret travelled slowly along the trade routes and reached Europe " +
      "many centuries later. Cheap paper, together with the printing press, put books within " +
      "reach of ordinary people. Few inventions have changed the world as quietly.",
  },
  {
    title: "Travelling by Train",
    text:
      "There is a particular pleasure in a long train journey. You have a seat, a window and " +
      "time. Towns, fields and rivers slide past like scenes in a film; nobody asks you to " +
      "steer. You may read, doze, write letters or simply stare. Stations offer brief glimpses " +
      "of other lives: a family saying goodbye, a child waving at the driver, a man running " +
      "with a suitcase. Trains are also among the cleanest ways to travel. For many people, the " +
      "journey itself becomes the best part of the holiday.",
  },
  {
    title: "Market Day",
    text:
      "In many towns, one morning a week belongs to the market. Stalls go up before dawn, and " +
      "by eight o'clock the square is full of colour and noise. There are pyramids of oranges, " +
      "buckets of flowers, wheels of cheese and trays of warm bread. Sellers call out their " +
      "prices; shoppers squeeze, sniff and compare. A market is more than a place to buy food: " +
      "it is where neighbours meet, news is exchanged and children are given a free slice of " +
      "apple. By early afternoon the stalls are folded away, and the square is quiet again.",
  },
  {
    title: "Learning a New Language",
    text:
      "Learning a language is less about talent than about habit. A little practice every day " +
      "beats a long lesson once a week. Begin with the words you actually need (greetings, " +
      "numbers, food, directions), and use them aloud as soon as you can. You will make " +
      "mistakes; everybody does, and most listeners are delighted that you are trying. Songs, " +
      "films and children's books are excellent teachers. One day you will understand a joke " +
      "without translating it, and that moment makes all the effort worthwhile.",
  },
  {
    title: "Little and Often",
    text:
      "If you want to remember something, do not study it once for a long time. Study it " +
      "briefly, then come back to it later: after a day, then a few days, then a week. Each " +
      "time you return, the memory has faded slightly, and the effort of recalling it makes it " +
      "stronger. Researchers call this \"spaced practice\", and it works for vocabulary, music, " +
      "sport and typing alike. It also feels kinder. Ten calm minutes a day will take you " +
      "further than a single exhausting afternoon.",
  },
  {
    title: "The Compass",
    text:
      "A compass is a magnet that is free to turn. Because the earth itself behaves like a " +
      "giant magnet, the needle swings until it lines up with the planet's magnetic field, and " +
      "one end points roughly north. Sailors began using compasses many centuries ago, and " +
      "suddenly it was possible to hold a steady course under cloudy skies, far from any coast. " +
      "The instrument is beautifully simple: no batteries, no signal, no moving parts except " +
      "the needle. Hikers still carry one - just in case.",
  },
  {
    title: "Snowflakes",
    text:
      "A snowflake begins as a speck of dust high in a cold cloud. Water vapour freezes onto it " +
      "and forms a tiny six-sided crystal. As the crystal tumbles through the cloud, more ice " +
      "is added at its corners, and six arms begin to grow. Their exact shape depends on the " +
      "temperature and dampness of the air along the way; since no two flakes follow quite the " +
      "same path, each one ends up a little different. Catch one on a dark glove and look " +
      "closely (a magnifying glass helps) before it melts.",
  },
  {
    title: "The Busy Ant",
    text:
      "Ants live in colonies that may contain thousands or even millions of members, and every " +
      "one has a job. Some look after the young; some dig tunnels; others guard the entrance or " +
      "search for food. When a forager finds something tasty, she lays a trail of scent on the " +
      "way home, and her sisters follow it. The more ants use the trail, the stronger it " +
      "becomes. No single ant is in charge - not even the queen - yet the colony as a whole " +
      "behaves as if it had a plan.",
  },
  {
    title: "Giants of the Sea",
    text:
      "The blue whale is the largest animal that has ever lived, longer than two buses parked " +
      "end to end. Surprisingly, this giant feeds on some of the smallest creatures in the " +
      "ocean: shrimp-like animals called krill. It takes an enormous mouthful of water and " +
      "pushes it out through bristly plates that work like a sieve, trapping the food. Whales " +
      "breathe air, as we do, and must return to the surface. They also sing; their low, " +
      "rumbling calls can travel great distances through the sea.",
  },
  {
    title: "How Trees Help Each Other",
    text:
      "A forest is more connected than it looks. Under the soil, the roots of trees are linked " +
      "by fine threads of fungus, forming a living network. Through it, trees can pass water, " +
      "sugars and even warning signals to their neighbours. Some researchers have nicknamed " +
      "this the \"wood wide web\". The fungi are paid for their trouble with a share of the sugar " +
      "the trees make from sunlight. A forest, it seems, is not just a crowd of separate trees; " +
      "it is closer to a community.",
  },
  {
    title: "The Changing Moon",
    text:
      "The moon does not shine with its own light; it reflects the light of the sun. Half of it " +
      "is always lit, but as the moon circles the earth we see that bright half from different " +
      "angles. When the moon lies between us and the sun, its lit side faces away and the sky " +
      "is dark: a new moon. About two weeks later it is on the opposite side of the earth, " +
      "fully lit: a full moon. In between come the crescents and half moons. The whole cycle " +
      "takes roughly a month (the word \"month\" comes from \"moon\").",
  },
  {
    title: "Flying a Kite",
    text:
      "All you need to fly a kite is an open space, a steady breeze and a little patience. " +
      "Stand with your back to the wind and hold the kite up; when a gust catches it, let out " +
      "the line slowly. If the kite dips, pull gently to lift its nose. If it spins, the tail " +
      "may be too short. Kites have been flown for well over two thousand years - for fun, for " +
      "festivals, and for science. They are proof that some of the best toys are made of paper, " +
      "sticks and string.",
  },
  {
    title: "Bridges",
    text:
      "A bridge has one job: to carry a load across a gap. The simplest is a beam, like a plank " +
      "over a stream. For wider gaps, builders use other shapes. An arch pushes its weight " +
      "outwards and down into the banks; the Romans built stone arches that still stand today. " +
      "A suspension bridge hangs its roadway from long cables draped over tall towers, and can " +
      "leap across a wide river in a single span. Each design is an answer to the same " +
      "question: \"How do we get to the other side?\"",
  },
  {
    title: "Time Zones",
    text:
      "When it is noon where you live, it is midnight on the other side of the world. The earth " +
      "turns once a day, so the sun cannot be overhead everywhere at once. To keep clocks " +
      "sensible, the planet is divided into time zones, most of them one hour apart. Travel " +
      "east and you must put your watch forward; travel west and you put it back. Before " +
      "railways, every town kept its own local time, which made timetables a nightmare. " +
      "Standard time was, in the end, a gift from the trains.",
  },
  {
    title: "The Spice Rack",
    text:
      "Open a spice rack and you open a map of the world. Pepper and cinnamon come from the " +
      "tropics of Asia; vanilla and chilli first grew in the Americas. For centuries spices " +
      "were worth a fortune in Europe, and ships crossed dangerous seas to fetch them. Today a " +
      "jar costs very little, but the flavours are as powerful as ever. A pinch of cumin, a " +
      "curl of cinnamon or a few black peppercorns can turn a plain dish into something " +
      "memorable. Use them boldly - but taste as you go.",
  },
  {
    title: "A Grain of Rice",
    text:
      "Rice is one of the most important crops on earth: for about half the world it is the " +
      "main food of the day. Most rice is grown in flooded fields called paddies, where the " +
      "water keeps weeds down. Young plants are often raised in a nursery bed and then moved, " +
      "one by one, into the mud. After a few months the fields turn gold and the grain is cut, " +
      "dried and husked. There are thousands of varieties (long, short, sticky, fragrant), and " +
      "every cook has a firm opinion about the right way to boil it.",
  },
  {
    title: "Where Chocolate Comes From",
    text:
      "Chocolate grows on trees. The cacao tree, which thrives in warm, rainy places, produces " +
      "large pods shaped like small rugby balls. Inside each pod are rows of pale beans in a " +
      "sweet white pulp. The beans are fermented, dried in the sun, roasted and ground into a " +
      "thick, bitter paste. Add sugar (and often milk) and you have the chocolate we know. It " +
      "takes a great many beans to make a single bar, so the next time you unwrap one, remember " +
      "the farmer who grew them.",
  },
  {
    title: "Learning to Swim",
    text:
      "Swimming is one of those skills that, once learned, is never forgotten. The first step " +
      "is simply to feel at home in the water: to put your face in, blow bubbles and float. " +
      "Then come the kick, the arm stroke and, hardest of all, breathing at the right moment. " +
      "Good swimmers look relaxed; they glide rather than fight. The same is true of typing, " +
      "cycling and playing the piano. At first you must think about every movement. Later, your " +
      "body takes over and your mind is free.",
  },
  {
    title: "Playing as a Team",
    text:
      "In football, the ball can travel faster than any player can run. That simple fact " +
      "explains why passing matters more than dribbling. A team that moves the ball quickly " +
      "makes the other side chase, tire and leave gaps. But passing only works when players " +
      "trust each other: each one must run into space believing the ball will arrive. Coaches " +
      "like to say, \"Look up before the ball reaches you.\" It is simple advice, yet it holds a " +
      "truth that applies well beyond sport.",
  },
  {
    title: "Packing for a Hike",
    text:
      "A good day in the hills begins the night before. Check the forecast, study the route and " +
      "tell someone where you are going. In your rucksack you will want water, food, a " +
      "waterproof jacket and a warm layer, even in summer; mountain weather changes quickly. " +
      "Add a map, a compass and a small first-aid kit. Wear boots that you have already broken " +
      "in (new ones mean blisters). Then set off early, walk at a steady pace, and remember: " +
      "the summit is only the halfway point.",
  },
  {
    title: "Tomorrow's Weather",
    text:
      "Forecasting the weather begins with measuring it. Thousands of stations, ships, balloons " +
      "and satellites record the temperature, pressure, wind and moisture of the air around the " +
      "globe. Powerful computers feed these numbers into equations that describe how air moves, " +
      "and calculate what is likely to happen next. The forecast for tomorrow is usually " +
      "accurate; the forecast for next week is less certain, because tiny errors grow with " +
      "time. That is why forecasters speak of a \"chance\" of rain rather than a promise.",
  },
  {
    title: "Power from the Wind",
    text:
      "People have used the wind for thousands of years: to push sailing ships, to grind grain " +
      "and to pump water. A modern wind turbine does something new with the same old force. Its " +
      "long blades turn a shaft, the shaft spins a generator, and the generator produces " +
      "electricity. A single large turbine can supply many hundreds of homes. The wind does not " +
      "always blow, of course, so turbines work best as part of a mix that includes sunshine, " +
      "water power and good storage.",
  },
  {
    title: "What Happens to Recycling",
    text:
      "When you put a bottle in the recycling bin, its story is only half told. Lorries take " +
      "the mixed materials to a sorting plant, where magnets pull out steel cans, air jets blow " +
      "paper aside and people pick out anything that does not belong. Glass is crushed and " +
      "melted into new jars. Paper is pulped and rolled into fresh sheets. Some plastics are " +
      "shredded and spun into fibres for clothing. Recycling saves energy and raw materials - " +
      "but reusing something, or not buying it at all, saves even more.",
  },
  {
    title: "How Plants Eat Sunshine",
    text:
      "Plants do something no animal can: they make their own food. Their leaves take in a gas " +
      "from the air and their roots draw up water from the soil. Using the energy of sunlight, " +
      "the plant combines the two into sugar, and releases oxygen as a by-product. This process " +
      "is called photosynthesis (from Greek words meaning \"putting together with light\"). " +
      "Nearly every living thing depends on it. The bread you eat, the wood in your desk and " +
      "the air you breathe all began with a leaf in the sun.",
  },
  {
    title: "Messages in Stone",
    text:
      "A fossil is a trace of ancient life preserved in rock. Most living things vanish " +
      "completely when they die, but now and then a shell, bone or leaf is quickly buried in " +
      "mud or sand. Over a very long time the layers harden, and minerals slowly replace the " +
      "original material, leaving a copy in stone. Fossils tell us what lived where, and when. " +
      "A sea shell found high on a mountain, for example, is a clear message: this rock was " +
      "once at the bottom of the sea.",
  },
  {
    title: "The Story of the Keyboard",
    text:
      "The arrangement of letters on your keyboard is about a hundred and fifty years old. It " +
      "was designed for early typewriters, in which each key swung a metal arm against the " +
      "paper. The top row of letters begins Q, W, E, R, T, Y, which gives the layout its " +
      "nickname. A popular story says the letters were arranged to stop the metal arms from " +
      "jamming; historians still argue about the details. What is certain is that the layout " +
      "survived the move from typewriters to computers, tablets and phones.",
  },
  {
    title: "Pen or Keyboard?",
    text:
      "Handwriting and typing are different tools, and each has its strengths. Writing by hand " +
      "is slow, which gives you time to think; many people find that it helps them remember. " +
      "Typing is fast, tidy and easy to correct, so it suits long pieces of work. A skilled " +
      "typist can keep up with their own thoughts, and that is a real pleasure: ideas reach the " +
      "screen almost as quickly as they arrive. There is no need to choose. Keep a notebook for " +
      "sketches and plans, and a keyboard for everything else.",
  },
  {
    title: "Why Musicians Play Scales",
    text:
      "Ask a pianist how they warm up and the answer will probably be \"scales\". Running up and " +
      "down the same notes may seem dull, but it trains the fingers to move evenly without help " +
      "from the eyes. After enough repetition, the hands simply know where to go. Typing drills " +
      "work in exactly the same way. Lines such as \"fff jjj\" are not meant to be interesting; " +
      "they are meant to build habits. Once the habits are in place, you can forget about your " +
      "fingers and think about the music - or the message.",
  },
  {
    title: "On the Potter's Wheel",
    text:
      "A potter begins by slapping a ball of clay onto the centre of a spinning wheel. With wet " +
      "hands, she presses down and inwards until the lump runs smooth and true; this is called " +
      "centring, and it is the hardest part to learn. Then a thumb opens a hollow, and the " +
      "walls are drawn upwards between the fingers, growing thinner and taller with every turn. " +
      "A bowl can appear in a minute. It will need days to dry and two firings in a kiln before " +
      "it can hold your breakfast.",
  },
  {
    title: "A Cat's Whiskers",
    text:
      "A cat's whiskers are far more than decoration. Each one is rooted deep in the skin and " +
      "surrounded by nerves, so the slightest touch or puff of air is felt at once. Whiskers " +
      "are roughly as wide as the cat's body, which helps it judge whether a gap is big enough " +
      "to squeeze through. They also detect movement in the dark, when eyes are less useful. " +
      "You can even read a cat's mood from them: relaxed whiskers point sideways, while curious " +
      "ones swing forward. Never trim them - the cat needs every one.",
  },
  {
    title: "The Nose of a Dog",
    text:
      "A dog experiences the world mainly through its nose. Its sense of smell is many " +
      "thousands of times sharper than ours, and a large part of its brain is devoted to " +
      "sorting out scents. Where we see an empty pavement, a dog reads a newspaper: who walked " +
      "past, how long ago, and what they had for lunch. Each nostril can sniff separately, " +
      "which helps the dog tell where a smell is coming from. This is why a walk with many " +
      "pauses is not a slow walk; for the dog, it is the whole point.",
  },
  {
    title: "Floating on Hot Air",
    text:
      "A hot-air balloon works because warm air is lighter than cool air. A burner heats the " +
      "air inside a huge fabric envelope, and the balloon rises; when the pilot lets the air " +
      "cool, it sinks. There is no steering wheel. Instead, the pilot climbs or descends to " +
      "find a layer of wind blowing in a useful direction. Flights usually take place at dawn " +
      "or near dusk, when the air is calm. Passengers often remark on the silence (apart from " +
      "the burner's roar) and on how gently the ground drifts by.",
  },
  {
    title: "A Night Under Canvas",
    text:
      "Camping strips life down to a few simple tasks: find a flat spot, pitch the tent, fetch " +
      "water, cook supper. Without walls, you notice things you usually miss. The light fades " +
      "slowly; the first stars appear; an owl calls from somewhere across the field. Food " +
      "tastes better outdoors, and sleep comes early. In the morning the tent glows with " +
      "sunlight and the grass is wet with dew. You may be a little stiff, and your socks may be " +
      "damp, but few hotel rooms offer such a view.",
  },
  {
    title: "Herbs on the Windowsill",
    text:
      "You do not need a garden to grow something useful. A sunny windowsill has room for a few " +
      "pots of herbs, and they ask for very little: light, water and an occasional trim. Basil " +
      "likes warmth; mint will grow almost anywhere (give it a pot of its own, or it will take " +
      "over). Parsley, chives and thyme are all easy. Snip a few leaves just before you cook " +
      "and the whole kitchen smells fresh. It is a small pleasure, but it turns a plain " +
      "omelette into a meal worth sitting down for.",
  },
  {
    title: "Penguins",
    text:
      "Penguins are birds that gave up flying in the air and learned to fly under water " +
      "instead. Their wings have become stiff, narrow flippers, and their bodies are smooth and " +
      "heavy - perfect for diving. On land they waddle or slide along on their bellies. A thick " +
      "layer of fat and tightly packed feathers keep out the cold. Emperor penguins, the " +
      "largest kind, spend the winter on the ice of Antarctica, where the males balance a " +
      "single egg on their feet for about two months without eating.",
  },
  {
    title: "Lights in the Northern Sky",
    text:
      "On some winter nights near the Arctic, curtains of green and pink light ripple across " +
      "the sky. This is the aurora. It begins at the sun, which constantly throws out a stream " +
      "of tiny charged particles. When these reach the earth, the planet's magnetic field " +
      "guides them towards the poles. There they strike the gases of the upper air and make " +
      "them glow, rather like the gas in a neon sign. People travel great distances to see the " +
      "display; those who have seen it say that photographs never quite capture it.",
  },
  {
    title: "Thunder and Lightning",
    text:
      "Inside a storm cloud, ice crystals and water drops are tossed up and down, rubbing " +
      "against each other and building up an electric charge. When the charge grows too great, " +
      "it leaps through the air as lightning. The flash heats the air so suddenly that it " +
      "expands with a bang: thunder. Light travels much faster than sound, so you see the flash " +
      "first. Count the seconds until the rumble; roughly every three seconds means another " +
      "kilometre. If the gap is shrinking, the storm is heading your way.",
  },
];

/**
 * Sentences that each contain all 26 letters, written with only letters,
 * spaces, commas and apostrophes plus one closing mark.
 */
export const PANGRAMS: string[] = [
  "A lazy grey fox watched five jolly penguins quickly bake small muffins.",
  "My quiet neighbour Jack fixed the wobbly garden gate with a dozen silver pins.",
  "Six brave zookeepers quickly judged which fluffy mountain goat was hungriest.",
  "Did the jazz quartet play six funky new melodies before the cold evening show?",
  "Every excited junior pilot gazed at bright clouds while flying back from Quebec.",
  "Max quickly served warm pizza, hot fudge and juicy blueberry pie to the band.",
  "The wizard's young apprentice quickly fixed a broken jar of vivid magic bubbles.",
  "Five curious jackals watched a zebra hop quietly through the boxy green maze.",
  "On Friday, Zoe will quickly pack six heavy jugs of maple syrup and a big torch.",
  "Would you quickly organize the mixed box of jumbo crayons, pens and five keys?",
  "Jumping over the frozen puddle, Becky quickly waved to six amazed neighbours.",
  "The bright jukebox played crazy waltzes while Quinn served fig muffins.",
  "A quirky wizard gave Benjamin sixty packs of fresh lemon tea and a hot scone.",
  "Can a puzzled ox jog back quickly to the farm with five heavy sacks?",
  "Vexed by the squeaky hinge, Jim calmly fetched a wrench and a pot of zinc oil.",
  "Jazzy music quickly filled the vast hall as bright wax candles expanded the glow.",
  "We quizzed five explorers about jungle paths, tricky maps and night hikes.",
  "Quinn's lively puppy fetched six big jars, two socks and a frozen mango.",
  "Heavy fog made the quiet zebra crossing extra tricky for Jill's new pupils to walk.",
  "Twelve jolly squirrels zigzagged up the box hedge, chasing five muddy ducks.",
  "Jo's fuzzy black dog quickly vaulted the box and went home for supper.",
  "Mixing zesty lemon juice with five cups of dark honey quickly made a big batch.",
  "Brave Jacqueline fixed the wobbly kayak, then zipped past many ducks and geese.",
  "Park rangers quickly moved six fawns, a dozing owl and two jittery cubs to the hill.",
  "Why did Maxine squeeze five bright kiwis into just a cup of lemon glaze?",
  "Frozen yoghurt, jam, pickles and exotic quiche were served at the lively bash.",
  "Quietly, the jazz band's vocalist fixed her microphone, grabbed a kiwi and yawned.",
  "The quiz champion from Devon juggled six yellow bricks while a toy plane buzzed.",
  "Just before dawn, the kind baker mixed quality flour, yeast, frozen figs and vanilla chips.",
  "Six jumpy quails dozed between the old barn and five grey wagons packed with kale and milk.",
];

/**
 * Lower-case words that are commonly misspelled or awkward to type (silent
 * letters, doubled letters, unusual letter orders). None differs between
 * British and American spelling.
 */
export const TRICKY_WORDS: string[] = [
  "rhythm", "necessary", "separate", "definitely", "accommodate", "embarrass", "occurrence",
  "recommend", "receive", "believe", "achieve", "weird", "friend", "calendar", "cemetery",
  "conscience", "conscious", "disappear", "disappoint", "existence", "foreign", "forty",
  "government", "grammar", "guarantee", "harass", "height", "immediately", "independent",
  "intelligence", "knowledge", "library", "maintenance", "millennium", "miniature", "mischievous",
  "misspell", "noticeable", "occasion", "occasionally", "parallel", "parliament", "particularly",
  "perseverance", "possession", "privilege", "pronunciation", "questionnaire", "queue", "receipt",
  "referred", "relevant", "restaurant", "schedule", "scissors", "sincerely", "successful",
  "surprise", "tomorrow", "tongue", "truly", "twelfth", "unfortunately", "until", "vacuum",
  "vegetable", "vehicle", "yacht", "beautiful", "beginning", "business", "category", "colleague",
  "committee", "completely", "curiosity", "desperate", "difference", "dilemma", "environment",
  "especially", "exaggerate", "excellent", "experience", "familiar", "finally", "fluorescent",
  "gauge", "generally", "happened", "humorous", "interrupt", "island", "leisure", "lightning",
  "medicine", "minute", "mortgage", "muscle", "mysterious", "naturally", "nuisance",
  "opportunity", "persuade", "physical", "piece", "pigeon", "preferred", "probably", "psychology",
  "publicly", "really", "rhyme", "ridiculous", "sergeant", "similar", "straight", "strength",
  "technique", "temperature", "thorough", "though", "through", "tragedy", "usually", "variety",
  "weather", "whether", "awkward", "bizarre", "bureau", "caught", "chocolate", "colonel",
  "column", "definite", "eighth", "exercise", "fascinate", "guard", "hygiene", "hierarchy",
  "jealous", "liaison", "laboratory", "length", "marriage", "niece", "ninety", "occurred",
  "pharaoh", "playwright", "raspberry", "rhinoceros", "seize", "siege", "subtle", "supersede",
  "symmetry", "synonym", "threshold", "unique", "vague", "wrist", "xylophone", "zucchini",
  "squirrel", "quizzes", "puzzle", "minimum", "opinion", "million", "pumpkin", "address",
  "across", "argument", "basically", "changeable", "acquire", "acquaintance", "amateur",
  "apparent", "appearance", "bicycle", "biscuit", "breathe", "broccoli", "campaign", "ceiling",
  "daughter", "deceive", "doubt", "enough", "equipment", "fiery", "grateful", "handkerchief",
  "honest", "illegal", "innocent", "journey", "knife", "knight", "language", "laugh", "machine",
  "ocean", "people", "phrase", "quarter", "quiet", "quite", "rough", "science", "sandwich",
  "stomach", "sugar", "thought", "tough", "twelve", "unusual", "vinegar", "whistle", "wrestle",
  "written", "zigzag",
];

/** Forty one-sentence typing tips in plain, encouraging language. */
export const TIPS: string[] = [
  "Aim for accuracy first, because speed grows out of correct habits.",
  "Keep your eyes on the screen and let your fingers find the keys.",
  "Bring every finger back to the home row after each reach.",
  "Short daily sessions teach your hands more than one long weekly session.",
  "Use the Shift key on the opposite hand from the letter you are typing.",
  "Relax your shoulders and let your arms hang loosely at your sides.",
  "Feel for the bumps on F and J to find the home position without looking.",
  "Press the space bar with your thumb, not with a finger.",
  "Slow down when you start making mistakes, and the errors will fade.",
  "Type with a steady rhythm, giving each key the same amount of time.",
  "Sit up straight with your feet flat on the floor.",
  "Keep your wrists level and floating, not resting heavily on the desk.",
  "Tap each key lightly, since pressing hard only tires your hands.",
  "Use the finger that owns the key, even when another finger feels quicker.",
  "Take a short break every twenty minutes to stretch your hands.",
  "Read one or two words ahead so your fingers always know what comes next.",
  "Practise your weakest keys a little every day until they feel ordinary.",
  "Curve your fingers gently, as if you were holding a small ball.",
  "Put the screen at eye level so your neck stays comfortable.",
  "Fix a mistake calmly and carry on, because every typist makes them.",
  "Warm up with a few easy lines before you try a timed test.",
  "Stop for the day when your hands feel tired or sore.",
  "Trust your fingers and resist the urge to peek at the keyboard.",
  "Keep your elbows close to your body and bent at a right angle.",
  "Use your little fingers for the keys at the edges, even if they feel weak at first.",
  "Say each letter quietly in your head while you learn a new key.",
  "Type whole words as one smooth movement once the letters feel familiar.",
  "Compare today's result with your own past scores, not with anyone else's.",
  "Keep your nails short enough for your fingertips to touch the keys.",
  "Breathe slowly and evenly, especially during a timed test.",
  "Learn the punctuation keys properly, because real writing is full of them.",
  "Cover your hands with a cloth if you cannot stop looking down.",
  "Return to earlier lessons whenever a key starts to feel uncertain.",
  "Celebrate small gains, since one extra word a minute each week soon adds up.",
  "Practise at the same time each day so that it becomes a habit.",
  "Make sure the room is well lit so your eyes do not strain.",
  "Place the keyboard straight in front of you, with the B key in line with your nose.",
  "Let a difficult word slow you down, then speed up again on the easy ones.",
  "Reach for Backspace with your right little finger, then come straight back home.",
  "Finish each session with something you enjoy typing, so you look forward to the next one.",
];
