/**
 * Stage 0, "Know your keyboard": five units a learner takes before typing a
 * single word. Nothing here is timed or scored. The steps are explanations to
 * read, keys to press as they light up, and blank-keyboard rounds on the
 * eight home keys.
 *
 * Where a key is and how to reach it is quoted from `content/keyboard.ts`, so
 * the wording matches the rest of the site.
 */
import { HOME_CODES, keysOf, rowKeys } from "@/content/keys";
import type { Finger, FingerName, Layout } from "@/content/types";
import { does, finger as fingerRound, hands, how, keyboard, list, p, place as placeRound, press, read, tip } from "./blocks";
import type { DraftStep } from "./teach";

/** A blank-keyboard round on keys given as one string of characters. */
const place = (title: string, instruction: string, keys: string) => placeRound(title, instruction, [...keys]);
const finger = (title: string, instruction: string, keys: string) => fingerRound(title, instruction, [...keys]);

// ---------------------------------------------------------------- pieces

const codesOfRow = (layout: Layout, row: "number" | "top" | "home" | "bottom") =>
  rowKeys(row, layout)
    .filter((k) => k.kind === "char")
    .map((k) => k.code);

/** Every key of the main block that the given finger of either hand presses. */
const codesOfFingers = (layout: Layout, name: FingerName) =>
  keysOf(layout)
    .filter((k) => k.row !== "function" && k.finger.endsWith(name))
    .map((k) => k.code);

const EIGHT_FINGERS: readonly Finger[] = [
  "left-pinky",
  "left-ring",
  "left-middle",
  "left-index",
  "right-index",
  "right-middle",
  "right-ring",
  "right-pinky",
];
const THUMBS: readonly Finger[] = ["left-thumb", "right-thumb"];

/** F and J three times over: lift, shake, find home again. */
const FIND_HOME_THREE_TIMES = ["KeyF", "KeyJ", "KeyF", "KeyJ", "KeyF", "KeyJ"];

// ------------------------------------------------------------ the units

function keyboardTour(layout: Layout): DraftStep[] {
  return [
    read(
      "Welcome",
      "Read this, then carry on whenever you are ready.",
      p("Nothing here is timed. Nothing is scored. Take as long as you like."),
      p("First you will put your hands on the keyboard. Then you will take a look around it."),
      tip("All you need is a keyboard with real keys and a few quiet minutes."),
    ),
    read(
      "Find F and J",
      "Find F and J on your keyboard and feel the bump on each.",
      keyboard(["KeyF", "KeyJ"], "F and J each have a small bump."),
      p("Look down at your keyboard, just this once. Find F and J in the middle row of letters."),
      p("Run a fingertip over each one. You will feel a small bump. The bumps let you find these two keys without looking."),
    ),
    press("Left index on F", "Rest your left index finger on F and press it.", ["KeyF"]),
    press("Right index on J", "Rest your right index finger on J and press it.", ["KeyJ"]),
    read(
      "Let your fingers fall",
      "Let your other fingers fall on the keys beside F and J.",
      keyboard([...HOME_CODES, "Space"], "The home row: A S D F and J K L ;", { fingerColors: true }),
      list(
        "Left hand: let your other fingers fall on D, S and A.",
        "Right hand: let your other fingers fall on K, L and ;.",
        "Both thumbs rest on Space, the long bar at the bottom.",
      ),
      p("This is the home row. Every finger starts here and returns here."),
      hands([...EIGHT_FINGERS, ...THUMBS], "Each finger has its own key. The thumbs share Space."),
    ),
    press("Press each home key", "Press each key as its finger lights up.", [
      "KeyF",
      "KeyD",
      "KeyS",
      "KeyA",
      "KeyJ",
      "KeyK",
      "KeyL",
      "Semicolon",
      "Space",
    ]),
    read(
      "Eyes on the screen",
      "Now look at the screen, not your hands.",
      p("Your fingers know where they are now. From here on, keep your eyes on the screen."),
      tip("If you feel lost, do not look down. Feel for the bumps on F and J instead."),
    ),
    press("Home row, eyes up", "Keep your eyes on the screen and press each key as it lights up.", [
      "KeyA",
      "KeyS",
      "KeyD",
      "KeyF",
      "KeyJ",
      "KeyK",
      "KeyL",
      "Semicolon",
      "Space",
    ]),
    press(
      "Lift, shake, find home",
      "Lift your hands, shake them out, then find F and J by their bumps and press them: do this three times.",
      FIND_HOME_THREE_TIMES,
    ),
    place("Where do they rest?", "The labels are hidden: click where each index finger rests.", "fj"),
    read(
      "The letter rows",
      "Look at the three rows of letters.",
      keyboard(codesOfRow(layout, "home"), "The home row, in the middle. Your fingers rest here."),
      keyboard(codesOfRow(layout, "top"), "The top row. Each finger reaches up to it."),
      keyboard(codesOfRow(layout, "bottom"), "The bottom row. Each finger reaches down to it."),
      p("You will learn the home row first, then the top row, then the bottom row."),
    ),
    read(
      "Numbers and symbols",
      "Look at the number row and the symbols that share its keys.",
      keyboard(codesOfRow(layout, "number"), "The number row, two reaches up from home."),
      p("Most of these keys carry two characters. The lower one is typed by pressing the key. The upper one needs the Shift key as well."),
      p("They come later in the course. For now it is enough to know where the row is."),
    ),
    read(
      "The big keys around the edge",
      "Look at the larger keys that do a job instead of typing a letter.",
      keyboard(
        ["Tab", "CapsLock", "ShiftLeft", "ShiftRight", "Enter", "Backspace"],
        "Tab, Caps Lock, the two Shift keys, Enter and Backspace.",
      ),
      keyboard(
        ["ControlLeft", "MetaLeft", "AltLeft", "Space", "AltRight", "MetaRight", "ContextMenu", "ControlRight"],
        "The bottom row: Space in the middle, with Ctrl, Alt and the Windows or Command keys beside it.",
      ),
      p("Your little fingers, called pinkies in these lessons, press the keys at the edges. Your thumbs press Space. Each of these keys gets its own lesson later on."),
    ),
    read(
      "What comes next",
      "Read what the course will do, then move on.",
      p("You will learn two keys at a time: one for each hand, pressed by the same finger."),
      p("Each new key gets a short lesson. You see where it is, press it, practise it, and then find it on a blank keyboard."),
      tip("Ten to fifteen minutes a day is plenty. Little and often is what makes it stick."),
    ),
  ];
}

function homePosition(): DraftStep[] {
  return [
    read(
      "Why home matters",
      "Read why your fingers always come back to the home row.",
      keyboard(HOME_CODES, "The eight home keys."),
      p("Every key is a short reach from the home row. If each finger always starts from the same key, it only has to learn each reach once."),
      list("Start on the home row.", "Reach for a key with one finger.", "Come straight back."),
    ),
    press("Find home by touch", "Without looking down, find the bumps on F and J and press F, then J.", ["KeyF", "KeyJ"]),
    press("Left hand", "Press A, S, D and F with your left hand, pinky first.", ["KeyA", "KeyS", "KeyD", "KeyF"]),
    press("Right hand", "Press J, K, L and ; with your right hand, index finger first.", ["KeyJ", "KeyK", "KeyL", "Semicolon"]),
    read(
      "Curved fingers, light touch",
      "Check the shape of your hands.",
      list(
        "Curve your fingers a little, as if you were holding a small ball.",
        "Touch the keys with your fingertips.",
        "Tap each key lightly and let it spring back.",
        "Let your thumbs hover over Space.",
      ),
      hands(["left-index", "right-index"], "The index fingers sit on the two keys with bumps."),
      tip("Pressing hard does not help. It only tires your hands."),
    ),
    press("Any order", "Keep your eyes on the screen and press each home key as it lights up.", [
      "KeyF",
      "KeyJ",
      "KeyD",
      "KeyK",
      "KeyS",
      "KeyL",
      "KeyA",
      "Semicolon",
      "KeyJ",
      "KeyF",
      "KeyK",
      "KeyD",
      "KeyL",
      "KeyS",
      "Semicolon",
      "KeyA",
    ]),
    read(
      "When your hands drift",
      "Read what to do when the wrong letters start to appear.",
      p("If a hand slides one key sideways, every letter comes out wrong. You might get K when you wanted J, or V when you wanted B."),
      p("When that happens, stop. Feel for the bumps on F and J, settle your fingers, and start again."),
    ),
    press(
      "Lift and return",
      "Lift both hands, find the bumps without looking, and press F and J: do this three times.",
      FIND_HOME_THREE_TIMES,
    ),
    place("Home keys, no labels", "The labels are hidden: click where each home key lives.", "fjdksla;"),
  ];
}

function fingers(layout: Layout): DraftStep[] {
  return [
    read(
      "Eight fingers, eight zones",
      "See which keys each finger looks after.",
      keyboard([], "Each colour is one finger's zone.", { fingerColors: true }),
      p("Each finger owns a slanted column of keys: the keys above and below its home key. A key is always pressed by the finger that owns it."),
      hands(EIGHT_FINGERS, "The same colours, on your hands."),
      p("Your two hands mirror each other, so matching fingers share a colour."),
    ),
    read(
      "Index fingers",
      "Look at the keys your two index fingers press.",
      keyboard(codesOfFingers(layout, "index"), "The index fingers press the two columns beside each other in the middle."),
      hands(["left-index", "right-index"], "Left index rests on F, right index on J."),
      p("Your index fingers are your strongest and quickest, so each one looks after two columns of keys."),
    ),
    read(
      "Middle and ring fingers",
      "Look at the keys your middle and ring fingers press.",
      keyboard(codesOfFingers(layout, "middle"), "Middle fingers: one column each, from D and from K."),
      keyboard(codesOfFingers(layout, "ring"), "Ring fingers: one column each, from S and from L."),
      hands(["left-middle", "right-middle", "left-ring", "right-ring"], "Middle fingers rest on D and K, ring fingers on S and L."),
    ),
    read(
      "Pinkies and thumbs",
      "Look at the keys your pinkies and thumbs press.",
      keyboard(codesOfFingers(layout, "pinky"), "Pinkies: the outer columns and the big keys at the edges."),
      hands(["left-pinky", "right-pinky", ...THUMBS], "Pinkies rest on A and ;. Thumbs rest on Space."),
      p("Your pinkies are your little fingers. They press everything at the edges: Shift, Enter, Backspace and Tab among them."),
      tip("They feel weak and clumsy at first. That is normal, and it passes with practice."),
    ),
    press("One finger at a time", "Press each home key as it lights up, with the finger that rests on it.", [
      "KeyA",
      "Semicolon",
      "KeyS",
      "KeyL",
      "KeyD",
      "KeyK",
      "KeyF",
      "KeyJ",
      "Space",
    ]),
    finger("Which finger?", "Pick the finger that rests on each home key.", "fjdksla;"),
    place("Home keys, no labels", "The labels are hidden: click where each home key lives.", "a;sldkfj"),
    read(
      "The right finger, every time",
      "Read why the right finger matters more than speed.",
      p("This page cannot see which finger you use. That part is up to you."),
      p("Using the right finger will feel slower at first, even if you already type quickly with two or three fingers. Stay with it. It is the only way your hands learn the whole keyboard."),
    ),
  ];
}

function spaceEnterBackspace(layout: Layout): DraftStep[] {
  // On a UK keyboard the # key stands between ' and Enter.
  const away = layout.shape === "iso" ? "three" : "two";
  return [
    read(
      "Three keys for every day",
      "Meet the three keys you will press more than any letter.",
      keyboard(["Space", "Enter", "Backspace"], "Space, Enter and Backspace."),
      list(`Space: ${does("Space")}`, `Enter: ${does("Enter")}`, `Backspace: ${does("Backspace")}`),
    ),
    read(
      "Space",
      "Read how to press Space.",
      keyboard(["Space"], "Space is the long bar under your thumbs."),
      p(how("Space")),
      p("Use whichever thumb feels natural. Most people use the right one. Your other fingers stay on the home row."),
      hands(THUMBS, "Either thumb may press Space."),
    ),
    press("Tap Space", "Tap Space with your thumb five times and keep your fingers on the home row.", [
      "Space",
      "Space",
      "Space",
      "Space",
      "Space",
    ]),
    press("Keys and spaces", "Press each key as it lights up, with a tap of Space after each one.", [
      "KeyF",
      "Space",
      "KeyJ",
      "Space",
      "KeyD",
      "Space",
      "KeyK",
      "Space",
    ]),
    read(
      "Enter",
      "Read how to press Enter.",
      keyboard(["Enter", "Semicolon"], `Enter is ${away} keys to the right of ;.`),
      p(how("Enter", layout)),
      p(does("Enter")),
      tip("On a Mac this key is called Return."),
    ),
    press("Press Enter", "Reach for Enter with your right pinky, press it, and come back to ; each time.", [
      "Enter",
      "Semicolon",
      "Enter",
      "Semicolon",
      "Enter",
      "Semicolon",
    ]),
    read(
      "Backspace",
      "Read how to press Backspace.",
      keyboard(["Backspace", "Semicolon"], "Backspace is at the right end of the number row."),
      p(how("Backspace")),
      p(does("Backspace")),
      tip("It is a long reach, so your hand may move a little. Find the bump on J again afterwards. On a Mac this key is called Delete."),
    ),
    press("Press Backspace", "Reach for Backspace with your right pinky, press it, and come back to ; each time.", [
      "Backspace",
      "Semicolon",
      "Backspace",
      "Semicolon",
      "Backspace",
      "Semicolon",
    ]),
    press("All three together", "Press each key as it lights up: letters, Space, Enter and Backspace.", [
      "KeyF",
      "KeyJ",
      "Space",
      "KeyD",
      "KeyK",
      "Enter",
      "KeyF",
      "Backspace",
      "KeyJ",
      "Space",
      "Enter",
    ]),
    read(
      "A mistake is not a problem",
      "Read how the lessons treat mistakes.",
      p("Everyone presses wrong keys. In the first lessons the page simply waits for the right key, so there is nothing to undo."),
      p("Later on you will fix slips yourself with Backspace, the way you would in a real message."),
    ),
  ];
}

function posture(): DraftStep[] {
  return [
    read(
      "Sit well",
      "Check how you are sitting.",
      list(
        "Sit back in your chair with your back straight.",
        "Put both feet flat on the floor.",
        "Relax your shoulders and let your upper arms hang by your sides.",
        "Bend your elbows to about a right angle.",
        "Sit in line with the middle of the keyboard, so the B key is in front of your nose.",
      ),
    ),
    read(
      "Wrists and hands",
      "Check your wrists and hands.",
      list(
        "Keep your wrists level, not bent up or down.",
        "Let your wrists float just above the desk while you type.",
        "Rest them only when you stop.",
        "Keep your fingers curved and your touch light.",
      ),
      hands(EIGHT_FINGERS, "Curved fingers, fingertips on the home row."),
    ),
    read(
      "Screen height",
      "Check where your screen is.",
      p("Put the top of the screen at about eye level, roughly an arm's length away. Your neck stays straight and your eyes look slightly down."),
      tip("On a laptop, a few books under it help. A separate keyboard helps even more."),
    ),
    read(
      "Eyes on the screen",
      "Read why your eyes stay on the screen.",
      p("Touch typing means your eyes stay on the screen while your fingers find the keys by feel, starting from the bumps on F and J."),
      p("Looking down feels quicker today, but it stops your fingers from learning. Every look teaches your eyes, not your hands."),
      tip("If you cannot stop peeking, cover your hands with a light cloth."),
    ),
    press("Home row without looking", "Keep your eyes on the screen and press each key as it lights up.", [
      "KeyJ",
      "KeyF",
      "KeyK",
      "KeyD",
      "KeyL",
      "KeyS",
      "Semicolon",
      "KeyA",
      "Space",
      "Enter",
      "Semicolon",
    ]),
    read(
      "Short daily sessions",
      "Read how to plan your practice.",
      p("Ten to fifteen minutes a day teaches your hands more than one long session a week. Skills settle in between sessions, while you rest."),
      list(
        "Pick a regular time of day.",
        "Do one unit, or just press Continue.",
        "Stop while it still feels easy.",
      ),
    ),
    read(
      "Take breaks",
      "Read when to stop and rest.",
      list(
        "Take a short break at least every twenty minutes.",
        "Look away from the screen and let your eyes rest on something far off.",
        "Shake out your hands and roll your shoulders.",
        "Stop for the day if your hands feel tired or sore.",
      ),
    ),
    place("Home keys from memory", "The labels are hidden: click where each home key lives.", "jfkdls;a"),
    finger("Fingers from memory", "Pick the finger that rests on each home key.", "a;sldkfj"),
    read(
      "You are ready",
      "Read what you know now, then start typing.",
      p("You know the home row, your eight fingers, Space, Enter and Backspace, and how to sit."),
      p("Next you will type your first two keys: F and J."),
    ),
  ];
}

const INTRO_UNITS: Readonly<Record<string, (layout: Layout) => DraftStep[]>> = {
  "keyboard-tour": keyboardTour,
  "keyboard-home-position": homePosition,
  "keyboard-fingers": fingers,
  "keyboard-space-enter-backspace": spaceEnterBackspace,
  "keyboard-posture": posture,
};

/** The steps of a stage 0 unit for a keyboard, without ids; `null` for any other unit. */
export function introSteps(unitId: string, layout: Layout): DraftStep[] | null {
  return INTRO_UNITS[unitId]?.(layout) ?? null;
}
