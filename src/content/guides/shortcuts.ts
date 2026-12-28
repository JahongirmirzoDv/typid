import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const shortcuts: Guide = {
  slug: "shortcuts",
  title: "Keyboard shortcuts on this site",
  summary: "You can use all of Typid without touching the mouse. The few shortcuts worth knowing, and where each one works.",
  minutes: 3,
  tryIt: { href: "/", label: "Try them on a test" },
  sections: [
    {
      heading: "Hands stay on the keyboard",
      blocks: [
        p(
          "Typid is a site about typing, so it is built to be used from the keyboard. Every button and link can be reached with `Tab`, and the one that will be pressed is shown with a coloured outline. There are only a few shortcuts to remember.",
        ),
      ],
    },
    {
      heading: "In a typing test",
      blocks: [
        list(
          "Just start typing. The clock starts on your first key.",
          "`Tab`, then `Enter`: a new test. `Tab` moves to the New test button and `Enter` presses it.",
          "`Backspace`: fix a mistake. How far back it may go is up to you, in the settings.",
          "`Shift` + `Enter`: finish a zen test, the mode with no text to copy.",
        ),
        p(
          "The footer of every page shows this one, in case you forget it.",
        ),
      ],
    },
    {
      heading: "The command palette",
      blocks: [
        p(
          "The command palette is a search box that reaches everything: every page, every lesson, every practice mode, every Vim command, every theme and font, every setting and every test option.",
        ),
        list(
          "`Esc` opens it, as long as nothing else on the page is using `Esc`.",
          "`Ctrl` + `Shift` + `P` opens it from anywhere and closes it again. On a Mac use `Cmd` + `Shift` + `P`.",
          "Type a few letters to narrow the list.",
          "`Up` and `Down` move through the list. `Enter` chooses.",
          "`Backspace` in an empty search box goes back a step. `Esc` closes the palette.",
        ),
        tip("Try it now: press `Esc`, type \"theme\", and use the arrow keys. Each theme is shown as you move over it."),
      ],
    },
    {
      heading: "In lessons",
      blocks: [
        list(
          "`Enter` or `Space` moves on when a step is finished.",
          "The same keys try a step again if it did not go well.",
          "In the practice editor, `Esc` leaves the text box, so that `Tab` can move around the page again.",
        ),
        p(
          "Lessons that teach a key such as `Tab` or `Esc` take that key for themselves while the lesson is running. The site's own shortcut on the same key waits until you are done.",
        ),
      ],
    },
    {
      heading: "In the Vim course",
      blocks: [
        p(
          "Nearly every key is a command in Vim. While you are in the practice box, `Esc` and `Ctrl` with a letter do what they do in Vim, and nothing else.",
        ),
        list(
          "`Tab` leaves the box in Normal mode. If you are typing text, press `Esc` first, then `Tab`.",
          "`Ctrl` + `Shift` + `P` still opens the command palette.",
          "After a task, `Enter` goes on, `1` does it again and `2` shows the short way.",
        ),
      ],
    },
    {
      heading: "On keyboard pictures and option rows",
      blocks: [
        p(
          "Some exercises ask you to pick a key on a picture of the keyboard. You do not need the mouse for those either.",
        ),
        list(
          "`Tab` moves onto the picture. The arrow keys then move from key to key.",
          "`Home` and `End` jump to the two ends of a row.",
          "`Enter` or `Space` chooses the key.",
        ),
        p(
          "Rows of options, such as the test length, work the same way: `Tab` to reach the row, then the arrow keys to move along it.",
        ),
      ],
    },
    {
      heading: "Moving around any page",
      blocks: [
        list(
          "`Tab` goes to the next button or link, and `Shift` + `Tab` to the one before.",
          "`Enter` follows a link or presses a button.",
          "The first `Tab` on any page shows a Skip to content link, which jumps past the menu.",
          "`Esc` closes a pop-up window.",
        ),
        p(
          "Typid leaves your browser's own shortcuts alone. Opening a tab, closing a tab, going back and reloading all work as they always do.",
        ),
      ],
    },
  ],
};
