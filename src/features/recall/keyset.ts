/**
 * Which keys a recall round is about, and small lookups the exercises share.
 *
 * A recall key is a physical character key, named by its unshifted character
 * ("e", ";", "4"): that is also the name its knowledge is stored under.
 */
import { charsForFinger, fingerLabel, keyName, locate, reachFor } from "@/content/keyboard";
import { SIX_KEY_ALTERNATE_FINGER, rowKeys } from "@/content/keys";
import { FINGERS, type Finger, type Layout, type Row } from "@/content/types";

/** About how many questions a round asks. */
export const ROUND_SIZE = 20;

/** A round over a few keys goes over them this many times instead. */
const PASSES_FOR_FEW_KEYS = 3;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

/** Which index finger types the 6 key (a setting). */
export type SixFinger = "left" | "right";

function isLetter(key: string): boolean {
  return key.length === 1 && key >= "a" && key <= "z";
}

/** The 26 letters, a to z. */
export function allLetters(layout: Layout): string[] {
  return ALPHABET.split("").filter((ch) => locate(layout, ch) !== null);
}

/**
 * The recall key a character lives on: "E" gives "e", "?" gives "/".
 * `null` for space, Enter and anything the layout cannot type.
 */
export function baseKey(layout: Layout, ch: string): string | null {
  const loc = locate(layout, ch);
  if (!loc || loc.key.kind !== "char") return null;
  return layout.chars[loc.key.code][0];
}

/** The `KeyboardEvent.code` of the key a character lives on, or `null`. */
export function codeOf(layout: Layout, ch: string): string | null {
  const loc = locate(layout, ch);
  return loc && loc.key.kind === "char" ? loc.key.code : null;
}

/**
 * The characters a learner has been taught, as recall keys: one per physical
 * key, letters first, each group in the order it was taught.
 */
export function taughtKeys(layout: Layout, taught: readonly string[]): string[] {
  const seen = new Set<string>();
  const letters: string[] = [];
  const others: string[] = [];
  for (const ch of taught) {
    const key = baseKey(layout, ch);
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    (isLetter(key) ? letters : others).push(key);
  }
  return [...letters, ...others];
}

/**
 * The keys a round uses: the taught keys, or every letter when "All keys" is
 * on or nothing has been taught yet (a visitor who skipped the course).
 *
 * `lettersOnly` drops the taught digits and punctuation: Fill the keyboard is
 * about the 26 letters, however many keys the course has taught.
 */
export function chooseKeys(
  layout: Layout,
  taught: readonly string[],
  allKeys: boolean,
  lettersOnly = false,
): { keys: string[]; source: "taught" | "letters" } {
  const own = allKeys ? [] : taughtKeys(layout, taught).filter((key) => !lettersOnly || isLetter(key));
  if (own.length === 0) return { keys: allLetters(layout), source: "letters" };
  return { keys: own, source: "taught" };
}

/** How many questions to ask about `keyCount` keys: about 20, fewer for a handful of keys. */
export function roundSize(keyCount: number): number {
  if (keyCount <= 0) return 0;
  return Math.min(ROUND_SIZE, keyCount * PASSES_FOR_FEW_KEYS);
}

/**
 * The rows of the blank keyboard to draw for a set of keys: the three letter
 * rows and the space-bar row, plus the number row when a key lives there.
 */
export function rowsFor(layout: Layout, keys: readonly string[]): Row[] {
  const needsNumbers = keys.some((key) => locate(layout, key)?.key.row === "number");
  const rows: Row[] = ["top", "home", "bottom", "modifier"];
  return needsNumbers ? ["number", ...rows] : rows;
}

/** The eight fingers that press character keys, left to right: the number keys 1 to 8 choose them. */
export const QUIZ_FINGERS: readonly Finger[] = FINGERS.filter((f) => !f.endsWith("-thumb"));

/** The number key (1 to 8) that chooses a finger in the finger quiz; `null` for a thumb. */
export function fingerNumber(finger: Finger): number | null {
  const i = QUIZ_FINGERS.indexOf(finger);
  return i < 0 ? null : i + 1;
}

/** A finger's name starting with a capital: "Left middle finger", "Right pinky". */
export function fingerTitle(finger: Finger): string {
  const label = fingerLabel(finger);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** The finger that presses a key, following the learner's choice for the 6 key. */
export function fingerOf(layout: Layout, key: string, six: SixFinger = "right"): Finger | null {
  const loc = locate(layout, key);
  if (!loc) return null;
  if (six === "left" && loc.key.code === "Digit6") return SIX_KEY_ALTERNATE_FINGER;
  return loc.key.finger;
}

/** The keys in play that a finger owns, in keyboard order (top row first, left to right). */
export function keysOfFinger(layout: Layout, finger: Finger, keys: readonly string[], six: SixFinger = "right"): string[] {
  const inPlay = new Set(keys);
  // `charsForFinger` lists the default fingering; the 6 key may belong to the other index finger.
  const candidates = new Set([...charsForFinger(layout, finger), layout.chars.Digit6[0]]);
  const owned = [...candidates].filter((ch) => inPlay.has(ch) && fingerOf(layout, ch, six) === finger);
  return keyboardOrder(layout, owned);
}

const ROW_RANK: Readonly<Record<Row, number>> = { function: 0, number: 1, top: 2, home: 3, bottom: 4, modifier: 5 };

function keyboardOrder(layout: Layout, keys: readonly string[]): string[] {
  const place = (ch: string): number => {
    const key = locate(layout, ch)?.key;
    return key ? ROW_RANK[key.row] * 100 + key.x : 0;
  };
  return [...keys].sort((a, b) => place(a) - place(b));
}

/** What to call a recall key in the interface, as printed on the keycap: "E", ";", "4". */
export function keyLabel(layout: Layout, key: string): string {
  const code = codeOf(layout, key);
  return code ? keyName(layout, code) : key;
}

/** Where a key is from its home key, as a sentence: "E is up from D.", "F is a home key." */
export function whereIs(layout: Layout, key: string): string {
  const reach = reachFor(layout, key);
  if (!reach.text) return "";
  return reach.isHome ? `${keyLabel(layout, key)} is a home key.` : `${keyLabel(layout, key)} is ${reach.text}.`;
}

/** Which finger presses a key, as a sentence: "The left middle finger presses E." */
export function whoPresses(layout: Layout, key: string, six: SixFinger = "right"): string {
  const finger = fingerOf(layout, key, six);
  return finger ? `The ${fingerLabel(finger)} presses ${keyLabel(layout, key)}.` : "";
}

/**
 * Where a key sits in a keyboard picture that draws `rows`, without naming it:
 * "row 2, position 5". Rows count from the top and positions from the left,
 * the way the blank keyboard names its keys for a screen reader.
 */
export function placeInWords(layout: Layout, key: string, rows: readonly Row[]): string {
  const def = locate(layout, key)?.key;
  if (!def) return "";
  const row = rows.indexOf(def.row);
  const position = rowKeys(def.row).findIndex((k) => k.code === def.code);
  if (row < 0 || position < 0) return "";
  return `row ${row + 1}, position ${position + 1}`;
}
