import { expect as baseExpect, type FileChooser, type Locator, type Page } from "@playwright/test";

/**
 * Helpers shared by the end-to-end specs.
 *
 * They drive the site the way a touch typist would: read what the page asks
 * for, then press the physical key for it. Nothing here imports from `src/`;
 * the small table below is the US QWERTY keyboard as any typist knows it.
 */

/**
 * `expect` with more patience than the default five seconds. The site is
 * quick, but a development server compiles each page the first time it is
 * asked for, and that can take longer when several suites share it.
 */
export const expect = baseExpect.configure({ timeout: 15_000 });

/**
 * Presses a button that opens the file window, and chooses these files. Tries
 * again while the page is not running yet. Both waits stand in one
 * `Promise.all`: a file window that is waited for alone, while the button is
 * still to come, ends the whole test instead of this try.
 */
export async function chooseFiles(page: Page, button: Locator, files: Parameters<FileChooser["setFiles"]>[0]) {
  await baseExpect(async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser", { timeout: 2000 }), button.click({ timeout: 2000 })]);
    await chooser.setFiles(files);
  }).toPass();
}

// ------------------------------------------------------------ the keyboard

type ShiftCode = "ShiftLeft" | "ShiftRight";

export interface KeyInfo {
  /** `KeyboardEvent.code` of the physical key. */
  code: string;
  /** The Shift key a touch typist holds with it (the opposite hand), or null. */
  shift: ShiftCode | null;
  /** The finger that presses it, as the site names fingers: "left index finger", "right pinky". */
  finger: string;
}

const LP = "left pinky";
const LR = "left ring finger";
const LM = "left middle finger";
const LI = "left index finger";
const RI = "right index finger";
const RM = "right middle finger";
const RR = "right ring finger";
const RP = "right pinky";

/** Every character key: its code, what it prints without and with Shift, and its finger. */
const CHAR_KEYS: readonly (readonly [code: string, plain: string, shifted: string, finger: string])[] = [
  ["Backquote", "`", "~", LP],
  ["Digit1", "1", "!", LP],
  ["Digit2", "2", "@", LR],
  ["Digit3", "3", "#", LM],
  ["Digit4", "4", "$", LI],
  ["Digit5", "5", "%", LI],
  ["Digit6", "6", "^", RI],
  ["Digit7", "7", "&", RI],
  ["Digit8", "8", "*", RM],
  ["Digit9", "9", "(", RR],
  ["Digit0", "0", ")", RP],
  ["Minus", "-", "_", RP],
  ["Equal", "=", "+", RP],
  ["KeyQ", "q", "Q", LP],
  ["KeyW", "w", "W", LR],
  ["KeyE", "e", "E", LM],
  ["KeyR", "r", "R", LI],
  ["KeyT", "t", "T", LI],
  ["KeyY", "y", "Y", RI],
  ["KeyU", "u", "U", RI],
  ["KeyI", "i", "I", RM],
  ["KeyO", "o", "O", RR],
  ["KeyP", "p", "P", RP],
  ["BracketLeft", "[", "{", RP],
  ["BracketRight", "]", "}", RP],
  ["Backslash", "\\", "|", RP],
  ["KeyA", "a", "A", LP],
  ["KeyS", "s", "S", LR],
  ["KeyD", "d", "D", LM],
  ["KeyF", "f", "F", LI],
  ["KeyG", "g", "G", LI],
  ["KeyH", "h", "H", RI],
  ["KeyJ", "j", "J", RI],
  ["KeyK", "k", "K", RM],
  ["KeyL", "l", "L", RR],
  ["Semicolon", ";", ":", RP],
  ["Quote", "'", '"', RP],
  ["KeyZ", "z", "Z", LP],
  ["KeyX", "x", "X", LR],
  ["KeyC", "c", "C", LM],
  ["KeyV", "v", "V", LI],
  ["KeyB", "b", "B", LI],
  ["KeyN", "n", "N", RI],
  ["KeyM", "m", "M", RI],
  ["Comma", ",", "<", RM],
  ["Period", ".", ">", RR],
  ["Slash", "/", "?", RP],
];

/** Keys the lessons name instead of printing. */
const NAMED_KEYS: Readonly<Record<string, KeyInfo>> = {
  Space: { code: "Space", shift: null, finger: "right thumb" },
  Enter: { code: "Enter", shift: null, finger: RP },
  Backspace: { code: "Backspace", shift: null, finger: RP },
  Tab: { code: "Tab", shift: null, finger: LP },
  "Caps Lock": { code: "CapsLock", shift: null, finger: LP },
  "Left Shift": { code: "ShiftLeft", shift: null, finger: LP },
  "Right Shift": { code: "ShiftRight", shift: null, finger: RP },
  Esc: { code: "Escape", shift: null, finger: LP },
};

const BY_CHAR = new Map<string, KeyInfo>();
for (const [code, plain, shifted, finger] of CHAR_KEYS) {
  BY_CHAR.set(plain, { code, shift: null, finger });
  // Shift is held by the hand that is not pressing the key.
  BY_CHAR.set(shifted, { code, shift: finger.startsWith("left") ? "ShiftRight" : "ShiftLeft", finger });
}
BY_CHAR.set(" ", NAMED_KEYS.Space);
BY_CHAR.set("\n", NAMED_KEYS.Enter);

/** The key that types a character, or undefined when the US keyboard has none for it. */
export function keyFor(ch: string): KeyInfo | undefined {
  return BY_CHAR.get(ch);
}

/**
 * The key a keycap on the page names: "F", ";", "Space", "Left Shift".
 * A letter keycap shows the capital, and means the letter key on its own.
 */
export function keyNamed(name: string): KeyInfo {
  const named = NAMED_KEYS[name];
  if (named) return named;
  const plain = /^[A-Z]$/.test(name) ? name.toLowerCase() : name;
  const key = BY_CHAR.get(plain);
  if (!key) throw new Error(`The helpers do not know a key called "${name}".`);
  return key.shift ? { ...key, shift: null } : key;
}

const otherShift = (shift: ShiftCode): ShiftCode => (shift === "ShiftLeft" ? "ShiftRight" : "ShiftLeft");

export interface TypeOptions {
  /** Milliseconds to wait after each key. Default 0. */
  delay?: number;
  /** "wrong" holds the Shift key of the same hand, which a Shift lesson should flag. Default "correct". */
  shift?: "correct" | "wrong";
}

/** Presses the physical key (and the right Shift) for one character, as a touch typist would. */
export async function typeChar(page: Page, ch: string, options: TypeOptions = {}): Promise<void> {
  const key = keyFor(ch);
  if (!key) {
    // Not on the US keyboard: hand the character to the page as text.
    await page.keyboard.insertText(ch);
  } else if (key.shift) {
    const shift = options.shift === "wrong" ? otherShift(key.shift) : key.shift;
    await page.keyboard.down(shift);
    await page.keyboard.press(key.code);
    await page.keyboard.up(shift);
  } else {
    await page.keyboard.press(key.code);
  }
  if (options.delay) await page.waitForTimeout(options.delay);
}

/** Types a string one physical key at a time. */
export async function typeString(page: Page, text: string, options: TypeOptions = {}): Promise<void> {
  for (const ch of text) await typeChar(page, ch, options);
}

// ------------------------------------------------------- the typing surface

/** The typing surface on the page (there is at most one at a time). */
export function typingArea(page: Page): Locator {
  return page.locator(".ty");
}

/**
 * The text still to be typed, read from the typing surface: the letters not
 * typed yet, a space after each word, and Enter where the page shows the
 * Enter mark. The last word on the page gets nothing after it. Empty when
 * there is no typing surface, or its text is finished.
 *
 * `maxWords` limits how far ahead to read (a timed test never runs out).
 */
export async function pendingText(page: Page, maxWords = Number.POSITIVE_INFINITY): Promise<string> {
  return page.evaluate((limit) => {
    const host = document.querySelector<HTMLElement>(".ty");
    if (!host || host.dataset.state === "finished") return "";
    const words = [...host.querySelectorAll<HTMLElement>(".ty-word")];
    const lettersOf = (word: HTMLElement) => [...word.children] as HTMLElement[];
    const isMark = (l: Element) => l.classList.contains("ty-mark");
    // A letter not typed yet carries no state class of its own.
    const isPending = (l: Element) => !/ty-(correct|incorrect|extra|mark)/.test(l.className);
    const separator = (word: HTMLElement) => (lettersOf(word).some(isMark) ? "\n" : " ");

    let out = "";
    let taken = 0;
    for (let i = 0; i < words.length && taken < limit; i++) {
      const letters = lettersOf(words[i]);
      const pending = letters.filter(isPending);
      if (pending.length === 0) continue;

      if (taken === 0 && i > 0 && pending.length === letters.filter((l) => !isMark(l)).length) {
        // Nothing of this word is typed. If the caret is not at its start, it is still at the
        // end of the word before, whose space (or Enter) has yet to be pressed.
        const caret = host.querySelector<HTMLElement>(".ty-caret");
        const at = /translate3d\((-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(caret?.style.transform ?? "");
        const atStart =
          at !== null && Math.abs(Number(at[1]) - letters[0].offsetLeft) < 1 && Math.abs(Number(at[2]) - words[i].offsetTop) < 1;
        if (at !== null && !atStart) out += separator(words[i - 1]);
      }

      const last = i === words.length - 1;
      out += pending.map((l) => l.textContent ?? "").join("") + (last ? "" : separator(words[i]));
      taken += 1;
    }
    return out;
  }, maxWords);
}

/** Types everything the typing surface still shows, and returns what was typed. */
export async function typeShownText(page: Page, options: TypeOptions = {}): Promise<string> {
  const area = typingArea(page);
  await expect(area).toBeVisible();
  // The surface takes the keyboard when it appears; make sure, so the first key is not lost.
  await area.locator("textarea").focus();
  const text = await pendingText(page);
  await typeString(page, text, options);
  return text;
}

/**
 * Types whatever the typing surface shows, a few words at a time, until
 * `done` says to stop. For tests that end on a clock instead of at the end of
 * the text.
 */
export async function typeUntil(page: Page, done: () => Promise<boolean>, options: TypeOptions = {}): Promise<void> {
  await typingArea(page).locator("textarea").focus();
  while (!(await done())) {
    const text = await pendingText(page, 3);
    // Nothing to type for a moment: the text has just ended and its result is on the way.
    if (text === "") await page.waitForTimeout(50);
    else await typeString(page, text, options);
  }
}

// ------------------------------------------------------------ lesson steps

/** What the lesson player is asking for right now. */
export type StepState =
  /** The unit is over: its result is on screen. */
  | { kind: "result" }
  /** The step is finished (or is only to be read): "Next" or "Finish" is offered. */
  | { kind: "done" }
  /** Text to type on the typing surface. */
  | { kind: "type" }
  /** "Press F": a key lights up and is to be pressed. */
  | { kind: "press"; key: string }
  /** "Meet F": the new key is to be pressed a few times. */
  | { kind: "meet"; key: string }
  /** "Click where F is", on a keyboard with no letters. `feedback` is set while the answer is shown. */
  | { kind: "place"; key: string; feedback: string }
  /** "Which finger presses F?", on the picture of two hands. */
  | { kind: "finger"; key: string; feedback: string }
  /** Part of a key check went wrong and the page offers another go. */
  | { kind: "missed"; detail: string }
  /** Nothing to do yet: the lesson is still loading, or is between two screens. */
  | { kind: "waiting" };

/** Reads the lesson player's current step from the page. */
export async function readStep(page: Page): Promise<StepState> {
  return page.locator("main").evaluate((main): StepState => {
    const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const buttons = [...main.querySelectorAll("button")];
    const button = (name: string) => buttons.find((b) => text(b) === name && !b.disabled);

    if (main.querySelector("#unit-result")) return { kind: "result" };
    if (button("Next") || button("Finish")) return { kind: "done" };
    if (button("Carry on")) return { kind: "missed", detail: text(main.querySelector("[role='status']")) };

    const surface = main.querySelector<HTMLElement>(".ty");
    if (surface) return surface.dataset.state === "finished" ? { kind: "waiting" } : { kind: "type" };

    // The one line that names a key: "Press F", "Click where F is", "Which finger presses F?".
    const ask = [...main.querySelectorAll("p")].find((p) => p.querySelector("kbd"));
    if (ask) {
      const key = text(ask.querySelector("kbd"));
      const line = text(ask);
      // A line under the question says "Yes, …" or "Not quite. …" while an answer is on show.
      const feedback =
        [...main.querySelectorAll("p[aria-live='polite']")].map(text).find((said) => /^(Yes,|Not quite)/.test(said)) ?? "";
      if (line.startsWith("Click where")) return { kind: "place", key, feedback };
      if (line.startsWith("Which finger")) return { kind: "finger", key, feedback };
      if (line.startsWith("Press")) return { kind: "press", key };
    }

    if (main.querySelector("[role='img'][aria-label$='presses done']")) {
      return { kind: "meet", key: text(main.querySelector("kbd")) };
    }
    return { kind: "waiting" };
  });
}

/** Presses the physical key a keycap names. */
async function pressNamed(page: Page, name: string): Promise<void> {
  await page.keyboard.press(keyNamed(name).code);
}

/**
 * Presses the key a Meet card asks for. A symbol such as ? is made with the
 * Shift key of the other hand, which is what the card teaches and checks; a
 * letter keycap is pressed as it is.
 */
async function pressMet(page: Page, name: string): Promise<void> {
  const symbol = [...name].length === 1 && !/^[A-Za-z]$/.test(name) && keyFor(name)?.shift;
  if (symbol) await typeChar(page, name);
  else await pressNamed(page, name);
}

/**
 * Does the step on screen, whatever kind it is, until the page offers "Next"
 * (or "Finish"), and returns the kinds of things it was asked to do. Typing
 * is read from the page; keys are found on the blank keyboard and fingers on
 * the hands the way a learner who knows the answer would.
 *
 * The daily session's review round is made of the same pieces but ends on its
 * own screen: pass `until` to say when to stop there.
 */
export async function completeStep(page: Page, until?: () => Promise<boolean>): Promise<StepState["kind"][]> {
  const seen: StepState["kind"][] = [];
  const note = (kind: StepState["kind"]) => {
    if (seen[seen.length - 1] !== kind) seen.push(kind);
  };
  const deadline = Date.now() + 90_000;

  for (;;) {
    if (Date.now() > deadline) throw new Error(`The lesson step did not finish. Seen so far: ${seen.join(", ")}`);
    if (until && (await until())) return seen;
    const state = await readStep(page);
    switch (state.kind) {
      case "result":
      case "done":
        return seen;
      case "missed":
        throw new Error(`A key check went wrong: ${state.detail}`);
      case "waiting":
        await page.waitForTimeout(50);
        break;
      case "type":
        note("type");
        await typeShownText(page);
        break;
      case "press":
        note("press");
        await pressNamed(page, state.key);
        break;
      case "meet":
        note("meet");
        await pressMet(page, state.key);
        break;
      case "place":
      case "finger": {
        note(state.kind);
        if (state.feedback !== "") {
          // The answer just given is still on show; the next question follows by itself.
          await page.waitForTimeout(50);
          break;
        }
        const key = keyNamed(state.key);
        if (state.kind === "place") await page.locator(`main button[data-code="${key.code}"]`).click();
        else await page.getByRole("group", { name: "Hands" }).getByRole("button", { name: key.finger, exact: true }).click();
        break;
      }
    }
  }
}

/** Moves on from a finished step with the button in the lesson's footer. */
export async function nextStep(page: Page): Promise<void> {
  await page
    .locator("main")
    .getByRole("button", { name: /^(Next|Finish)$/ })
    .click();
}

/** One step of a unit, as it was played. */
export interface PlayedStep {
  /** The step's heading: "Warm-up", "Meet F", "Key check". */
  title: string;
  /** What it asked for, in order; empty for a step that is only read. */
  asked: StepState["kind"][];
}

/** The heading of the step on screen. */
export function stepTitle(page: Page): Locator {
  return page.locator("main h2").first();
}

/**
 * Plays the unit on screen from its current step to its result, and returns
 * the steps it went through. Pass `until` to stop early, on the first step
 * whose heading matches, before doing anything in it.
 */
export async function completeUnit(page: Page, until?: RegExp): Promise<PlayedStep[]> {
  const steps: PlayedStep[] = [];
  for (;;) {
    // The first step is drawn before the lesson is ready; wait until it can be played.
    while ((await readStep(page)).kind === "waiting") await page.waitForTimeout(50);
    if ((await readStep(page)).kind === "result") return steps;
    const title = ((await stepTitle(page).textContent()) ?? "").trim();
    if (until?.test(title)) return steps;
    const asked = await completeStep(page);
    if ((await readStep(page)).kind === "result") return steps;
    steps.push({ title, asked });
    await nextStep(page);
  }
}

/** The result card at the end of a unit. */
export function unitResult(page: Page): Locator {
  return page.locator("section[aria-labelledby='unit-result']");
}

/** Opens a unit by its slug and plays it through to its result. */
export async function learnUnit(page: Page, slug: string): Promise<PlayedStep[]> {
  await page.goto(`/learn/${slug}/`);
  const steps = await completeUnit(page);
  await expect(unitResult(page).getByRole("heading", { name: "Unit learned" })).toBeVisible();
  return steps;
}

// ------------------------------------------------------------------ pages

/** A unit's card on the course page. */
export function unitCard(page: Page, slug: string): Locator {
  return page.locator(`main a[href="/learn/${slug}/"]`).filter({ has: page.locator("h3") });
}

/** The page's background colour as the browser paints it, e.g. "rgb(34, 37, 42)". */
export async function pageBackground(page: Page): Promise<string> {
  return page.evaluate(() => {
    const seen = (el: Element) => getComputedStyle(el).backgroundColor;
    const body = seen(document.body);
    // A transparent body shows the colour of the root element behind it.
    return body === "rgba(0, 0, 0, 0)" ? seen(document.documentElement) : body;
  });
}

/** The colours the page is painted in right now: its background, its text, and whether the theme is light or dark. */
export async function pageLook(page: Page): Promise<{ background: string; text: string; scheme: string }> {
  return {
    background: await pageBackground(page),
    text: await page.evaluate(() => getComputedStyle(document.body).color),
    scheme: (await page.locator("html").getAttribute("data-scheme")) ?? "",
  };
}

/** The theme cards on the settings page. Each card is painted in its own theme's colours. */
export function themeCards(page: Page): Locator {
  return page.getByRole("radiogroup", { name: "Theme" });
}

/** The background and text colour of a theme, read from its card on the settings page. */
export async function themeColours(page: Page, name: string): Promise<{ background: string; text: string }> {
  return themeCards(page)
    .getByRole("radio", { name })
    .evaluate((card) => {
      const style = getComputedStyle(card);
      return { background: style.backgroundColor, text: style.color };
    });
}

/**
 * One number with its label, as the result screens draw them ("wpm" over "62").
 * Only the label elements are looked at, so a typed word that happens to be
 * "time" or "score" is not taken for a label.
 */
export function stat(scope: Page | Locator, label: string): Locator {
  const exactly = new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`);
  return scope.locator("dt, div").filter({ hasText: exactly }).locator("xpath=following-sibling::*[1]");
}
