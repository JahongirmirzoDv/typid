import { list, p, steps, tip } from "./blocks";
import type { Guide } from "./types";

export const posture: Guide = {
  slug: "posture",
  title: "Sitting and posture",
  summary: "Set up your chair, your screen and your hands so that typing feels easy. A two-minute check before you start.",
  minutes: 3,
  tryIt: { href: "/learn/keyboard-posture/", label: "Do the posture lesson" },
  sections: [
    {
      heading: "Why it is worth two minutes",
      blocks: [
        p(
          "Touch typing is one small movement repeated thousands of times. A comfortable position makes each of those movements easier. It also means your hands land in the same place every time you sit down, and that is what lets your fingers learn where the keys are.",
        ),
        p("You do not need special furniture. You need a chair, a table and a minute to arrange them."),
      ],
    },
    {
      heading: "Chair and body",
      blocks: [
        list(
          "Sit back in the chair so that it supports your lower back.",
          "Put both feet flat on the floor. If they do not reach, rest them on a box or a thick book.",
          "Keep your shoulders loose and low. If they creep up towards your ears, let them drop.",
          "Let your upper arms hang by your sides, with your elbows bent to about a right angle.",
        ),
        p(
          "Sit in front of the middle of the letters, not the middle of the desk. The gap between `G` and `H` should line up with the middle of your body. If the keyboard has a number pad on the right, that puts the whole keyboard a little to the right of centre.",
        ),
      ],
    },
    {
      heading: "Screen",
      blocks: [
        p(
          "Put the screen straight in front of you, about an arm's length away. The top of the screen should be level with your eyes or a little below, so that you look slightly down at the text without bending your neck.",
        ),
        p(
          "On a laptop the screen is joined to the keyboard, so you cannot get both right at once. For a short session that is fine. For long ones, raise the laptop on a stand or a pile of books and plug in a separate keyboard if you have one.",
        ),
        tip(
          "Turn the screen away from windows and bright lamps. If you can see a reflection, you will lean forward to read around it.",
        ),
      ],
    },
    {
      heading: "Hands and wrists",
      blocks: [
        p(
          "Rest your fingers lightly on the home row: left hand on `A` `S` `D` `F`, right hand on `J` `K` `L` `;`. Both thumbs float above the space bar.",
        ),
        list(
          "Curve your fingers, as if you were holding a small ball. Your fingertips press the keys.",
          "Keep your wrists straight, in line with your forearms. Try not to bend them up, down or sideways.",
          "Let your wrists hover while you type. Rest them only when you pause.",
          "Press lightly. A key needs a tap, not a push. Hitting keys hard is tiring and no faster.",
        ),
        p(
          "When a key is far away, move your whole hand a little instead of stretching one finger as far as it will go. Then bring the hand back to the home row.",
        ),
      ],
    },
    {
      heading: "A ten-second check before each session",
      blocks: [
        steps(
          "Feet flat, back against the chair.",
          "Shoulders down.",
          "Elbows by your sides.",
          "Index fingers on the bumps on `F` and `J`.",
          "Eyes on the screen.",
        ),
        p(
          "Run through the list every time you start. After a week or two you will do it without thinking. If something starts to ache while you type, stop and change position. The guide on breaks has more about that.",
        ),
      ],
    },
  ],
};
