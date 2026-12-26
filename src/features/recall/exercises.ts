/**
 * The eight memory exercises of the Recall section: what each is called, what
 * it trains and how it is played. Plain data, so the route files can build
 * their metadata and static params from it.
 */

export const EXERCISE_IDS = ["find", "place", "name", "finger", "sweep", "neighbours", "fill", "dictation"] as const;

/** The URL slug of an exercise: /recall/<id>/. */
export type ExerciseId = (typeof EXERCISE_IDS)[number];

/** The mastery light an exercise can move. */
export type LightName = "place" | "finger" | "fluency";

export interface Exercise {
  id: ExerciseId;
  name: string;
  /** One line on what it trains, for the card on the Recall page. */
  about: string;
  /** How to play, a sentence per entry, shown before a round starts. */
  how: readonly string[];
  /** Page description for search engines. */
  description: string;
  /** Keys with this light still off are asked first. */
  light: LightName;
  /** How an answer is given: on the real keyboard, or by choosing on a picture. */
  input: "type" | "choose";
}

export const EXERCISES: readonly Exercise[] = [
  {
    id: "find",
    name: "Find the key",
    about: "Press each letter without a keyboard picture to help.",
    how: [
      "A letter appears. Press it on your keyboard.",
      "There is no picture to help, so let your fingers find the key.",
      "Keep your eyes on the screen.",
    ],
    description:
      "A letter appears and you press it, with the on-screen keyboard hidden. Typid measures how sure and how quick you are on every key.",
    light: "fluency",
    input: "type",
  },
  {
    id: "place",
    name: "Place the letter",
    about: "Show where a letter lives on a blank keyboard.",
    how: [
      "You get a letter and a keyboard with no letters on it.",
      "Click the key where the letter lives.",
      "No mouse? Move with Tab or the arrow keys and press Enter.",
    ],
    description:
      "Click where each letter lives on a keyboard with no letters on it. The surest way to learn the keyboard by heart.",
    light: "place",
    input: "choose",
  },
  {
    id: "name",
    name: "What key is this?",
    about: "Name a key just from where it sits.",
    how: ["One blank key lights up.", "Type the letter that lives there."],
    description:
      "One key lights up on a blank keyboard and you type the letter that lives there. Trains you to know every key by its place.",
    light: "place",
    input: "type",
  },
  {
    id: "finger",
    name: "Which finger?",
    about: "Match each key to the finger that presses it.",
    how: [
      "A letter appears.",
      "Choose the finger that presses it: click it on the hands, or press 1 to 8.",
      "1 is your left pinky and 8 is your right pinky.",
    ],
    description:
      "Pick the finger that presses each key on a picture of two hands. Right fingers on the right keys is what makes touch typing fast.",
    light: "finger",
    input: "choose",
  },
  {
    id: "sweep",
    name: "Finger sweep",
    about: "Type every key that one finger owns.",
    how: [
      "One finger lights up.",
      "Type every key it presses, in any order.",
      "Press Enter when you cannot think of any more.",
    ],
    description:
      "A finger is named and you type every key it owns. Shows which keys you have tied to the wrong finger.",
    light: "finger",
    input: "type",
  },
  {
    id: "neighbours",
    name: "Neighbours",
    about: "Say which key sits next to another.",
    how: ["You get a question like “What is above D?”", "Type the key that sits there."],
    description:
      "Answer questions like “What is above D?” and “What is left of K?” by typing the key. Builds a map of the keyboard in your head.",
    light: "place",
    input: "type",
  },
  {
    id: "fill",
    name: "Fill the keyboard",
    about: "Place every letter from memory before the time runs out.",
    how: [
      "Letters come one at a time.",
      "Click where each one lives on the blank keyboard.",
      "You have about 3 seconds for each letter: 80 seconds for all 26.",
      "A letter put in the wrong place shows up where it belongs.",
    ],
    description:
      "Place all 26 letters on a blank keyboard in 80 seconds. The test of whether you really know the whole keyboard.",
    light: "place",
    input: "choose",
  },
  {
    id: "dictation",
    name: "Letter dictation",
    about: "Type the letters you hear, with nothing to look at.",
    how: [
      "Turn your sound on. You hear a letter.",
      "Type it. There is nothing on the screen to look at.",
      "Press Enter to hear the letter again.",
    ],
    description:
      "Letters are spoken and you type them with nothing on screen. Typing from sound alone shows what your fingers really know.",
    light: "fluency",
    input: "type",
  },
];

const BY_ID: ReadonlyMap<string, Exercise> = new Map(EXERCISES.map((e) => [e.id, e]));

/** True when `value` is the slug of an exercise. */
export function isExerciseId(value: string): value is ExerciseId {
  return BY_ID.has(value);
}

/** The exercise with the given slug, or undefined. */
export function getExercise(id: string): Exercise | undefined {
  return BY_ID.get(id);
}
