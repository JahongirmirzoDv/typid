/**
 * The words and groupings of the mastery map: which characters a key shows,
 * what each of its three lights says, which keys still need attention and
 * where to go to light them. Pure functions of saved knowledge, so every
 * sentence a learner can read here is checked by a test.
 */
import { UNIT_LIST } from "@/content/curriculum";
import { fingerFor, fingerLabel, instructionFor, locate } from "@/content/keyboard";
import { PRINTABLE, type KeyDef, type Layout } from "@/content/types";
import {
  FINGER_DAYS,
  FLUENCY_DAYS,
  FLUENCY_ON_PERCENT,
  FLUENCY_WINDOW,
  PLACE_DAYS,
  PLACE_MAX_MS,
  isLearned,
  summarize,
  type KeyKnowledge,
  type MasterySummary,
} from "@/engine/mastery";
import { dayDiff } from "@/engine/motivation";
import { dayKey } from "@/engine/review";

/** Which characters the map shows: unshifted, shifted, or both on every key. */
export type MapView = "lower" | "upper" | "all";

export type LightName = "place" | "finger" | "fluency";

/** The three lights, in the order they are drawn on a key (top to bottom). */
export const LIGHTS: readonly LightName[] = ["place", "finger", "fluency"];

/** How many characters there are to learn: the 94 printable ones. */
export const TOTAL_CHARACTERS = PRINTABLE.length;

/**
 * What a Place or Finger light asks for: "on 3 different days with no miss in
 * between". The days need not follow each other; only a miss starts the count again.
 */
function daysNeeded(n: number): string {
  return `on ${n} different days with no miss in between`;
}

export interface LightInfo {
  /** The light's name on screen. */
  label: string;
  /** One line saying what lights it. */
  legend: string;
  /** The exercise that lights it, and where it lives. */
  exercise: string;
  href: string;
}

export const LIGHT_INFO: Readonly<Record<LightName, LightInfo>> = {
  place: {
    label: "Place",
    legend: `You found the key on a blank keyboard in under ${PLACE_MAX_MS / 1000} seconds, ${daysNeeded(PLACE_DAYS)}.`,
    exercise: "Place the letter",
    href: "/recall/place/",
  },
  finger: {
    label: "Finger",
    legend: `You picked the right finger for the key, ${daysNeeded(FINGER_DAYS)}.`,
    exercise: "Which finger?",
    href: "/recall/finger/",
  },
  fluency: {
    label: "Fluency",
    legend: `${FLUENCY_ON_PERCENT}% of your last ${FLUENCY_WINDOW} presses with no hints were right, on ${FLUENCY_DAYS} days.`,
    exercise: "Smart trainer",
    href: "/trainer/",
  },
};

/** True for one of the 94 characters the map counts. */
export function isCharacter(key: string): boolean {
  return key.length === 1 && PRINTABLE.includes(key);
}

/** "e" -> "E", "E" -> "Capital E", "?" -> "?": what to call a character in a sentence. */
export function charName(ch: string): string {
  if (/^[a-z]$/.test(ch)) return ch.toUpperCase();
  if (/^[A-Z]$/.test(ch)) return `Capital ${ch}`;
  return ch;
}

/** What a key prints in a view: its plain character, its shifted one, or both. */
function printsIn(layout: Layout, key: KeyDef, view: MapView): string[] {
  const pair = key.kind === "char" ? layout.chars[key.code] : undefined;
  if (!pair) return [];
  if (view === "lower") return [pair[0]];
  if (view === "upper") return [pair[1]];
  return [pair[0], pair[1]];
}

/**
 * The characters whose lights a key shows in a view. Keys that print nothing
 * (Shift, Space) show none, and neither do the marks of a UK keyboard that are
 * not in the course.
 */
export function charsOfKey(layout: Layout, key: KeyDef, view: MapView): string[] {
  return printsIn(layout, key, view).filter(isCharacter);
}

/** The character a key prints in a view when the course does not teach it: the pound sign of a UK keyboard. */
export function extraCharOf(layout: Layout, key: KeyDef, view: MapView): string | null {
  return printsIn(layout, key, view).find((ch) => !isCharacter(ch)) ?? null;
}

/** The view a character belongs to: lower for unshifted, upper for shifted. Null when it is not on the map. */
export function viewOfChar(layout: Layout, ch: string): "lower" | "upper" | null {
  if (!isCharacter(ch)) return null;
  const loc = locate(layout, ch);
  if (!loc || loc.key.kind !== "char") return null;
  return loc.shift ? "upper" : "lower";
}

function isLit(k: KeyKnowledge | undefined, light: LightName): boolean {
  return k !== undefined && k[light].lit;
}

/** A light as drawn on a key: off, on, or partly on when only some of the key's characters have it. */
export type LightState = "off" | "part" | "on";

/** How one key of the map is drawn. */
export interface KeyView {
  /** False for a key the learner has not met: it is drawn faint, with no lights. */
  taught: boolean;
  /** True when every character in view has all three lights. */
  learned: boolean;
  lights: Record<LightName, LightState>;
}

export function keyView(
  chars: readonly string[],
  byKey: Readonly<Record<string, KeyKnowledge>>,
  taught: ReadonlySet<string>,
): KeyView {
  const state = (light: LightName): LightState => {
    const lit = chars.filter((ch) => isLit(byKey[ch], light)).length;
    return lit === 0 ? "off" : lit === chars.length ? "on" : "part";
  };
  return {
    taught: chars.some((ch) => taught.has(ch)),
    learned: chars.length > 0 && chars.every((ch) => byKey[ch] !== undefined && isLearned(byKey[ch])),
    lights: { place: state("place"), finger: state("finger"), fluency: state("fluency") },
  };
}

/** The lights across the 94 characters. Special keys (Shift, Enter) are not characters and are left out. */
export function mapSummary(list: readonly KeyKnowledge[]): MasterySummary {
  return summarize(
    list.filter((k) => isCharacter(k.key)),
    TOTAL_CHARACTERS,
  );
}

/** "41 of 94 characters learned". */
export function headline(summary: MasterySummary): string {
  return `${summary.learned} of ${summary.total} characters learned`;
}

function toGo(n: number): string {
  return n === 1 ? "one more to go" : `${n} more to go`;
}

/** The days a light has counted so far: the light's own words for the first day, then "on 3 different days". */
function daysCounted(n: number, oneDay: string): string {
  return n === 1 ? oneDay : `on ${n} different days`;
}

/** A light earned on separate days with no miss in between: Place and Finger. */
function streakWords(
  label: string,
  light: KeyKnowledge["place"] | undefined,
  needed: number,
  today: string,
  words: { none: string; some: string; lit: string; oneDay: string },
): string {
  const streak = light?.streak ?? 0;
  if (light?.lit) return `${label}: lit. ${words.lit} ${daysCounted(Math.max(streak, needed), words.oneDay)}.`;
  if (streak <= 0) return `${label}: ${words.none}`;
  const wait = light?.lastDay === today ? " Come back tomorrow." : "";
  return `${label}: ${words.some} ${daysCounted(streak, words.oneDay)}, ${toGo(Math.max(1, needed - streak))}.${wait}`;
}

function fluencyWords(k: KeyKnowledge | undefined, today: string): string {
  const recent = k?.fluency.recent ?? [];
  const right = recent.filter(Boolean).length;
  // Rounded down, so 94.9% never reads as 95%.
  const percent = recent.length === 0 ? 0 : Math.floor((right * 100) / recent.length);
  const share = `${percent}% of your last ${recent.length} presses were right`;

  if (k?.fluency.lit) return `Fluency: lit. ${share}.`;
  if (recent.length === 0) {
    return `Fluency: no presses without hints yet. It needs ${FLUENCY_ON_PERCENT}% of ${FLUENCY_WINDOW} right, on ${FLUENCY_DAYS} days.`;
  }
  if (recent.length < FLUENCY_WINDOW) return `Fluency: ${recent.length} of ${FLUENCY_WINDOW} presses without hints so far.`;

  const goodDays = k?.fluency.days ?? [];
  const onTarget = right * 100 >= FLUENCY_ON_PERCENT * recent.length;
  if (goodDays.length === 0) {
    return onTarget ? `Fluency: ${share}. Keep it up.` : `Fluency: ${share}. It needs ${FLUENCY_ON_PERCENT}%.`;
  }
  const good = goodDays.length === 1 ? "one good day" : `${goodDays.length} good days`;
  let more = "";
  if (!onTarget) more = ` Now at ${percent}%: it needs ${FLUENCY_ON_PERCENT}%.`;
  else if (goodDays.includes(today)) more = " Come back tomorrow.";
  return `Fluency: ${good}, ${toGo(Math.max(1, FLUENCY_DAYS - goodDays.length))}.${more}`;
}

/**
 * One light of one key in words: "Place: found on 2 different days, one more to go."
 * `today` is the learner's local day ("YYYY-MM-DD"); a light that has already
 * counted today says to come back tomorrow.
 */
export function lightWords(light: LightName, k: KeyKnowledge | undefined, today: string): string {
  if (light === "place") {
    return streakWords("Place", k?.place, PLACE_DAYS, today, {
      none: `not found yet. Find it on a blank keyboard in under ${PLACE_MAX_MS / 1000} seconds, ${daysNeeded(PLACE_DAYS)}.`,
      some: "found",
      lit: "Found",
      oneDay: "1 day",
    });
  }
  if (light === "finger") {
    return streakWords("Finger", k?.finger, FINGER_DAYS, today, {
      none: `not picked yet. Pick the right finger ${daysNeeded(FINGER_DAYS)}.`,
      some: "right",
      lit: "Right",
      oneDay: "on 1 day",
    });
  }
  return fluencyWords(k, today);
}

/**
 * When the key next comes back for review, by calendar day. `dayOf` gives the
 * learner's own day of a moment (`localDay`); left out, days are UTC days.
 */
export function reviewWords(k: KeyKnowledge | undefined, now: number, dayOf: (at: number) => string = (at) => dayKey(at)): string {
  if (!k) return "Review: not started yet.";
  if (k.review.due <= now) return "Review: due now.";
  const days = dayDiff(dayOf(now), dayOf(k.review.due));
  if (!(days > 0)) return "Review: due later today.";
  return days === 1 ? "Review: due tomorrow." : `Review: due in ${days} days.`;
}

/**
 * Every key the learner has met: the course's keys in course order, then any
 * other key with saved knowledge (practised in a recall exercise, say).
 */
export function taughtKeys(knownKeys: readonly string[], list: readonly KeyKnowledge[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const key of [...knownKeys, ...list.map((k) => k.key)]) {
    if (key.trim() === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** A taught character that is not learned yet, and the lights it still lacks. */
export interface AttentionItem {
  key: string;
  missing: LightName[];
}

/** The taught characters still missing a light, in the order given. */
export function needsAttention(
  taught: readonly string[],
  byKey: Readonly<Record<string, KeyKnowledge>>,
): AttentionItem[] {
  const out: AttentionItem[] = [];
  for (const key of taught) {
    if (!isCharacter(key)) continue;
    const missing = LIGHTS.filter((light) => !isLit(byKey[key], light));
    if (missing.length > 0) out.push({ key, missing });
  }
  return out;
}

/** "Place", "Place and Fluency", "Place, Finger and Fluency". */
export function missingWords(missing: readonly LightName[]): string {
  const names = missing.map((light) => LIGHT_INFO[light].label);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The keys missing one light, with the exercise that lights it. */
export interface AttentionGroup {
  light: LightName;
  keys: string[];
  href: string;
  exercise: string;
}

/** Groups keys under each light they lack, in light order. Lights nobody lacks are left out. */
export function groupByLight(items: readonly AttentionItem[]): AttentionGroup[] {
  return LIGHTS.map((light) => ({
    light,
    keys: items.filter((item) => item.missing.includes(light)).map((item) => item.key),
    href: LIGHT_INFO[light].href,
    exercise: LIGHT_INFO[light].exercise,
  })).filter((group) => group.keys.length > 0);
}

/**
 * How many lights were lit on `day` ("YYYY-MM-DD", the learner's local day),
 * across the 94 characters. A light that was already on and only practised
 * again does not count.
 */
export function lightsGainedOn(list: readonly KeyKnowledge[], day: string): number {
  let gained = 0;
  for (const k of list) {
    if (!isCharacter(k.key)) continue;
    // The streak passes its target on the day the light turns on, and only then.
    if (k.place.lit && k.place.lastDay === day && k.place.streak === PLACE_DAYS) gained++;
    if (k.finger.lit && k.finger.lastDay === day && k.finger.streak === FINGER_DAYS) gained++;
    if (k.fluency.lit && k.fluency.days[FLUENCY_DAYS - 1] === day) gained++;
  }
  return gained;
}

/** Everything the map says about one character when its key is selected. */
export interface CharDetails {
  key: string;
  /** "E", "Capital E", "?". */
  name: string;
  /** "left middle finger"; empty when the layout cannot type the character. */
  finger: string;
  /** The reach instruction: "E — left middle finger. Reach up from D, then come back to D." */
  instruction: string;
  taught: boolean;
  learned: boolean;
  lights: { light: LightName; lit: boolean; words: string }[];
  review: string;
  /** For a character not taught yet: the unit that teaches it. */
  unit: { id: string; title: string } | null;
}

export function charDetails(
  layout: Layout,
  ch: string,
  k: KeyKnowledge | undefined,
  ctx: {
    taught: boolean;
    now: number;
    /** The learner's local day, "YYYY-MM-DD". */
    today: string;
    dayOf?: (at: number) => string;
    /** Which index finger the learner uses for 6. */
    sixFinger?: "left" | "right";
  },
): CharDetails {
  // 6 and the ^ above it follow the learner's own finger: the finger named here is the one the sentence names.
  const finger = fingerFor(layout, ch, ctx.sixFinger);
  const unit = ctx.taught ? undefined : UNIT_LIST.find((u) => u.newKeys.includes(ch));
  return {
    key: ch,
    name: charName(ch),
    finger: finger ? fingerLabel(finger) : "",
    instruction: instructionFor(layout, ch, ctx.sixFinger),
    taught: ctx.taught,
    learned: k !== undefined && isLearned(k),
    lights: LIGHTS.map((light) => ({ light, lit: isLit(k, light), words: lightWords(light, k, ctx.today) })),
    review: reviewWords(k, ctx.now, ctx.dayOf),
    unit: unit ? { id: unit.id, title: unit.title } : null,
  };
}
