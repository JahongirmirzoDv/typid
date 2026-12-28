/**
 * How each kind of unit is put together, apart from stage 0 (`intro.ts`), the
 * editing keys (`editing.ts`) and the number pad (`numpad.ts`):
 *
 * - key units: the nine-step teaching script (`teach.ts`), fed with the right
 *   words and phrases for the stage;
 * - review units: warm-up, mixed keys, words, text, a place and finger round
 *   and a scored quiz;
 * - checkpoints: a short explanation, a place and finger round, a longer
 *   scored text and a timed scored test;
 * - the Shift units and every "skill" unit from Fluency to Mastery.
 *
 * Every function returns steps without ids; `build.ts` numbers them.
 */
import { CODE, NAMING, OPERATORS, type CodeSnippet } from "@/content/code";
import { locate } from "@/content/keyboard";
import { BIGRAMS, DOUBLES, ENDINGS, TRIGRAMS } from "@/content/ngrams";
import { TRICKY_WORDS } from "@/content/sentences";
import type { Finger } from "@/content/types";
import {
  dates,
  emails,
  groupDrill,
  lessonWords,
  mathExpressions,
  mixedKeys,
  oneHandWords,
  phoneLike,
  plainNumbers,
  shiftedPairs,
  times,
  tokenize,
  urls,
} from "@/engine/generate";
import type { Token } from "@/engine/types";
import { finger, hands, how, keyboard, list, p, place, press, read, tip } from "./blocks";
import {
  COMMON_WORDS,
  DIGITS,
  LEFT_LETTERS,
  LOWER_LETTERS,
  MORE_WORDS,
  RIGHT_LETTERS,
  between,
  isDigit,
  isLower,
  isUpper,
  numberFrom,
  numbersWith,
  pangramsFor,
  paragraphsFor,
  phrasesFor,
  randomKnownWords,
  sample,
  sentencesFor,
  stagePhrases,
  stageWords,
  unique,
  warmUpItems,
  wordsFor,
  type Ctx,
} from "./pools";
import {
  LAYOUT,
  fits,
  keyLessonSteps,
  lineTokens,
  listOf,
  takeChars,
  toTokens,
  typeStep,
  type Draft,
  type DraftStep,
  type KeyLessonInput,
  type TypeStepInput,
} from "./teach";
import { CAPITAL_WORDS, DAYS_AND_MONTHS, HAND_WRITTEN, KEY_WORDS, NUMBER_PHRASES, SYMBOL_LINE_UNITS } from "./texts";
import type { Block, ReadStep, TypeStep } from "./types";

// ---------------------------------------------------------------- shared

/** Characters a timed test must offer for each second: 12 a second is 144 WPM. */
const TEST_CHARS_PER_SECOND = 12;

const SIMPLE_MARKS = ";,./";

const MINUTES: Readonly<Record<number, string>> = {
  60: "one minute",
  120: "two minutes",
  180: "three minutes",
  300: "five minutes",
};

const TEST_TITLES: Readonly<Record<number, string>> = {
  60: "One-minute test",
  120: "Two-minute test",
  180: "Three-minute test",
};

const QUIZ_INSTRUCTION = "Type this with no hints, as cleanly as you can: it counts towards your stars.";
const LINES_QUIZ_INSTRUCTION = "Type each line with no hints, pressing Enter at the end of it: this part counts towards your stars.";
const LINES_INSTRUCTION = "Type each line and press Enter at the end of it, using Backspace to fix any slip.";

/** A quiz of separate lines, with Enter after each. */
function linesQuiz(lines: readonly string[], extra: Partial<TypeStepInput> = {}): Draft<TypeStep> {
  return typeStep({
    title: "Quiz",
    instruction: LINES_QUIZ_INSTRUCTION,
    purpose: "quiz",
    tokens: lineTokens(lines),
    scored: true,
    ...extra,
  });
}

function quiz(items: readonly string[], extra: Partial<TypeStepInput> = {}): Draft<TypeStep> {
  return typeStep({ title: "Quiz", instruction: QUIZ_INSTRUCTION, purpose: "quiz", items, scored: true, ...extra });
}

/** Lines of `pool` in a random order that is fixed for this unit and label. */
function shuffled(ctx: Ctx, label: string, pool: readonly string[]): string[] {
  return ctx.rng(label).shuffle(pool);
}

/** Code as tokens: Enter ends each line, and the indent of a line is shown but not typed. */
function codeTokens(...snippets: readonly CodeSnippet[]): Token[] {
  return tokenize(snippets.map((s) => s.code).join("\n"), { keepNewlines: true, indent: true });
}

// ------------------------------------------------------------- key units

/** Short phrases with numbers made of the digits known so far; the first number of each has a new digit. */
function numberPhrases(ctx: Ctx): string[] {
  const rng = ctx.rng("number-phrases");
  const digits = ctx.known.filter(isDigit);
  const fresh = ctx.meta.newKeys.filter(isDigit);
  return NUMBER_PHRASES.map((template) => {
    let first = true;
    return template.replace(/\{n\}/g, () => {
      const must = first && fresh.length > 0 ? rng.pick(fresh) : undefined;
      first = false;
      const n = numberFrom(digits, rng, between(rng, 1, 3), must);
      // "1 apples" and "floor 0" read badly: a lone 0 or 1 gets a second digit.
      return n === "0" || n === "1" ? numberFrom(digits, rng, 2, must) : n;
    });
  });
}

function keyUnitPhrases(ctx: Ctx): string[] {
  if (ctx.meta.stage === "numbers") return numberPhrases(ctx);
  const written = HAND_WRITTEN[ctx.meta.id];
  if (written) return [...written];
  return stagePhrases(ctx.meta.newKeys.join(""));
}

/** A key unit of the letter rows, punctuation, numbers or symbols: the teaching script. */
export function keyUnitSteps(ctx: Ctx): DraftStep[] {
  const keys = ctx.meta.newKeys;
  const letterStage = ["home", "top", "bottom"].includes(ctx.meta.stage);
  const input: KeyLessonInput = {
    unitId: ctx.meta.id,
    newKeys: keys,
    knownBefore: ctx.before,
    // The hand-picked stage lists while letters are being learned; short, common words after that.
    words: letterStage ? stageWords(ctx.allowed) : COMMON_WORDS.slice(0, 300),
    phrases: keyUnitPhrases(ctx),
    warmUp: warmUpItems(ctx),
    rng: ctx.rng,
    layout: ctx.layout,
  };

  const items: Record<string, readonly string[]> = {};
  const digits = ctx.known.filter(isDigit);
  for (const key of keys) {
    if (isDigit(key)) items[key] = numbersWith(key, digits, ctx.rng(`numbers:${key}`), 10);
    else if (KEY_WORDS[key]) items[key] = KEY_WORDS[key];
  }
  input.wordItems = items;

  if (keys.every(isDigit)) {
    input.wordsTitle = "Numbers";
    input.wordsInstruction = "Type these numbers, with a space after each one.";
  } else if (ctx.meta.stage === "symbols") {
    input.wordsTitle = "Symbols in use";
    input.wordsInstruction = "Type these short groups, which show each new symbol the way it is really used.";
  }
  return keyLessonSteps(input);
}

// ---------------------------------------------------------------- reviews

interface ReviewPlan {
  /** The keys under review: the keys of the stage so far. */
  keys: string;
  /** Lines for the text step and the quiz. */
  lines(ctx: Ctx): string[];
  linesTitle: string;
  purpose: "phrases" | "sentences";
  /** Items for the words step, when words containing the keys are not the right thing. */
  words?(ctx: Ctx): string[];
  /** Items for the warm-up, when plain known words are not the right thing. */
  warmUp?(ctx: Ctx): string[];
  /** A drill of its own between the warm-up and the mixed keys, for something the plan's keys do not cover. */
  drill?(ctx: Ctx): Draft<TypeStep>;
  shiftCheck?: boolean;
}

const stageLines = (...added: string[]) => (): string[] => added.flatMap(stagePhrases);

/** Three short groups for each punctuation mark of the capitals stage. */
function punctuationWords(ctx: Ctx): string[] {
  const rng = ctx.rng("words");
  return rng.shuffle([..."?:'\"-!"].flatMap((key) => sample(KEY_WORDS[key], rng, 3)));
}

/** Names and common words, for warming up once capitals are known. */
function namesAndWords(ctx: Ctx): string[] {
  const rng = ctx.rng("warmup");
  const names = sample(Object.values(CAPITAL_WORDS).flat(), rng, 5);
  return rng.shuffle([...names, ...lessonWords(COMMON_WORDS.slice(0, 200), ctx.allowed, [], rng, 6)]);
}

/** Sentences for the punctuation review: the ones written for its three key units come first. */
function punctuationSentences(ctx: Ctx): string[] {
  const written = ["caps-question-colon", "caps-apostrophe-quote", "caps-hyphen-exclamation"].flatMap((id) => HAND_WRITTEN[id]);
  const marked = sentencesFor(ctx.allowed).filter((line) => /[?!']/.test(line));
  return [...written, ...marked];
}

const REVIEWS: Readonly<Record<string, ReviewPlan>> = {
  "home-review": { keys: "fjdksla;", lines: stageLines("a;"), linesTitle: "Phrases", purpose: "phrases" },
  "top-review-1": { keys: "eiru", lines: stageLines("ei", "ru"), linesTitle: "Phrases", purpose: "phrases" },
  "top-review-2": { keys: "eirutywo", lines: stageLines("ty", "wo"), linesTitle: "Phrases", purpose: "phrases" },
  "bottom-review": { keys: "nbmv", lines: stageLines("nb", "mv"), linesTitle: "Phrases", purpose: "phrases" },
  "caps-review": {
    keys: "?:'\"-!",
    lines: punctuationSentences,
    linesTitle: "Sentences",
    purpose: "sentences",
    words: punctuationWords,
    warmUp: namesAndWords,
    drill: everyCapital,
    shiftCheck: true,
  },
};

const PLACE_INSTRUCTION = "The labels are hidden: click where each key lives.";
const FINGER_INSTRUCTION = "Pick the finger that presses each key.";

function reviewSteps(ctx: Ctx, plan: ReviewPlan): DraftStep[] {
  const keys = [...plan.keys];
  const others = ctx.known.filter((k) => !keys.includes(k) && !isUpper(k));
  const pool = wordsFor(ctx.allowed);
  // Keys with real words to their name; a letter with none yet (J on the home row) is left to the other drills.
  const simple = keys.filter((k) => SIMPLE_MARKS.includes(k) || (isLower(k) && pool.filter((w) => w.includes(k)).length >= 3));

  const lines = shuffled(ctx, "lines", plan.lines(ctx).filter((line) => fits(line, ctx.allowed)));
  const half = Math.ceil(lines.length / 2);
  const shift = plan.shiftCheck ? { shiftCheck: true } : {};
  const practice = takeChars(lines.slice(0, half), 110);
  const test = takeChars(lines.slice(half), 140);
  const asLines = plan.purpose === "phrases";

  return [
    typeStep({
      title: "Warm-up",
      instruction: "Type these words you already know, with the keyboard picture hidden.",
      purpose: "warmup",
      items: plan.warmUp?.(ctx) ?? takeChars(randomKnownWords(ctx, "warmup", 24, pool), 46),
      focus: keys,
      ...shift,
    }),
    ...(plan.drill ? [plan.drill(ctx)] : []),
    typeStep({
      title: "Mixed keys",
      instruction: "Type each key as it appears, with a space after it: the keys under review come up most often.",
      purpose: "mixed",
      items: mixedKeys(keys, others, ctx.rng("mixed"), 30, others.length > 0 ? 0.6 : 1),
      focus: keys,
    }),
    typeStep({
      title: "Words",
      instruction: "Type these words, which all use the keys under review, with a space after each one.",
      purpose: "words",
      items: plan.words?.(ctx) ?? lessonWords(pool, ctx.allowed, simple, ctx.rng("words"), 16),
      focus: keys,
      ...shift,
    }),
    typeStep({
      title: plan.linesTitle,
      instruction: asLines ? LINES_INSTRUCTION : "Type these sentences at a steady pace, and use Backspace to fix any slip.",
      purpose: plan.purpose,
      tokens: asLines ? lineTokens(practice) : toTokens(practice),
      focus: keys,
      ...shift,
    }),
    place("Find the keys", PLACE_INSTRUCTION, keys),
    finger("Pick the fingers", FINGER_INSTRUCTION, keys),
    asLines ? linesQuiz(test, { focus: keys, ...shift }) : quiz(test, { focus: keys, ...shift }),
  ];
}

/** Stage 3's pangram unit: a review of the whole alphabet in sentences that use every letter. */
function pangramSteps(ctx: Ctx): DraftStep[] {
  const keys = [..."nbmvc,x.z/"];
  const others = ctx.known.filter((k) => !keys.includes(k));
  const pangrams = shuffled(ctx, "pangrams", pangramsFor(ctx.allowed));
  const pool = wordsFor(ctx.allowed);
  // Words with the letters that turn up least: the ones most easily forgotten.
  const rare = [..."zxqjvkb"];

  return [
    read(
      "Every letter in one sentence",
      "Read what a pangram is, then carry on.",
      p("A pangram is a sentence that uses every letter of the alphabet. Typing one is a quick tour of the whole keyboard."),
      p("You now know all 26 letters. The sentences in this unit check that none of them has slipped away."),
      tip("Capital letters come in the next stage, so these sentences are written in small letters for now."),
    ),
    typeStep({
      title: "Warm-up",
      instruction: "Type these words you already know, with the keyboard picture hidden.",
      purpose: "warmup",
      items: takeChars(randomKnownWords(ctx, "warmup", 24, pool), 46),
      focus: keys,
    }),
    typeStep({
      title: "The alphabet in order",
      instruction: "Type the alphabet from a to z, with a space after each letter.",
      purpose: "drill",
      items: LOWER_LETTERS,
      focus: LOWER_LETTERS,
    }),
    typeStep({
      title: "Mixed keys",
      instruction: "Type each key as it appears, with a space after it: the bottom row comes up most often.",
      purpose: "mixed",
      items: mixedKeys(keys, others, ctx.rng("mixed"), 30, 0.6),
      focus: keys,
    }),
    typeStep({
      title: "Rare letters",
      instruction: "Type these words, which use the letters that turn up least often.",
      purpose: "words",
      items: lessonWords(pool, ctx.allowed, rare, ctx.rng("words"), 14),
      focus: rare,
    }),
    typeStep({
      title: "Pangrams",
      instruction: "Type these sentences at a steady pace: each one uses every letter of the alphabet.",
      purpose: "sentences",
      items: pangrams.slice(0, 2),
      focus: keys,
    }),
    place("Find the keys", PLACE_INSTRUCTION, keys),
    finger("Pick the fingers", FINGER_INSTRUCTION, keys),
    quiz(pangrams.slice(2, 4), { focus: keys }),
  ];
}

// ------------------------------------------------------------ checkpoints

interface CheckpointPlan {
  /** One sentence on what this checkpoint covers. */
  about: string;
  /** Keys for the place round and the finger round. */
  roundKeys: string[];
  text: Token[];
  textTitle: string;
  textInstruction: string;
  textPurpose?: "text" | "code";
  test: Token[];
  testInstruction?: string;
  seconds: number;
  shiftCheck?: boolean;
  focus?: readonly string[];
}

function checkpointIntro(ctx: Ctx, plan: CheckpointPlan): Draft<ReadStep> {
  const speed = ctx.meta.speedGoal !== null;
  const blocks: Block[] = [
    p(plan.about),
    list(
      "Find each key on a blank keyboard, then pick its finger.",
      "Type a longer text with no hints.",
      `Type for ${MINUTES[plan.seconds]} against the clock.`,
    ),
    tip(
      speed
        ? "Accuracy comes first, and speed counts as well. You can take a checkpoint as often as you like."
        : "Only accuracy counts here: speed is not judged yet. You can take a checkpoint as often as you like.",
    ),
  ];
  return read("Before you start", "Read what this checkpoint asks of you.", ...blocks);
}

function checkpointSteps(ctx: Ctx, plan: CheckpointPlan): DraftStep[] {
  const shift = plan.shiftCheck ? { shiftCheck: true } : {};
  const focus = plan.focus ?? [];
  return [
    checkpointIntro(ctx, plan),
    place("Find the keys", PLACE_INSTRUCTION, plan.roundKeys),
    finger("Pick the fingers", FINGER_INSTRUCTION, plan.roundKeys),
    typeStep({
      title: plan.textTitle,
      instruction: plan.textInstruction,
      purpose: plan.textPurpose ?? "text",
      tokens: plan.text,
      hint: "hidden",
      scored: true,
      focus,
      ...shift,
    }),
    typeStep({
      title: TEST_TITLES[plan.seconds],
      instruction:
        plan.testInstruction ?? `Type for ${MINUTES[plan.seconds]}: keep a steady pace until the time runs out.`,
      purpose: "test",
      tokens: plan.test,
      scored: true,
      seconds: plan.seconds,
      focus,
      ...shift,
    }),
  ];
}

/**
 * Keys for a checkpoint's place and finger rounds: the keys of the stage and a
 * sample of earlier ones, `total` in all, in random order. Capitals are left
 * out, since a capital lives on the key of its small letter.
 */
function roundKeys(ctx: Ctx, stageKeys: readonly string[], total: number): string[] {
  const rng = ctx.rng("round");
  const stage = stageKeys.filter((k) => !isUpper(k));
  const others = ctx.known.filter((k) => !stage.includes(k) && !isUpper(k));
  return rng.shuffle([...stage, ...sample(others, rng, Math.max(0, total - stage.length))]);
}

const TEXT_INSTRUCTION = "Type this text with no hints, and use Backspace to fix any slip: it counts towards your stars.";
const LINES_TEXT_INSTRUCTION = "Type each line with no hints, pressing Enter at the end of it: this part counts towards your stars.";
const LINES_TEST_INSTRUCTION = "Type for one minute, pressing Enter at the end of each line, until the time runs out.";

/** Two parts cut from one shuffled pool: about `textChars` for the scored text, the rest for the timed test. */
function splitLines(ctx: Ctx, pool: readonly string[], textChars: number, seconds: number): { text: string[]; test: string[] } {
  const lines = shuffled(ctx, "checkpoint", unique(pool));
  const text = takeChars(lines, textChars);
  const rest = lines.slice(text.length);
  return { text, test: takeChars(rest.length >= 4 ? rest : lines, seconds * TEST_CHARS_PER_SECOND) };
}

function letterCheckpoint(ctx: Ctx, about: string, opening: readonly string[] = []): DraftStep[] {
  const { text, test } = splitLines(ctx, phrasesFor(ctx.allowed), 240, 60);
  return checkpointSteps(ctx, {
    about,
    roundKeys: ctx.rng("round").shuffle(ctx.known),
    text: lineTokens([...opening, ...text]),
    textTitle: "Longer text",
    textInstruction: LINES_TEXT_INSTRUCTION,
    test: lineTokens(test),
    testInstruction: LINES_TEST_INSTRUCTION,
    seconds: 60,
    focus: ctx.known.slice(-10),
  });
}

function sentenceCheckpoint(ctx: Ctx, about: string, seconds: number, stageKeys: readonly string[], total: number): DraftStep[] {
  const rng = ctx.rng("checkpoint");
  const paragraph = rng.pick(paragraphsFor(ctx.allowed));
  const sentences = rng.shuffle(sentencesFor(ctx.allowed));
  return checkpointSteps(ctx, {
    about,
    roundKeys: roundKeys(ctx, stageKeys, total),
    text: toTokens([paragraph]),
    textTitle: "A whole paragraph",
    textInstruction: TEXT_INSTRUCTION,
    test: toTokens(takeChars(sentences, seconds * TEST_CHARS_PER_SECOND)),
    seconds,
    shiftCheck: true,
  });
}

function numbersCheckpoint(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("checkpoint");
  const sentences = rng.shuffle(HAND_WRITTEN["numbers-dates-prices-times"]);
  const text = takeChars(sentences, 260);
  // The test mixes the remaining sentences with dates, times and plain numbers.
  const loose = [...dates(rng, 8), ...times(rng, 10), ...plainNumbers(rng, 14), ...phoneLike(rng, 6)];
  const test = rng.shuffle([...sentences.slice(text.length), ...sentences.slice(0, text.length), ...loose]);
  return checkpointSteps(ctx, {
    about: "This checkpoint covers the ten digits of the number row, in numbers the way they appear in real life.",
    roundKeys: roundKeys(ctx, DIGITS, 18),
    text: toTokens(text),
    textTitle: "Numbers in sentences",
    textInstruction: TEXT_INSTRUCTION,
    test: lineTokens(takeChars(test, 60 * TEST_CHARS_PER_SECOND)),
    testInstruction: LINES_TEST_INSTRUCTION,
    seconds: 60,
    focus: DIGITS,
  });
}

function symbolLines(ctx: Ctx): string[] {
  return SYMBOL_LINE_UNITS.flatMap((id) => HAND_WRITTEN[id]).filter((line) => fits(line, ctx.allowed));
}

function symbolsCheckpoint(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("checkpoint");
  const symbols = ctx.known.filter((k) => !isLower(k) && !isUpper(k) && !isDigit(k)).slice(-22);
  const lines = rng.shuffle(symbolLines(ctx));
  const text = takeChars(lines, 280);
  const test = rng.shuffle([...lines.slice(text.length), ...emails(rng, 6), ...urls(rng, 5), ...mathExpressions(rng, 10)]);
  return checkpointSteps(ctx, {
    // A UK keyboard has £ and ¬ as well, which the course does not teach.
    about: `This checkpoint covers every symbol ${ctx.layout.id === "qwerty-uk" ? "of the course" : "on the keyboard"}, in the places they are really used.`,
    roundKeys: rng.shuffle(symbols),
    text: lineTokens(text),
    textTitle: "Symbols in use",
    textInstruction: LINES_TEXT_INSTRUCTION,
    test: lineTokens(takeChars(test, 60 * TEST_CHARS_PER_SECOND)),
    testInstruction: LINES_TEST_INSTRUCTION,
    seconds: 60,
    focus: symbols,
  });
}

function codeCheckpoint(ctx: Ctx): DraftStep[] {
  const { html, css, javascript, python } = CODE;
  const symbols = ctx.known.filter((k) => !isLower(k) && !isUpper(k) && !isDigit(k));
  const test = [
    html.snippets[4],
    css.snippets[5],
    javascript.snippets[7],
    python.snippets[6],
    css.snippets[6],
    javascript.snippets[8],
    html.snippets[5],
    python.snippets[7],
  ];
  return checkpointSteps(ctx, {
    about: "This checkpoint is real code in four languages: HTML, CSS, JavaScript and Python.",
    roundKeys: sample(symbols, ctx.rng("round"), 16),
    text: codeTokens(javascript.snippets[6], python.snippets[5]),
    textTitle: "Two snippets",
    textInstruction: "Type this code with no hints, pressing Enter at the end of each line: it counts towards your stars.",
    textPurpose: "code",
    test: codeTokens(...test),
    testInstruction: "Type code for one minute, pressing Enter at the end of each line, until the time runs out.",
    seconds: 60,
  });
}

function finalExam(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("checkpoint");
  const paragraph = rng.pick(paragraphsFor(ctx.allowed));
  const sentences = rng.shuffle(sentencesFor(ctx.allowed));
  const numbers = rng.shuffle(HAND_WRITTEN["numbers-dates-prices-times"]);
  // Two ordinary sentences, then one with numbers, and round again.
  const mixed: string[] = [];
  for (let i = 0; i < numbers.length; i++) mixed.push(sentences[2 * i], sentences[2 * i + 1], numbers[i]);
  const everything = ctx.known.filter((k) => !isUpper(k));

  const steps = checkpointSteps(ctx, {
    about: "This is the final exam: three minutes of mixed text with capitals, punctuation and numbers.",
    roundKeys: sample(everything, ctx.rng("round"), 24),
    text: toTokens([paragraph]),
    textTitle: "A whole paragraph",
    textInstruction: TEXT_INSTRUCTION,
    test: toTokens(takeChars(mixed, 180 * TEST_CHARS_PER_SECOND)),
    seconds: 180,
    shiftCheck: true,
  });
  const intro = steps[0] as Draft<ReadStep>;
  intro.blocks.push(p("Pass it and your certificate is ready to print, with your speed and accuracy on it."));
  return steps;
}

// --------------------------------------------------------------- capitals

const ALL_CAPITALS: readonly string[] = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/**
 * How often each capital comes up in one drill of single capitals in its Shift
 * unit, and in "Every capital letter" afterwards.
 *
 * A Shift unit brings 11 or 15 capitals at once, and sentences hardly ever
 * start with Q, U or X, so text alone leaves most capitals far short of the 30
 * unhinted presses the Fluency light is judged on. Three drills of seven in
 * the Shift unit and two rounds of three later in the stage, all typed without
 * the keyboard picture, fill that window for every capital by the end of the
 * stage (`fluency.test.ts` plays the course to check it).
 */
const CAPITAL_TURNS = 7;
const EVERY_CAPITAL_TURNS = 3;

/** Single capitals in random order, each one `turns` times. */
function capitalsAlone(ctx: Ctx, label: string, caps: readonly string[], turns: number): string[] {
  return mixedKeys(caps, [], ctx.rng(label), caps.length * turns);
}

/** All 26 capitals in no set order, so the Shift key changes sides as it does in real text. */
function everyCapital(ctx: Ctx): Draft<TypeStep> {
  return typeStep({
    title: "Every capital letter",
    instruction:
      "Type each capital letter as it comes up, with a space after it: left Shift for a letter of your right hand, right Shift for a letter of your left hand.",
    purpose: "drill",
    items: capitalsAlone(ctx, "every-capital", ALL_CAPITALS, EVERY_CAPITAL_TURNS),
    focus: ALL_CAPITALS,
    shiftCheck: true,
  });
}

function shiftSteps(ctx: Ctx, side: "left" | "right"): DraftStep[] {
  const caps = ctx.meta.newKeys;
  const hand = side === "left" ? "right" : "left";
  const shiftCode = side === "left" ? "ShiftLeft" : "ShiftRight";
  const homeCode = side === "left" ? "KeyA" : "Semicolon";
  const homeName = side === "left" ? "A" : ";";
  const pinky: Finger = `${side}-pinky`;
  const letterCodes = caps.map((ch) => locate(LAYOUT, ch)?.key.code ?? "");
  const hold = `holding the ${side} Shift for every capital letter`;

  const rng = ctx.rng("names");
  // Two names for every capital, so none is left to chance.
  const names = rng.shuffle(caps.flatMap((ch) => sample(CAPITAL_WORDS[ch], rng, 2))).filter((word) => fits(word, ctx.allowed));
  const lines = shuffled(ctx, "lines", HAND_WRITTEN[ctx.meta.id]);
  const alone = (title: string, instruction: string, label: string) =>
    typeStep({
      title,
      instruction,
      purpose: "hintsOff",
      items: capitalsAlone(ctx, label, caps, CAPITAL_TURNS),
      focus: caps,
      shiftCheck: true,
    });

  return [
    read(
      "One hand holds, the other presses",
      "Read how your two hands share the work of a capital letter.",
      p("A capital letter takes two keys at once: Shift and the letter. The rule is simple: the opposite hand holds Shift."),
      p(`This unit is about the capitals your ${hand} hand types: ${listOf(caps)}. For every one of them, your ${side} pinky holds the ${side} Shift.`),
      keyboard([shiftCode, ...letterCodes], `The ${side} Shift, and the letters it is used with.`),
      tip("Never hold Shift and press the letter with the same hand. That twists your wrist and pulls your fingers off the home row."),
    ),
    read(
      "Three small moves",
      "Read the three moves that make a capital letter.",
      list(
        `Hold: reach for the ${side} Shift with your ${side} pinky and keep it down.`,
        `Press: tap the letter with your ${hand} hand.`,
        `Let go: release Shift and bring your pinky back to ${homeName}.`,
      ),
      hands([pinky], `The ${side} pinky holds Shift.`),
      p(how(shiftCode, ctx.layout)),
    ),
    press(
      `Find the ${side} Shift`,
      `Reach for the ${side} Shift with your ${side} pinky, press it, and come back to ${homeName} each time.`,
      [shiftCode, homeCode, shiftCode, homeCode, shiftCode, homeCode],
    ),
    typeStep({
      title: "Small and capital",
      instruction: `Type each group, ${hold} and letting go for the small ones.`,
      purpose: "drill",
      items: shiftedPairs(
        caps.map((ch) => [ch.toLowerCase(), ch] as const),
        ctx.rng("pairs"),
        caps.length * 2,
      ),
      hint: "full",
      focus: caps,
      shiftCheck: true,
    }),
    alone(
      "Capitals on their own",
      `The keyboard picture is hidden now. Type each capital letter as it comes up, with a space after it: hold the ${side} Shift, press the letter, let go.`,
      "alone",
    ),
    typeStep({
      title: "Names and places",
      instruction: `Type these names, ${hold}.`,
      purpose: "words",
      items: names,
      focus: caps,
      shiftCheck: true,
    }),
    alone(
      "Capitals once more",
      `Type each capital letter by feel again, with a space after it, and let go of the ${side} Shift after every letter.`,
      "again",
    ),
    typeStep({
      title: "Sentences",
      instruction: `Type these sentences, ${hold}.`,
      purpose: "sentences",
      items: takeChars(lines.slice(0, 7), 120),
      focus: caps,
      shiftCheck: true,
    }),
    alone(
      "Capitals, one last round",
      `One more round with your eyes on the screen: type each capital letter with a space after it, holding the ${side} Shift each time.`,
      "last",
    ),
    quiz(takeChars(lines.slice(7), 150), { focus: caps, shiftCheck: true }),
  ];
}

function capitalsInSentences(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("names");
  const rightHand = [..."JKLHIUYOPNM"];
  const leftHand = [..."FDSAGERTWQBVCXZ"];
  // One name for a right-hand capital, then one for a left-hand capital, so Shift changes sides every word.
  // Every capital has its turn; the right hand has fewer, so four of its capitals come round twice.
  const switching: string[] = [];
  const rights = rng.shuffle(rightHand);
  const lefts = rng.shuffle(leftHand);
  for (let i = 0; i < lefts.length; i++) {
    switching.push(rng.pick(CAPITAL_WORDS[rights[i % rights.length]]), rng.pick(CAPITAL_WORDS[lefts[i]]));
  }
  const sentences = shuffled(ctx, "sentences", sentencesFor(ctx.allowed));

  return [
    read(
      "When to use a capital",
      "Read where capital letters belong.",
      list(
        "The first word of a sentence.",
        "The names of people and places: Sam, London.",
        "The word I.",
        "Days and months: Monday, June.",
      ),
      p("From here on you switch Shift keys as you go: left Shift for a letter of the right hand, right Shift for a letter of the left hand."),
      tip("If the wrong Shift key creeps in, slow down. The habit is worth more than the speed."),
    ),
    everyCapital(ctx),
    typeStep({
      title: "Switching sides",
      instruction: "Type these names, using the Shift key of the opposite hand each time.",
      purpose: "drill",
      items: switching,
      shiftCheck: true,
    }),
    typeStep({
      title: "Days and months",
      instruction: "Type the days of the week and the months of the year, each with a capital letter.",
      purpose: "words",
      items: DAYS_AND_MONTHS,
      shiftCheck: true,
    }),
    typeStep({
      title: "Sentences",
      instruction: "Type these sentences, with a capital letter at the start of each one.",
      purpose: "sentences",
      items: takeChars(sentences, 120),
      shiftCheck: true,
    }),
    typeStep({
      title: "More sentences",
      instruction: "Type these sentences at a steady pace, and use Backspace to fix any slip.",
      purpose: "sentences",
      items: takeChars(sentences.slice(6), 120),
      shiftCheck: true,
    }),
    quiz(takeChars(sentences.slice(12), 150), { shiftCheck: true }),
  ];
}

// ---------------------------------------------------------------- fluency

/** A step of whole words from the Fluency stage on: mistakes are shown and typing carries on. */
function wordRun(title: string, instruction: string, items: readonly string[], purpose: "words" | "drill" = "words"): Draft<TypeStep> {
  return typeStep({ title, instruction, purpose, items, onError: "continue" });
}

/** `count` random words from one slice of the common-word list. */
function slice(ctx: Ctx, label: string, from: number, to: number, count: number): string[] {
  return lessonWords(COMMON_WORDS.slice(from, to), ctx.allowed, [], ctx.rng(label), count);
}

const WORDS_INSTRUCTION = "Type these words, with a space after each one, and think of each word as one movement.";

function top100(ctx: Ctx): DraftStep[] {
  return [
    read(
      "A hundred words do half the work",
      "Read why the commonest words come first.",
      p("About half of everything written in English is made of the same hundred words: the, of, and, to, in, and so on."),
      p("When your fingers know these words as whole movements, half of your typing becomes easy."),
      tip("Think of each word as one move, not as a row of separate letters."),
    ),
    wordRun("The first twenty-five", WORDS_INSTRUCTION, slice(ctx, "a", 0, 25, 30)),
    wordRun("Words 26 to 60", WORDS_INSTRUCTION, slice(ctx, "b", 25, 60, 30)),
    wordRun("Words 61 to 100", WORDS_INSTRUCTION, slice(ctx, "c", 60, 100, 30)),
    wordRun("All hundred, mixed", "Type these words from the whole top hundred at an even pace.", slice(ctx, "d", 0, 100, 40)),
    quiz(slice(ctx, "quiz", 0, 100, 50)),
  ];
}

function bigrams(ctx: Ctx): DraftStep[] {
  const drill = (from: number, label: string) =>
    groupDrill(BIGRAMS.slice(from, from + 10), ctx.rng(label), { repeat: 2, pool: COMMON_WORDS, wordsPerGroup: 2 });
  const instruction = "Type each pair twice, then the two words that contain it.";
  const top = BIGRAMS.slice(0, 30);
  const rich = COMMON_WORDS.filter((w) => w.length >= 4 && top.filter((b) => w.includes(b)).length >= 2);
  return [
    read(
      "Pairs of letters",
      "Read how common pairs of letters speed you up.",
      p("Fast typists do not type letter by letter. Their fingers know common pairs, such as th, he and in, as single quick moves."),
      p("Each group below takes one pair: first on its own, twice, then inside two real words."),
      tip("Keep the two letters of a pair close together in time, like one beat."),
    ),
    wordRun("Pairs 1 to 10", instruction, drill(0, "a"), "drill"),
    wordRun("Pairs 11 to 20", instruction, drill(10, "b"), "drill"),
    wordRun("Pairs 21 to 30", instruction, drill(20, "c"), "drill"),
    wordRun("Words full of pairs", "Type these words, which are built from the pairs you have just practised.", sample(rich, ctx.rng("rich"), 30)),
    quiz(sample(rich, ctx.rng("quiz"), 30)),
  ];
}

/** Three words for each ending, from the common-word list. */
function endingWords(ctx: Ctx, endings: readonly string[], label: string): string[] {
  const rng = ctx.rng(label);
  return endings.flatMap((ending) =>
    sample(COMMON_WORDS.filter((w) => w.length >= ending.length + 2 && w.endsWith(ending)), rng, 3),
  );
}

function trigramsAndEndings(ctx: Ctx): DraftStep[] {
  const drill = (from: number, label: string) =>
    groupDrill(TRIGRAMS.slice(from, from + 10), ctx.rng(label), { repeat: 2, pool: COMMON_WORDS, wordsPerGroup: 2 });
  const instruction = "Type each group of three letters twice, then the two words that contain it.";
  const first = ENDINGS.slice(0, 8);
  const second = ENDINGS.slice(8, 16);
  return [
    read(
      "Threes and endings",
      "Read why groups of three letters and word endings are worth practising.",
      p("Some groups of three letters turn up everywhere: the, and, ing, ion. So do endings such as -ed, -ing and -tion."),
      p("Practise them as single moves and thousands of words get easier at once."),
    ),
    wordRun("Threes 1 to 10", instruction, drill(0, "a"), "drill"),
    wordRun("Threes 11 to 20", instruction, drill(10, "b"), "drill"),
    wordRun("Endings", `Type these words and feel how each one ends: ${first.map((e) => `-${e}`).join(", ")}.`, endingWords(ctx, first, "c")),
    wordRun("More endings", `Type these words and feel how each one ends: ${second.map((e) => `-${e}`).join(", ")}.`, endingWords(ctx, second, "d")),
    quiz(ctx.rng("quiz").shuffle([...endingWords(ctx, first, "quiz-a"), ...endingWords(ctx, second, "quiz-b")]).slice(0, 30)),
  ];
}

function top500(ctx: Ctx): DraftStep[] {
  return [
    read(
      "Five hundred words",
      "Read what the next four hundred words add.",
      p("You know the top hundred. The next four hundred are a little longer and a little rarer, and together they cover most everyday writing."),
      tip("When a word feels awkward, type it slowly once more in your head before your fingers move."),
    ),
    wordRun("Words 101 to 200", WORDS_INSTRUCTION, slice(ctx, "a", 100, 200, 28)),
    wordRun("Words 201 to 350", WORDS_INSTRUCTION, slice(ctx, "b", 200, 350, 28)),
    wordRun("Words 351 to 500", WORDS_INSTRUCTION, slice(ctx, "c", 350, 500, 28)),
    wordRun("All five hundred, mixed", "Type these words from the whole top five hundred at an even pace.", slice(ctx, "d", 0, 500, 32)),
    quiz(slice(ctx, "quiz", 0, 500, 40)),
  ];
}

function oneHand(ctx: Ctx): DraftStep[] {
  const byHand = oneHandWords(MORE_WORDS, LEFT_LETTERS, RIGHT_LETTERS);
  const longEnough = (words: readonly string[]) => words.filter((w) => w.length >= 3);
  const left = sample(longEnough(byHand.left).slice(0, 150), ctx.rng("left"), 28);
  const right = sample(longEnough(byHand.right).slice(0, 150), ctx.rng("right"), 28);
  const alternating = sample(longEnough(byHand.alternating).slice(0, 150), ctx.rng("alt"), 28);
  const mixed = (label: string, each: number) => {
    const rng = ctx.rng(label);
    return rng.shuffle([...sample(left, rng, each), ...sample(right, rng, each), ...sample(alternating, rng, each)]);
  };
  return [
    read(
      "One hand, or both in turn",
      "Read why some words feel slow and others feel quick.",
      p("Some words are typed by one hand alone, such as were and only. They feel slow, because one hand has to do every letter in a row."),
      p("Other words pass from hand to hand, such as they and also. Those feel quick. The aim is the same even pace through both kinds."),
      tip("Let the hand that is not typing stay relaxed on the home row."),
    ),
    wordRun("Left hand only", "Type these words, which your left hand types alone, at a slow and even pace.", left),
    wordRun("Right hand only", "Type these words, which your right hand types alone, at a slow and even pace.", right),
    wordRun("Hand to hand", "Type these words, in which every letter changes hands.", alternating),
    wordRun("All three, mixed", "Type these words at one even pace, whichever hand they favour.", mixed("mixed", 12)),
    quiz(mixed("quiz", 14)),
  ];
}

function doublesAndTricky(ctx: Ctx): DraftStep[] {
  const tricky = shuffled(ctx, "tricky", TRICKY_WORDS);
  const rng = ctx.rng("quiz");
  return [
    read(
      "Doubles and tricky words",
      "Read how to handle doubled letters and awkward words.",
      p("A doubled letter is two taps of the same finger. Lift the finger a little between them and keep the beat: do not rush the second tap."),
      p("Tricky words are the ones people often misspell. Typing each one slowly and correctly a few times makes it stick."),
    ),
    wordRun("Double letters", "Type these words, giving each doubled letter two clear, even taps.", sample(DOUBLES.slice(0, 80), ctx.rng("a"), 30)),
    wordRun("More double letters", "Type these longer words, giving each doubled letter two clear, even taps.", sample(DOUBLES.slice(80), ctx.rng("b"), 26)),
    wordRun("Tricky words", "Type these words slowly and correctly: they are often misspelled.", tricky.slice(0, 22)),
    wordRun("More tricky words", "Type these words slowly and correctly, looking at each one before you start it.", tricky.slice(22, 44)),
    quiz(rng.shuffle([...sample(DOUBLES, rng, 16), ...tricky.slice(44, 58)])),
  ];
}

function rhythm(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("rhythm");
  const four = sample(COMMON_WORDS.slice(0, 400).filter((w) => w.length === 4), rng, 28);
  const short = sample(COMMON_WORDS.slice(0, 300).filter((w) => w.length <= 3), rng, 12);
  const long = sample(COMMON_WORDS.slice(0, 600).filter((w) => w.length >= 7), rng, 12);
  const shortLong = short.slice(0, long.length).flatMap((w, i) => [w, long[i]]);
  const sentences = shuffled(ctx, "sentences", sentencesFor(ctx.allowed));
  return [
    read(
      "A steady beat",
      "Read what good rhythm sounds like.",
      p("Good typing sounds even, like slow rain. Every key gets the same time, easy letters and hard letters alike."),
      list(
        "Pick a pace you can hold without stopping.",
        "Do not sprint through easy words and stall on hard ones.",
        "Speed comes from fewer pauses, not from faster fingers.",
      ),
    ),
    wordRun("An even beat", "Type these four-letter words like a slow drum: every key the same time apart.", four, "drill"),
    wordRun("Short, long, short", "Type these words at the same beat, whether the word is short or long.", shortLong, "drill"),
    read(
      "Read ahead",
      "Read how your eyes can stay a word ahead of your fingers.",
      p("While your fingers type one word, let your eyes move on to the next. Then your fingers never have to wait."),
      tip("Start small: look one word ahead. Two words ahead comes with practice."),
    ),
    typeStep({
      title: "One word ahead",
      instruction: "Type these sentences, looking at the next word while your fingers finish this one.",
      purpose: "sentences",
      items: takeChars(sentences, 160),
    }),
    typeStep({
      title: "Keep the beat",
      instruction: "Type these sentences at one steady pace from the first word to the last.",
      purpose: "sentences",
      items: takeChars(sentences.slice(8), 160),
    }),
    quiz(takeChars(sentences.slice(16), 200)),
  ];
}

// --------------------------------------------- numbers and symbols in use

function datesPricesTimes(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("numbers");
  const prices = Array.from({ length: 12 }, () => `${between(rng, 1, 99)}.${rng.pick(["99", "50", "00", "25", "75", "95"])}`);
  const sentences = shuffled(ctx, "sentences", HAND_WRITTEN[ctx.meta.id]);
  const number = (title: string, instruction: string, items: readonly string[]) =>
    typeStep({ title, instruction, purpose: "drill", items, focus: DIGITS, onError: "continue" });
  return [
    read(
      "Numbers in real life",
      "Read the shapes that numbers take in everyday writing.",
      list(
        "Dates: 12/05/2024 or 3 March 1998.",
        "Times: 7:45 or 18:30.",
        "Prices and other decimals: 4.99 or 12.50.",
        "Phone numbers: 555-0142.",
      ),
      p("Keep your hands on the home row and reach up for each digit. Come back down after every number."),
    ),
    number("Plain numbers", "Type these numbers, with a space after each one.", plainNumbers(rng, 14)),
    typeStep({
      title: "Dates",
      instruction: "Type these dates, one to a line, pressing Enter after each: some use slashes and some spell out the month.",
      purpose: "drill",
      tokens: lineTokens(dates(rng, 6)),
      focus: DIGITS,
      onError: "continue",
    }),
    number("Times", "Type these times, with a colon between the hours and the minutes.", times(rng, 12)),
    number("Prices", "Type these prices, with a point before the last two digits.", prices),
    number("Phone numbers", "Type these phone numbers, with a hyphen in the middle of each one.", phoneLike(rng, 7)),
    typeStep({
      title: "Numbers in sentences",
      instruction: "Type these sentences, reaching up for each number and coming straight back down.",
      purpose: "sentences",
      items: takeChars(sentences, 150),
      focus: DIGITS,
    }),
    linesQuiz([...takeChars(sentences.slice(8), 110), ...dates(rng, 2), times(rng, 2).join(" "), prices.slice(0, 2).join(" ")], {
      focus: DIGITS,
    }),
  ];
}

function emailsUrlsMaths(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("symbols");
  const lines = shuffled(ctx, "lines", symbolLines(ctx));
  const step = (title: string, instruction: string, items: readonly string[]) =>
    typeStep({ title, instruction, purpose: "drill", items, onError: "continue" });
  return [
    read(
      "Symbols at work",
      "Read where symbols turn up in everyday typing.",
      list(
        "Email addresses: quiet.river@example.org",
        "Web addresses: https://example.com/notes",
        "Sums: (3 + 4) * 2 = 14",
      ),
      p("The addresses here are made up, on names kept for examples, so they belong to nobody."),
      tip("Type an address in small steps: the name, the symbol, then the next part."),
    ),
    step("Email addresses", "Type these email addresses, with a space after each one.", emails(rng, 4)),
    step("Web addresses", "Type these web addresses, with a space after each one.", urls(rng, 4)),
    typeStep({
      title: "Sums",
      instruction: "Type these sums, one to a line, with a space on each side of every sign and Enter at the end.",
      purpose: "drill",
      tokens: lineTokens(mathExpressions(rng, 7)),
      onError: "continue",
    }),
    typeStep({
      title: "Symbols in sentences",
      instruction: "Type each line, which uses symbols the way they really appear, and press Enter at the end of it.",
      purpose: "sentences",
      tokens: lineTokens(takeChars(lines, 130)),
    }),
    linesQuiz([...emails(rng, 2), ...urls(rng, 1), ...mathExpressions(rng, 3), ...takeChars(lines.slice(10), 60)]),
  ];
}

// ------------------------------------------------------------------- code

const ENTER_NOTE = "pressing Enter at the end of each line";

function codeStep(language: string, snippet: CodeSnippet): Draft<TypeStep> {
  return typeStep({
    title: `${language}: ${snippet.title}`.slice(0, 48),
    instruction: `Type this ${language}, ${ENTER_NOTE}.`,
    purpose: "code",
    tokens: codeTokens(snippet),
  });
}

const codeQuiz = (...snippets: CodeSnippet[]): Draft<TypeStep> =>
  typeStep({
    title: "Quiz",
    instruction: `Type this code with no hints, ${ENTER_NOTE}: it counts towards your stars.`,
    purpose: "quiz",
    tokens: codeTokens(...snippets),
    scored: true,
  });

const INDENT_TIP = "The spaces at the start of a line are filled in for you. Press Enter at the end of each line and carry on.";

function operatorsAndNaming(ctx: Ctx): DraftStep[] {
  const operators = OPERATORS.flatMap((group) => group.split(" "));
  const half = Math.ceil(operators.length / 2);
  const step = (title: string, instruction: string, items: readonly string[]) =>
    typeStep({ title, instruction, purpose: "drill", items, onError: "continue" });
  const rng = ctx.rng("quiz");
  // Eight names in each of the five styles (the list holds twelve of each).
  const style = (n: number) => NAMING.slice(n * 12, n * 12 + 8);
  const names = [0, 1, 2, 3, 4].flatMap(style);
  return [
    read(
      "The small change of code",
      "Read what operators and naming styles are.",
      p("Code is full of short groups of symbols, such as => and !==. Programmers type them hundreds of times a day."),
      p("Names in code cannot contain spaces, so words are joined in one of five styles:"),
      list(
        "camelCase: userName",
        "PascalCase: UserProfile",
        "snake_case: user_name",
        "SCREAMING_SNAKE_CASE: MAX_RETRIES",
        "kebab-case: font-size",
      ),
    ),
    step("Operators: comparing and sums", "Type these groups of symbols, with a space after each group.", operators.slice(0, half)),
    step("Operators: brackets and more", "Type these groups of symbols, with a space after each group.", operators.slice(half)),
    step("camelCase and PascalCase", "Type these names, using Shift for each capital letter inside them.", [...style(0), ...style(1)]),
    step("Underscores and hyphens", "Type these names, which join their words with an underscore or a hyphen.", [...style(2), ...style(3), ...style(4)]),
    quiz(rng.shuffle([...sample(operators, rng, 12), ...sample(names, rng, 10)])),
  ];
}

function htmlAndCss(): DraftStep[] {
  const { html, css } = CODE;
  return [
    read(
      "Tags and rules",
      "Read how HTML and CSS look on the page.",
      p("HTML wraps text in tags written with angle brackets, such as <p> and </p>. CSS sets styles inside curly brackets, one rule to a line."),
      tip(INDENT_TIP),
    ),
    codeStep("HTML", html.snippets[0]),
    codeStep("HTML", html.snippets[2]),
    codeStep("CSS", css.snippets[0]),
    codeStep("CSS", css.snippets[3]),
    codeQuiz(html.snippets[1], css.snippets[1]),
  ];
}

function javascript(): DraftStep[] {
  const { snippets } = CODE.javascript;
  return [
    read(
      "Brackets, arrows and semicolons",
      "Read what to expect in JavaScript.",
      p("JavaScript leans on round and curly brackets, the arrow =>, and a semicolon at the end of most lines."),
      tip(INDENT_TIP),
    ),
    codeStep("JavaScript", snippets[0]),
    codeStep("JavaScript", snippets[1]),
    codeStep("JavaScript", snippets[3]),
    codeStep("JavaScript", snippets[5]),
    codeQuiz(snippets[2], snippets[4]),
  ];
}

function python(): DraftStep[] {
  const { snippets } = CODE.python;
  return [
    read(
      "Colons and indents",
      "Read what to expect in Python.",
      p("Python marks its blocks with a colon and an indent of four spaces. Names use underscores: running_total, to_int."),
      tip(INDENT_TIP),
    ),
    codeStep("Python", snippets[0]),
    codeStep("Python", snippets[1]),
    codeStep("Python", snippets[2]),
    codeStep("Python", snippets[4]),
    codeQuiz(snippets[3]),
  ];
}

// ---------------------------------------------------------------- mastery

function zeroMistakes(ctx: Ctx): DraftStep[] {
  const sentences = shuffled(ctx, "sentences", sentencesFor(ctx.allowed));
  const clean = (title: string, instruction: string, items: readonly string[]) =>
    typeStep({ title, instruction, purpose: "drill", items, onError: "stopWord" });
  return [
    read(
      "Clean before fast",
      "Read how the zero-mistake drills work.",
      p("Speed that is built on mistakes does not last. In these drills a word must be right before you can leave it."),
      list(
        "Go slower than feels natural.",
        "If you slip, fix the word calmly and carry on.",
        "Aim for a whole line with nothing to fix.",
      ),
    ),
    clean("Clean line: short words", "Type these words with no mistakes: each word must be right before you can move on.", slice(ctx, "a", 0, 200, 30)),
    clean(
      "Clean line: longer words",
      "Type these longer words with no mistakes, slowing down as much as you need.",
      sample(COMMON_WORDS.filter((w) => w.length >= 7), ctx.rng("b"), 22),
    ),
    clean("Clean line: tricky words", "Type these tricky words with no mistakes, one careful word at a time.", sample(TRICKY_WORDS, ctx.rng("c"), 18)),
    clean("Clean sentences", "Type these sentences with no mistakes: capitals and punctuation count too.", takeChars(sentences, 180)),
    quiz(takeChars(sentences.slice(8), 220)),
  ];
}

function speedBursts(ctx: Ctx): DraftStep[] {
  const burst = (n: number, from: number, to: number) =>
    wordRun(`Burst ${n}`, "Type these few words as fast as you can, then rest your hands for a moment.", takeChars(slice(ctx, `burst-${n}`, from, to, 40), 46), "drill");
  return [
    read(
      "Short sprints",
      "Read how a speed burst works.",
      p("A burst is a handful of easy words typed as fast as you can. It shows your fingers a speed they have not reached yet."),
      list(
        "Take a breath before each burst.",
        "Type it flat out. A few mistakes are fine here.",
        "Rest your hands for a moment, then go again.",
      ),
    ),
    burst(1, 0, 100),
    burst(2, 0, 100),
    burst(3, 0, 200),
    burst(4, 0, 200),
    burst(5, 100, 400),
    quiz(slice(ctx, "quiz", 0, 300, 30), { title: "Back to steady", instruction: "Now settle again: type these words at a steady, accurate pace, because this part counts towards your stars." }),
  ];
}

function top1000(ctx: Ctx): DraftStep[] {
  return [
    read(
      "A thousand words",
      "Read what the top thousand words give you.",
      p("The thousand most common words make up about three quarters of ordinary writing. Know them well and most sentences hold no surprises."),
      tip("Notice which words make you hesitate. Those are the ones worth a second go."),
    ),
    wordRun("Words 1 to 250", WORDS_INSTRUCTION, slice(ctx, "a", 0, 250, 28)),
    wordRun("Words 251 to 500", WORDS_INSTRUCTION, slice(ctx, "b", 250, 500, 28)),
    wordRun("Words 501 to 750", WORDS_INSTRUCTION, slice(ctx, "c", 500, 750, 28)),
    wordRun("Words 751 to 1000", WORDS_INSTRUCTION, slice(ctx, "d", 750, COMMON_WORDS.length, 28)),
    wordRun("All thousand, mixed", "Type these words from the whole top thousand at an even pace.", slice(ctx, "e", 0, COMMON_WORDS.length, 32)),
    quiz(slice(ctx, "quiz", 0, COMMON_WORDS.length, 45)),
  ];
}

function endurance(ctx: Ctx): DraftStep[] {
  const rng = ctx.rng("endurance");
  const paragraphs = rng.shuffle(paragraphsFor(ctx.allowed));
  const sentences = rng.shuffle(sentencesFor(ctx.allowed));
  return [
    read(
      "Five steady minutes",
      "Read how to pace yourself over five minutes.",
      p("Five minutes is a long time to type without a break. The aim is a pace you can hold from the first word to the last."),
      list(
        "Start a little slower than your best speed.",
        "Keep your shoulders loose and your wrists floating.",
        "Breathe. If you tense up, slow down for a line.",
      ),
    ),
    typeStep({
      title: "Warm-up",
      instruction: "Type these sentences gently to warm up your hands, with the keyboard picture hidden.",
      purpose: "warmup",
      items: takeChars(sentences, 180),
      onError: "continue",
    }),
    typeStep({
      title: "Five minutes",
      instruction: "Type for five minutes at a pace you can hold: it counts towards your stars.",
      purpose: "text",
      items: takeChars(paragraphs, 300 * TEST_CHARS_PER_SECOND),
      hint: "hidden",
      scored: true,
      seconds: 300,
    }),
    read(
      "Shake it out",
      "Rest your hands before you do anything else.",
      p("Lift your hands, shake them out and roll your shoulders. Five minutes of steady typing is real work."),
      tip("If your hands or wrists ache, stop for today. Tomorrow's session will be better for it."),
    ),
  ];
}

// --------------------------------------------------------------- dispatch

type Recipe = (ctx: Ctx) => DraftStep[];

const RECIPES: Readonly<Record<string, Recipe>> = {
  "home-checkpoint": (ctx) =>
    letterCheckpoint(ctx, "This checkpoint covers the whole home row: the eight home keys, and G and H between them."),
  "top-checkpoint": (ctx) => letterCheckpoint(ctx, "This checkpoint covers the home row and the top row: twenty keys in all."),
  "bottom-pangrams": pangramSteps,
  "bottom-checkpoint": (ctx) =>
    letterCheckpoint(
      ctx,
      "This checkpoint covers all 26 letters, with the semicolon, comma, full stop and slash.",
      shuffled(ctx, "pangrams", pangramsFor(ctx.allowed)).slice(0, 2),
    ),
  "caps-left-shift": (ctx) => shiftSteps(ctx, "left"),
  "caps-right-shift": (ctx) => shiftSteps(ctx, "right"),
  "caps-sentences": capitalsInSentences,
  "caps-checkpoint": (ctx) =>
    sentenceCheckpoint(ctx, "This checkpoint is a whole paragraph of real writing, with capitals and punctuation.", 60, [..."?:'\"-!"], 18),
  "fluency-top-100": top100,
  "fluency-bigrams": bigrams,
  "fluency-trigrams-endings": trigramsAndEndings,
  "fluency-top-500": top500,
  "fluency-one-hand": oneHand,
  "fluency-doubles-tricky": doublesAndTricky,
  "fluency-rhythm": rhythm,
  "fluency-checkpoint": (ctx) =>
    sentenceCheckpoint(ctx, "This checkpoint measures your speed for the first time, over two minutes of real sentences.", 120, [], 20),
  "numbers-dates-prices-times": datesPricesTimes,
  "numbers-checkpoint": numbersCheckpoint,
  "symbols-emails-urls-maths": emailsUrlsMaths,
  "symbols-checkpoint": symbolsCheckpoint,
  "code-operators-naming": operatorsAndNaming,
  "code-html-css": htmlAndCss,
  "code-javascript": javascript,
  "code-python": python,
  "code-checkpoint": codeCheckpoint,
  "mastery-zero-mistakes": zeroMistakes,
  "mastery-speed-bursts": speedBursts,
  "mastery-top-1000": top1000,
  "mastery-endurance": endurance,
  "mastery-final-exam": finalExam,
};

/**
 * The steps of any unit this file knows how to build, without ids: key units
 * outside the number pad, reviews, checkpoints and skill units. `null` for the
 * units built elsewhere (stage 0, editing keys, number pad).
 */
export function recipeSteps(ctx: Ctx): DraftStep[] | null {
  const { id, kind, stage } = ctx.meta;
  if (kind === "keys" && stage !== "numpad") return keyUnitSteps(ctx);
  const review = REVIEWS[id];
  if (review) return reviewSteps(ctx, review);
  return RECIPES[id]?.(ctx) ?? null;
}
