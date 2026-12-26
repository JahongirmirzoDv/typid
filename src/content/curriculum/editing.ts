/**
 * Stage 5, "Editing keys": the keys that change text instead of adding to it.
 * Each unit explains its keys, has the learner find and press them, and then
 * sets small tasks in the practice editor.
 *
 * In a task's `start` and `goal`, "|" marks the cursor and "[" … "]" a
 * selection. A goal with no mark is judged on its text alone, which is used
 * wherever the cursor may fairly end up in more than one place (word keys stop
 * in different places on Windows and on a Mac). In `keys`, "Mod" stands for
 * Ctrl on Windows and Linux and for the matching key on a Mac; the practice
 * editor shows the learner the keys of their own keyboard.
 */
import { NAV_KEYS } from "@/content/keys";
import { does, editor, how, keyboard, keycaps, list, p, press, read, task, tip, where } from "./blocks";
import type { DraftStep } from "./teach";

const FUNCTION_ROW = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"];

// ------------------------------------------------------------ the units

function backspaceDelete(): DraftStep[] {
  return [
    read(
      "Two ways to delete",
      "Read how Backspace and Delete differ.",
      p("The cursor is the thin blinking line that shows where your typing will go. Two keys remove text, one on each side of it."),
      list(`Backspace: ${does("Backspace")}`, `Delete: ${does("Delete")}`),
      keyboard(["Backspace"], "Backspace is at the right end of the number row."),
      keyboard(["Delete"], `Delete is the ${where("Delete").replace(/^the /, "")}.`),
      tip("A Mac laptop has one key for both. It is marked delete and works like Backspace; hold Fn with it to delete to the right."),
    ),
    press("Find both keys", "Press Backspace, then Delete, then find the bump on J again.", [
      "Backspace",
      "Delete",
      "KeyJ",
      "Backspace",
      "Delete",
      "KeyJ",
    ]),
    editor(
      "Fix it with Backspace",
      "Change the text in the box until it matches the goal, using Backspace.",
      task("I like teaa|", "I like tea|", ["Backspace"], "Backspace removes the character just left of the cursor. Use it the moment you notice a slip. Delete the extra letter."),
      task("Good mornign|", "Good morning|", ["Backspace"], "Go back as far as the mistake, then type the rest again. Fix the end of the word."),
      task("See you soon!!!|", "See you soon!|", ["Backspace"], "Tap once for each character you want gone. Short taps are easier to control than holding the key down. Leave one exclamation mark."),
      task("The cat sat on the mat today|", "The cat sat on the mat|", ["Backspace"], "Backspace removes spaces too. Delete the last word and the space before it."),
    ),
    editor(
      "Delete what comes after",
      "Change the text in the box until it matches the goal, using Delete.",
      task("Hello |xworld", "Hello |world", ["Delete"], "Delete removes the character just right of the cursor, and the cursor stays where it is. Remove the stray letter."),
      task("|Oops, good idea", "|good idea", ["Delete"], "Delete is handy when the cursor is already in front of the text you want gone. Remove the first word and the space after it."),
      task("We meet at |nine ten", "We meet at |ten", ["Delete"], "Nothing to the left of the cursor is touched. Remove the wrong time."),
    ),
    editor(
      "Choose the right key",
      "Pick Backspace or Delete for each task, whichever is the shorter way.",
      task("The quick| brown fox", "The| brown fox", ["Backspace"], "The word to remove is on the left of the cursor, so Backspace is the short way. Remove the word quick and the space before it."),
      task("The |slow quick fox", "The |quick fox", ["Delete"], "The word to remove is on the right of the cursor, so Delete is the short way. Remove the word slow and the space after it."),
      task("Sunn|ny day", "Sunny day", ["Backspace", "Delete"], "Here either key works: Backspace takes the letter on the left, Delete the one on the right. Remove one n."),
    ),
  ];
}

function enterTab(): DraftStep[] {
  return [
    read(
      "Enter and Tab",
      "Read what Enter and Tab do in a piece of text.",
      list(`Enter: ${does("Enter")}`, `Tab: ${does("Tab")}`),
      keyboard(["Enter", "Tab"], "Enter under your right pinky, Tab under your left."),
      p(how("Tab")),
      tip("On most pages Tab jumps to the next button or box. Inside the practice box it types a gap instead; press Esc when you want to leave the box."),
    ),
    press("Find Enter and Tab", "Press each key as it lights up, coming back to the home row after Enter and after Tab.", [
      "Enter",
      "Semicolon",
      "Tab",
      "KeyA",
      "Enter",
      "Tab",
    ]),
    editor(
      "New lines with Enter",
      "Change the text in the box until it matches the goal, using Enter.",
      task("Dear Sam,|", "Dear Sam,\n|", ["Enter"], "Enter ends the line and moves the cursor to a new one. Start a new line after the greeting."),
      task("milk|eggs", "milk\n|eggs", ["Enter"], "Enter splits a line at the cursor: everything after the cursor moves down. Put eggs on its own line."),
      task("one\n|two", "one|two", ["Backspace"], "A line break is a character too. Backspace at the start of a line joins it to the line above. Join the two lines."),
      task("Monday|", "Monday\nTuesday|", ["Enter"], "Press Enter, then type the next line. Add Tuesday under Monday."),
    ),
    editor(
      "Line things up with Tab",
      "Change the text in the box until it matches the goal, using Tab.",
      task("|apples", "\t|apples", ["Tab"], "Tab pushes text to the right by one step. Writers use it to start a paragraph and programmers use it to indent code. Indent the word."),
      task("Name:|Kim", "Name:\t|Kim", ["Tab"], "Tab makes a wide, even gap, so things line up in columns. Put a tab after the colon."),
      task("\t|pears", "|pears", ["Backspace"], "A tab is one character, however wide it looks. One Backspace removes it. Take the indent away."),
      task("Item|", "Item\tPrice|", ["Tab"], "A tab between two words makes a simple table. Press Tab, then type Price."),
    ),
  ];
}

function capsLock(): DraftStep[] {
  return [
    read(
      "What Caps Lock does",
      "Read what Caps Lock does and where it is.",
      p(does("CapsLock")),
      keyboard(["CapsLock"], "Caps Lock is at the left edge, beside A."),
      p(how("CapsLock")),
      p("Many keyboards show a small light while it is on."),
    ),
    read(
      "Why Shift is usually better",
      "Read when to use Shift and when to use Caps Lock.",
      list(
        "For one capital, Shift is quicker: hold, press, let go.",
        "Caps Lock is easy to forget, and then a whole line comes out in capitals.",
        "A password typed with Caps Lock on by mistake will be refused.",
        "Use Caps Lock only for a long run of capitals, like a heading.",
      ),
      tip("If your typing suddenly comes out in capitals, press Caps Lock once."),
    ),
    press("On and off", "Press Caps Lock with your left pinky to turn it on, then press it again to turn it off.", [
      "CapsLock",
      "CapsLock",
    ]),
    editor(
      "Capitals with Caps Lock",
      "Change the text in the box until it matches the goal, and finish with Caps Lock off.",
      task("Sign: |", "Sign: NO ENTRY|", ["Caps Lock"], "For a long run of capitals, turn Caps Lock on, type, then turn it off again straight away. Type NO ENTRY."),
      task("tHANK YOU|", "Thank you|", ["Backspace", "Caps Lock"], "This is what a forgotten Caps Lock looks like. Delete the line, make sure Caps Lock is off, and type it again properly."),
      task("We flew with |", "We flew with NASA to Mars|", ["Caps Lock", "Shift"], "Four capitals in a row suit Caps Lock; one capital suits Shift. Type NASA with Caps Lock, turn it off, then finish the line with Shift for the M."),
    ),
  ];
}

function arrowsHomeEnd(): DraftStep[] {
  const navCodes = NAV_KEYS.map((k) => k.code);
  return [
    read(
      "Move without the mouse",
      "Read how the arrow keys, Home and End move the cursor.",
      keyboard(navCodes, "The arrow keys, with Home, End and their neighbours above them."),
      list(
        "The arrow keys move the cursor one step: a character left or right, a line up or down.",
        `Home: ${does("Home")}`,
        `End: ${does("End")}`,
      ),
      p("Your right hand moves across to these keys. Afterwards, find the bump on J again."),
      tip("No Home or End key on your keyboard? The practice box shows the keys your keyboard uses instead."),
    ),
    press("Find the arrow keys", "Move your right hand to the arrow keys and press each one as it lights up.", [
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
    ]),
    press("Find Home and End", "Press Home, then End, then find the bump on J again.", ["Home", "End", "KeyJ"]),
    read(
      "The other four",
      "Read what the keys around Home and End do.",
      keycaps("Page Up", "Page Down", "Insert", "Delete"),
      list(`Page Up: ${does("PageUp")}`, `Page Down: ${does("PageDown")}`, `Insert: ${does("Insert")}`, `Delete: ${does("Delete")}`),
    ),
    editor(
      "Step with the arrows",
      "Change the text in the box until it matches the goal, moving with the arrow keys.",
      task("I love my ct|", "I love my cat", ["←"], "The left arrow steps back one character without deleting anything. Step back once and add the missing letter."),
      task("|Te sun is hot", "The sun is hot", ["→"], "The right arrow steps forward one character. Step past the T and add the missing letter."),
      task("Milk\nEgs\nBread|", "Milk\nEggs\nBread", ["↑", "←"], "The up arrow moves to the line above. Go up one line, step to the right place and add the missing letter."),
      task("|Soup\nSalad\nFrut", "Soup\nSalad\nFruit", ["↓", "→"], "The down arrow moves to the line below. Go down to the last line and add the missing letter."),
    ),
    editor(
      "Jump with Home and End",
      "Change the text in the box until it matches the goal, jumping with Home and End.",
      task("is a lovely day|", "It is a lovely day", ["Home"], "Home jumps to the start of the line in one press. Jump there and add the missing word."),
      task("|See you soon", "See you soon!", ["End"], "End jumps to the end of the line in one press. Jump there and add an exclamation mark."),
      task("ear Sam,\nThank you|", "Dear Sam,\nThank you", ["↑", "Home"], "Keys can be combined: up one line, then Home to its start. Add the missing letter to the first line."),
      task("|First\nSecond", "First\nSecond.", ["↓", "End"], "Down one line, then End. Add a full stop to the second line."),
    ),
  ];
}

function selectCopyPaste(): DraftStep[] {
  return [
    read(
      "Select first, then act",
      "Read how to select text with the keyboard.",
      p("To copy, move or replace a piece of text, you first select it. Selected text is shown highlighted."),
      keycaps("Shift", "→"),
      p("Hold Shift and press an arrow key. Each press adds one more character to the selection."),
      keycaps("Mod", "A"),
      p("This shortcut selects everything at once."),
    ),
    read(
      "Five shortcuts worth knowing",
      "Read what copy, cut, paste, undo and redo do.",
      keyboard(["ControlLeft", "MetaLeft", "KeyZ", "KeyX", "KeyC", "KeyV"], "Z, X, C and V sit side by side in the bottom row."),
      list(
        "Copy (C) remembers the selected text and leaves it where it is.",
        "Cut (X) remembers the selected text and removes it.",
        "Paste (V) puts the remembered text in at the cursor.",
        "Undo (Z) takes back your last change.",
        "Redo puts back what undo took away.",
      ),
      p("Each one is a letter pressed while you hold Ctrl. On a Mac you hold Command instead. The practice box shows the keys for your keyboard."),
      tip("Hold the first key with your left pinky or thumb, then tap the letter. Let go of both."),
    ),
    editor(
      "Select with Shift",
      "Change the text in the box until it matches the goal, selecting with Shift and the arrow keys.",
      task("|Hello world", "[Hello] world", ["Shift", "→"], "Hold Shift and press the right arrow: each press adds one character to the selection. Select the first word."),
      task("Good [bad ]day", "Good |day", ["Backspace"], "Selected text is removed with one press of Backspace. Delete the selected word."),
      task("I like tea|", "I like coffee", ["Shift", "←"], "Typing replaces whatever is selected. Select the last word with Shift and the left arrow, then type coffee."),
      task("one two three|", "[one two three]", ["Mod", "A"], "Select all picks up everything in the box at once. Select the whole line."),
    ),
    editor(
      "Copy, cut and paste",
      "Change the text in the box until it matches the goal, using copy, cut and paste.",
      task("[ha ]", "ha ha ha |", ["Mod", "C", "→", "Mod", "V"], "Copy remembers the selected text, and paste puts it in at the cursor as often as you like. Copy the selection, move to the end, and paste until the line matches."),
      task("[two ]one three", "one two three", ["Mod", "X", "→", "Mod", "V"], "Cut removes the selected text and remembers it. Cut the selected word, move the cursor to its proper place, and paste."),
      task("Sing a song|", "Sing a song\nSing a song", ["Mod", "A", "Mod", "C", "→", "Enter", "Mod", "V"], "A whole line can be repeated without retyping it. Select all, copy, move to the end, start a new line and paste."),
    ),
    editor(
      "Undo and redo",
      "Change the text in the box until it matches the goal, and try undo and redo on the way.",
      // Undo brings the text back selected in some browsers and with the cursor after it in others: only the text is judged.
      task("[A very important note]", "A very important note", ["Backspace", "Mod", "Z"], "Undo takes back your last change, so a slip is never a disaster. Delete the selected note, then undo to bring it back."),
      // The box takes no more changes once the goal is reached, so the goal lies one word past the redo.
      task("Shopping: milk|", "Shopping: milk, eggs, tea", ["Mod", "Z", "Mod", "Y"], "Redo puts back what undo took away. Add eggs to the list, undo it, then redo it. Then add tea to finish the list."),
      // The box asks for the undo, so the words ask for it too: delete too much on purpose, then take it back.
      // Some browsers select what undo brings back, and the next Backspace would delete it all again. The right
      // arrow lets go of the selection, and does nothing where the cursor is already at the end.
      task("Draft one|", "Draft two|", ["Backspace", "Mod", "Z", "→"], "If you delete too much, undo is quicker than typing it again. Delete the whole line, then undo to bring it back. It may come back selected: press the right arrow, then change only the last word."),
    ),
  ];
}

function byWord(): DraftStep[] {
  return [
    read(
      "A word at a time",
      "Read how to move and delete a whole word at once.",
      keycaps("Ctrl", "→"),
      p("Hold Ctrl and the arrow keys jump a whole word instead of one character. On a Mac, hold Option instead of Ctrl."),
      keycaps("Ctrl", "Backspace"),
      p("With the same key held, Backspace and Delete remove a whole word."),
      tip("Add Shift to select a word at a time. The practice box shows the keys for your own keyboard."),
    ),
    editor(
      "Jump by word",
      "Change the text in the box until it matches the goal, jumping a word at a time.",
      task("|The brown fox", "The quick brown fox", ["Mod", "→"], "Jumping by word is much faster than tapping the arrow once for every letter. Jump past the first word and add the word quick."),
      task("We will meet on Monday morning|", "We will not meet on Monday morning", ["Mod", "←"], "The left arrow jumps back a word at a time in the same way. Jump back and add the word not."),
      task("A long sentence is easy to fix by word|", "A very long sentence is easy to fix by word", ["Home", "Mod", "→"], "Home takes you to the start of the line; from there, jump forward by word. Add the word very."),
    ),
    editor(
      "Delete by word",
      "Change the text in the box until it matches the goal, deleting a word at a time.",
      task("Please wait here now|", "Please wait here", ["Mod", "Backspace"], "One press removes the whole word to the left of the cursor. Delete the last word, then the space before it."),
      task("It was a very very good day|", "It was a very good day", ["Mod", "←", "Mod", "Backspace"], "Jump back by word to the right place, then delete by word. Remove one of the two words that are the same."),
      task("|Oh well, let us begin", "let us begin", ["Mod", "Delete"], "With Delete, the same key removes the word to the right of the cursor. Remove the first two words."),
      task("|wrong answer here", "right answer here", ["Mod", "Shift", "→"], "Add Shift to select a word at a time, then type over it. Select the first word and replace it."),
    ),
  ];
}

function escFunctionRow(): DraftStep[] {
  return [
    read(
      "Esc",
      "Read what Esc does and where it is.",
      keyboard(["Escape"], "Esc is the top left corner key."),
      p(does("Escape")),
      p(how("Escape")),
    ),
    press("Press Esc", "Look up, press Esc with your left pinky, then find the bump on F again.", ["Escape", "KeyF", "Escape", "KeyF"]),
    read(
      "The function row",
      "Read what the keys along the very top are for.",
      keyboard(FUNCTION_ROW, "F1 to F12, in the row above the numbers."),
      list(`F1: ${does("F1")}`, `F2: ${does("F2")}`, `F5: ${does("F5")}`, `F11: ${does("F11")}`),
      p("You do not need to learn these by touch. It is enough to know where they are: look, press, then find the bumps on F and J again."),
      tip("On many laptops these keys change the volume or the brightness unless you hold the Fn key with them."),
    ),
    press("Find and press", "Look up and press each function key as it lights up, holding Fn as well if nothing happens.", [
      "F2",
      "F4",
      "F8",
      "F9",
      "KeyF",
      "KeyJ",
    ]),
    read(
      "The rest of the row",
      "Read what the other function keys do.",
      list(
        `F3: ${does("F3")}`,
        `F4: ${does("F4")}`,
        `F6: ${does("F6")}`,
        `F7: ${does("F7")}`,
        `F10: ${does("F10")}`,
        `F12: ${does("F12")}`,
      ),
      p("F8 and F9 have no job of their own in most programs."),
    ),
  ];
}

const EDITING_UNITS: Readonly<Record<string, () => DraftStep[]>> = {
  "editing-backspace-delete": backspaceDelete,
  "editing-enter-tab": enterTab,
  "editing-caps-lock": capsLock,
  "editing-arrows-home-end": arrowsHomeEnd,
  "editing-select-copy-paste": selectCopyPaste,
  "editing-by-word": byWord,
  "editing-esc-function-row": escFunctionRow,
};

/** The steps of an editing-keys unit, without ids; `null` for any other unit. */
export function editingSteps(unitId: string): DraftStep[] | null {
  return EDITING_UNITS[unitId]?.() ?? null;
}
