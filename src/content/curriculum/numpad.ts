/**
 * Stage 10, the number pad. Its keys print characters the learner already
 * knows from the main keyboard (digits, the point, + - * /), so these units
 * teach no new character: they teach a second place to type them, with the
 * right hand alone.
 *
 * The three key units follow the teaching script in a shorter form, because
 * each brings four to seven keys: explanation, warm-up, meet every key, reach
 * and return, hints off, tell apart, mixed keys, numbers, data entry and the
 * key check. A key is named by the character it types and Enter by "\n"; the
 * lesson player shows them on the number pad for units of this stage.
 */
import { instructionForCode } from "@/content/keyboard";
import { NUMPAD_KEYS } from "@/content/keys";
import { keyGroups, mixedKeys, numpadSequences, tokenize } from "@/engine/generate";
import type { Rng } from "@/engine/rng";
import type { Token } from "@/engine/types";
import { finger, how, keyboard, list, p, place, press, read, tip } from "./blocks";
import { between, numberFrom, type Ctx } from "./pools";
import { LAYOUT, takeChars, typeStep, type Draft, type DraftStep } from "./teach";
import type { CheckStep, MeetStep, ReadStep } from "./types";

const ENTER = "\n";

/** The pad keys in the order the course teaches them. */
const PAD_ORDER: readonly string[] = ["4", "5", "6", ENTER, "1", "2", "3", "0", ".", "7", "8", "9", "+", "-", "*", "/"];

/** Number-pad key code for each character typed on it. */
const PAD_CODE: ReadonlyMap<string, string> = new Map<string, string>([
  ...NUMPAD_KEYS.filter((k) => k.label.length === 1).map((k) => [k.label, k.code] as const),
  [ENTER, "NumpadEnter"],
]);

/**
 * The home key each pad key is practised from. Fingers go straight up and down
 * from 4, 5 and 6; the thumb's 0 and the pinky's keys have no home key
 * of their own, so they are paired with the nearest one.
 */
const PAD_HOME: Readonly<Record<string, string>> = {
  "4": "4",
  "5": "5",
  "6": "6",
  "1": "4",
  "2": "5",
  "3": "6",
  "0": "5",
  ".": "6",
  "7": "4",
  "8": "5",
  "9": "6",
  "+": "6",
  "-": "6",
  "*": "6",
  "/": "5",
};

const codeOf = (key: string): string => PAD_CODE.get(key) as string;
const nameOf = (key: string): string => (key === ENTER ? "Enter" : key);

/** Things to type in rows of `perLine`, with a space between them and Enter at the end of each row. */
function rows(items: readonly string[], perLine: number): Token[] {
  const lines: string[] = [];
  for (let i = 0; i < items.length; i += perLine) lines.push(items.slice(i, i + perLine).join(" "));
  return tokenize(lines.join("\n"), { keepNewlines: true });
}

/** A number of 3 to 5 digits, or with `decimals` sometimes an amount such as "12.50". */
function padNumbers(digits: readonly string[], rng: Rng, count: number, decimals: boolean): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (decimals && rng.next() < 0.5) {
      out.push(`${numberFrom(digits, rng, between(rng, 1, 3))}.${rng.pick(digits)}${rng.pick(digits)}`);
    } else {
      out.push(numberFrom(digits, rng, between(rng, 3, 5)));
    }
  }
  return out;
}

interface PadPlan {
  keys: readonly string[];
  intro: Draft<ReadStep>;
}

const PAD_UNITS: Readonly<Record<string, PadPlan>> = {
  "numpad-456-enter": {
    keys: ["4", "5", "6", ENTER],
    intro: read(
      "The number pad",
      "Read how your right hand sits on the number pad.",
      p("The number pad is the block of keys at the right of a full-size keyboard. It is built for typing a lot of numbers quickly, with the right hand only."),
      keyboard(["Numpad4", "Numpad5", "Numpad6"], "The pad has a home row of its own: 4, 5 and 6."),
      list(
        "Rest your right index finger on 4, your middle finger on 5 and your ring finger on 6.",
        "5 has a bump, like F and J. Find it by touch.",
        "Your thumb hovers over 0 and your pinky reaches Enter.",
        "Your left hand rests, or taps Space when a line has several numbers.",
      ),
      tip("If the keys move the cursor instead of typing numbers, press Num Lock once. If your keyboard has no number pad, skip this stage."),
    ),
  },
  "numpad-1230-point": {
    keys: ["1", "2", "3", "0", "."],
    intro: read(
      "The lower rows",
      "Read how to reach the keys below the pad's home row.",
      keyboard(["Numpad1", "Numpad2", "Numpad3", "Numpad0", "NumpadDecimal"], "1, 2 and 3 sit under 4, 5 and 6, with 0 and the point at the bottom."),
      list(how("Numpad1"), how("Numpad0"), how("NumpadDecimal")),
      p("Each finger goes straight down and comes straight back, just as on the main keyboard."),
    ),
  },
  "numpad-789-operators": {
    keys: ["7", "8", "9", "+", "-", "*", "/"],
    intro: read(
      "The upper rows and the sum keys",
      "Read how to reach the keys above the pad's home row.",
      keyboard(
        ["Numpad7", "Numpad8", "Numpad9", "NumpadAdd", "NumpadSubtract", "NumpadMultiply", "NumpadDivide"],
        "7, 8 and 9 sit above 4, 5 and 6, with the four sum keys around them.",
      ),
      list(how("Numpad7"), how("NumpadAdd"), how("NumpadSubtract"), how("NumpadMultiply"), how("NumpadDivide")),
      p("With these keys a whole sum can be typed without leaving the pad: 12+7-3, then Enter."),
    ),
  },
};

function meetStep(key: string): Draft<MeetStep> {
  return {
    kind: "meet",
    title: `Meet ${nameOf(key)}`,
    instruction: instructionForCode(LAYOUT, codeOf(key)),
    key,
    presses: 5,
  };
}

/** Home key, new key, home key for every new key, `rounds` times over. Home keys of the pad are drilled together. */
function reachGroups(keys: readonly string[], rng: Rng, rounds: number): string[] {
  const away = keys.filter((k) => PAD_HOME[k] !== k);
  if (away.length === 0) return keyGroups(keys, rng, 15, 3);
  const out: string[] = [];
  for (let r = 0; r < rounds; r++) for (const key of away) out.push(PAD_HOME[key] + key + PAD_HOME[key]);
  return out;
}

/** The same reaches in other patterns, for the step with the picture hidden. */
function hintsOffGroups(keys: readonly string[], rng: Rng, rounds: number): string[] {
  const away = keys.filter((k) => PAD_HOME[k] !== k);
  if (away.length === 0) return keyGroups(keys, rng, 15, 3);
  const patterns = [(h: string, k: string) => k + h + k, (h: string, k: string) => h + k + k + h, (h: string, k: string) => h + k + h];
  const out: string[] = [];
  for (let r = 0; r < rounds; r++) for (const key of rng.shuffle(away)) out.push(patterns[r % patterns.length](PAD_HOME[key], key));
  return out;
}

function padKeySteps(ctx: Ctx, plan: PadPlan): DraftStep[] {
  const keys = plan.keys;
  const typed = keys.filter((k) => k !== ENTER);
  const before = PAD_ORDER.slice(0, PAD_ORDER.indexOf(keys[0])).filter((k) => k !== ENTER);
  const all = [...before, ...typed];
  const digitsBefore = before.filter((k) => /\d/.test(k));
  const digits = all.filter((k) => /\d/.test(k));
  const decimals = all.includes(".");
  const sums = all.includes("+");
  // Enough rounds of every new key for a step of at least 42 characters.
  const rounds = Math.max(2, Math.ceil(15 / Math.max(1, typed.filter((k) => PAD_HOME[k] !== k).length)));

  const steps: DraftStep[] = [plan.intro];

  if (before.length === 0) {
    steps.push(
      press("Warm-up", "Feel for the bump on 5 with your right middle finger, then press each key as it lights up.", [
        "Numpad5",
        "Numpad4",
        "Numpad6",
        "Numpad5",
      ]),
    );
  } else {
    steps.push(
      typeStep({
        title: "Warm-up",
        instruction: "Type these numbers on the number pad with the picture hidden, pressing Enter at the end of each line.",
        purpose: "warmup",
        tokens: rows(padNumbers(digitsBefore, ctx.rng("warmup"), 12, before.includes(".")), 3),
        focus: digitsBefore,
      }),
    );
  }

  for (const key of keys) steps.push(meetStep(key));

  steps.push(
    typeStep({
      title: "Reach and return",
      instruction:
        "Type these groups on the number pad: tap Space with your left thumb between groups and press Enter on the pad at the end of each line.",
      purpose: "reach",
      tokens: rows(reachGroups(typed, ctx.rng("reach"), rounds), 5),
      focus: typed,
    }),
    typeStep({
      title: "Without hints",
      instruction: "The picture is hidden now: type these groups on the number pad by feel, pressing Enter at the end of each line.",
      purpose: "hintsOff",
      tokens: rows(hintsOffGroups(typed, ctx.rng("hintsOff"), rounds), 5),
      focus: typed,
    }),
    typeStep({
      title: "Tell them apart",
      instruction: "Type each key as it comes up on the number pad, with a space after it and Enter at the end of each line.",
      purpose: "tellApart",
      tokens: rows(mixedKeys(typed, before.filter((k) => "456".includes(k)), ctx.rng("tellApart"), 20, 0.6), 5),
      focus: typed,
    }),
  );

  if (before.length > 0) {
    steps.push(
      typeStep({
        title: "Mixed keys",
        instruction: "Type each key as it appears on the number pad: the new keys are mixed with the pad keys you already know.",
        purpose: "mixed",
        items: mixedKeys(typed, before, ctx.rng("mixed"), 30),
        focus: typed,
      }),
    );
  }

  const numbers = sums ? numpadSequences(ctx.rng("numbers"), 14) : padNumbers(digits, ctx.rng("numbers"), 14, decimals);
  const entries = sums ? numpadSequences(ctx.rng("entries"), 30) : padNumbers(digits, ctx.rng("entries"), 30, decimals);
  steps.push(
    typeStep({
      title: sums ? "Sums" : "Numbers",
      instruction: `Type these ${sums ? "sums and numbers" : "numbers"} on the number pad, pressing Enter at the end of each line.`,
      purpose: "words",
      tokens: rows(takeChars(numbers, 44), 3),
      focus: typed,
      scored: true,
    }),
    typeStep({
      title: "Data entry",
      instruction: "Enter these on the number pad one to a line, pressing Enter after each: this part counts towards your stars.",
      purpose: "phrases",
      tokens: rows(takeChars(entries, 50), 1),
      focus: typed,
      scored: true,
    }),
  );

  const checkItems = (sums ? numpadSequences(ctx.rng("check"), 40) : padNumbers(digits, ctx.rng("check"), 40, decimals))
    .filter((item) => typed.some((k) => item.includes(k)))
    .slice(0, 8);
  const check: Draft<CheckStep> = {
    kind: "check",
    title: "Key check",
    instruction:
      "Show what you know: place the new keys on the blank number pad, pick the finger for each, then type with no hints, pressing Enter after each line.",
    keys: [...keys],
    tokens: rows(checkItems, 1),
  };
  steps.push(check);
  return steps;
}

function padCheckpoint(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("checkpoint");
  const round = ctx.rng("round").shuffle(PAD_ORDER);
  return [
    read(
      "Before you start",
      "Read what this checkpoint asks of you.",
      p("This checkpoint is data entry: columns of numbers and sums, typed on the number pad with your right hand."),
      list(
        "Find each key on a blank number pad, then pick its finger.",
        "Enter a column of figures with no hints.",
        "Enter figures for one minute against the clock.",
      ),
      tip("In data entry a wrong figure is worse than a slow one. Accuracy comes first."),
    ),
    place("Find the keys", "The labels are hidden: click where each key lives on the number pad.", round),
    finger("Pick the fingers", "Pick the finger that presses each key of the number pad.", round),
    typeStep({
      title: "A column of figures",
      instruction: "Enter this column on the number pad with no hints, pressing Enter after each line: it counts towards your stars.",
      purpose: "text",
      tokens: rows(takeChars(numpadSequences(rng, 80), 210), 1),
      hint: "hidden",
      scored: true,
    }),
    typeStep({
      title: "One-minute test",
      instruction: "Enter figures on the number pad for one minute, pressing Enter after each line, until the time runs out.",
      purpose: "test",
      tokens: rows(takeChars(numpadSequences(rng, 300), 60 * 12), 1),
      scored: true,
      seconds: 60,
    }),
  ];
}

/** The steps of a number-pad unit, without ids; `null` for any other unit. */
export function numpadSteps(ctx: Ctx): DraftStep[] | null {
  if (ctx.meta.id === "numpad-checkpoint") return padCheckpoint(ctx);
  const plan = PAD_UNITS[ctx.meta.id];
  return plan ? padKeySteps(ctx, plan) : null;
}
