import { list, p, tip } from "./blocks";
import type { Guide } from "./types";

export const breaks: Guide = {
  slug: "breaks",
  title: "Breaks and avoiding strain",
  summary: "Sensible habits that keep typing comfortable: short sessions, regular pauses, loose hands, and stopping when it hurts.",
  minutes: 3,
  tryIt: { href: "/settings/", label: "Set your daily goal" },
  sections: [
    {
      heading: "Short sessions come first",
      blocks: [
        p(
          "The simplest way to stay comfortable is not to type for too long at once. Typid is built around ten to fifteen minutes of practice a day. That is enough to learn, and it is short enough that your hands do not get tired.",
        ),
        p(
          "Short sessions are also the quicker way to learn. In one study of people learning to type, those who practised one hour a day needed fewer total hours than those who practised four hours a day. You lose nothing by stopping early.",
        ),
      ],
    },
    {
      heading: "Pause before you need to",
      blocks: [
        p(
          "When you have a lot of typing to do, for school or work, break it up. Do not wait until something aches. A short pause now and then is better than one long rest at the end.",
        ),
        list(
          "Take your hands off the keyboard and let them hang by your sides.",
          "Open and close your hands a few times, and roll your shoulders.",
          "Look away from the screen at something far off, such as the view from a window.",
          "Stand up and walk about for a minute when you can.",
        ),
        tip("The end of a lesson or a test is a natural place to pause. Take a breath before you press Continue."),
      ],
    },
    {
      heading: "Stay loose while you type",
      blocks: [
        list(
          "Press the keys lightly. They need much less force than most people use.",
          "Keep your shoulders down and your elbows by your sides.",
          "Let your wrists hover. Do not rest them on a hard edge while your fingers are working.",
          "Move your hand towards a far key instead of stretching one finger.",
          "Use both Shift keys, so that one hand never has to twist to hold Shift and reach a letter together.",
          "Keep your hands warm. Cold fingers are stiff fingers.",
        ),
        p(
          "Check yourself now and then. Are your shoulders creeping up? Are you gripping with your thumbs? Is your jaw tight? Let go, breathe out, and carry on a little more slowly.",
        ),
      ],
    },
    {
      heading: "Set things up once",
      blocks: [
        p(
          "A good position does a lot of this work for you. Your feet should be flat, your back supported, the top of the screen about level with your eyes and the keyboard straight in front of you. The guide on sitting and posture goes through it step by step.",
        ),
        p(
          "If you type on a laptop for hours, a separate keyboard and something to raise the screen are worth having. So is any keyboard that you find comfortable. It does not need to be expensive.",
        ),
      ],
    },
    {
      heading: "Listen to your body",
      blocks: [
        p(
          "Tired hands are a sign to stop for the day. Practice done with tired hands is poor practice anyway, and tomorrow's session will go better for the rest.",
        ),
        p(
          "Pain is different from tiredness. If you feel pain, tingling or numbness in your hands, wrists, arms, neck or shoulders, stop typing. If it keeps coming back or does not go away, see a doctor or another medical professional. Do not try to push through it, and do not wait for it to get worse.",
        ),
        p(
          "Typid is a typing school. It cannot tell you what is causing a pain or how to treat it. Someone who can examine you can.",
        ),
      ],
    },
    {
      heading: "A streak is not worth sore hands",
      blocks: [
        p(
          "Daily goals and streaks are there to help you build a habit. They are not a reason to practise when your hands need rest. You can lower your daily goal in the settings at any time, and a day off does no harm. The keys will still be where you left them.",
        ),
      ],
    },
  ],
};
