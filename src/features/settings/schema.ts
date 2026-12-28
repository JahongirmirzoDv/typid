/**
 * Every row of the settings page: its name, its one line of explanation and,
 * for plain on/off, either-or and slider settings, what the control offers.
 * The page draws its rows from this list, the search box filters it, and the
 * command palette builds its toggles and choices from it, so a setting is
 * named in one place only.
 */
import { LAYOUT_IDS, LAYOUTS } from "@/content/layouts";
import { matchRank } from "@/features/palette/match";
import type { Settings } from "@/store/settings";

export type SectionId =
  | "appearance"
  | "sound"
  | "behaviour"
  | "display"
  | "keyboard"
  | "goals"
  | "practice"
  | "data"
  | "reset";

export interface SectionDef {
  id: SectionId;
  title: string;
}

/** The page's sections, in order. */
export const SECTIONS: readonly SectionDef[] = [
  { id: "appearance", title: "Appearance" },
  { id: "sound", title: "Sound" },
  { id: "behaviour", title: "Typing behaviour" },
  { id: "display", title: "While typing" },
  { id: "keyboard", title: "Keyboard" },
  { id: "goals", title: "Goals" },
  { id: "practice", title: "Practice" },
  { id: "data", title: "Your data" },
  { id: "reset", title: "Reset" },
];

type KeysOf<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings];

/** Settings that are on or off. */
export type ToggleKey = KeysOf<boolean>;
/** Settings with a short list of named choices. Theme and font have pickers of their own. */
export type ChoiceKey = Exclude<KeysOf<string>, "theme" | "font">;
/** Settings that are a number on a slider. */
export type RangeKey = KeysOf<number>;

export interface ChoiceOption<V extends string = string> {
  value: V;
  label: string;
  /** One line saying what this choice does. */
  hint?: string;
}

interface RowBase {
  section: SectionId;
  label: string;
  /** One line of explanation. */
  hint: string;
  /** Other words the search should find this row by. */
  keywords?: string;
  /** What the command palette calls it, when the label alone would not make sense there. */
  command?: string;
}

export interface ToggleRow extends RowBase {
  kind: "toggle";
  id: ToggleKey;
}

export interface ChoiceRow extends RowBase {
  kind: "choice";
  id: ChoiceKey;
  options: readonly ChoiceOption[];
}

export interface RangeRow extends RowBase {
  kind: "range";
  id: RangeKey;
  min: number;
  max: number;
  step: number;
}

/** A row whose control is built by hand: the theme grid, the backup tools. */
export interface CustomRow extends RowBase {
  kind: "custom";
  id: string;
}

export type SettingRow = ToggleRow | ChoiceRow | RangeRow | CustomRow;

function toggle(id: ToggleKey, section: SectionId, label: string, hint: string, more: Partial<RowBase> = {}): ToggleRow {
  return { kind: "toggle", id, section, label, hint, ...more };
}

/** Checks each option against the setting's own type, then stores it loosely. */
function choice<K extends ChoiceKey>(
  id: K,
  section: SectionId,
  label: string,
  hint: string,
  options: readonly ChoiceOption<Settings[K]>[],
  more: Partial<RowBase> = {},
): ChoiceRow {
  return { kind: "choice", id, section, label, hint, options, ...more };
}

function range(id: RangeKey, section: SectionId, label: string, hint: string, min: number, max: number, step: number, more: Partial<RowBase> = {}): RangeRow {
  return { kind: "range", id, section, label, hint, min, max, step, ...more };
}

function custom(id: string, section: SectionId, label: string, hint: string, more: Partial<RowBase> = {}): CustomRow {
  return { kind: "custom", id, section, label, hint, ...more };
}

const ON_ERROR: readonly ChoiceOption<Settings["onError"]>[] = [
  { value: "continue", label: "Keep going", hint: "The wrong letter is marked and you carry on." },
  { value: "stopLetter", label: "Stop on the letter", hint: "You stay on a letter until you press the right key." },
  { value: "stopWord", label: "Stop on the word", hint: "You cannot leave a word until every letter in it is right." },
];

export const ROWS: readonly SettingRow[] = [
  // ------------------------------------------------------------ appearance
  custom("theme", "appearance", "Theme", "Point at a theme to try it. Click to keep it.", {
    keywords: "colour color colours dark light palette",
  }),
  custom("customTheme", "appearance", "Your own theme", "Change any colour. Your theme is saved as Custom.", {
    keywords: "custom editor colour color contrast make",
  }),
  custom("font", "appearance", "Typing font", "The letters you type are shown in this font.", {
    keywords: "typeface monospace letters",
  }),
  range("fontSize", "appearance", "Text size", "How big the text you type is.", 1, 3, 0.05, {
    keywords: "font size bigger smaller large small zoom",
  }),
  choice("caret", "appearance", "Caret style", "The marker that shows where you are in the text.", [
    { value: "line", label: "Line" },
    { value: "block", label: "Block" },
    { value: "outline", label: "Outline" },
    { value: "underline", label: "Underline" },
  ], { keywords: "cursor" }),
  choice("smoothCaret", "appearance", "Smooth caret", "The caret glides to the next letter instead of jumping.", [
    { value: "off", label: "Off" },
    { value: "slow", label: "Slow" },
    { value: "medium", label: "Medium" },
    { value: "fast", label: "Fast" },
  ], { keywords: "cursor animation glide" }),
  choice("motion", "appearance", "Motion", "Reduce stops things from sliding and fading.", [
    { value: "auto", label: "Follow system", hint: "Uses the motion setting of your computer." },
    { value: "reduce", label: "Reduce", hint: "Keeps the page still." },
  ], { keywords: "animation animations reduced" }),

  // ----------------------------------------------------------------- sound
  choice("sound", "sound", "Key sound", "A sound each time you press a key.", [
    { value: "off", label: "Off" },
    { value: "click", label: "Click" },
    { value: "soft", label: "Soft" },
    { value: "typewriter", label: "Typewriter" },
  ], { keywords: "audio click noise" }),
  range("volume", "sound", "Volume", "How loud the key sounds are.", 0, 1, 0.05, { keywords: "loud quiet audio" }),
  toggle("errorSound", "sound", "Error sound", "A low beep when you press the wrong key.", { keywords: "mistake beep audio" }),
  toggle("voice", "sound", "Read instructions aloud", "When you meet a new key, the lesson says how to reach it as well as showing it.", {
    keywords: "voice speech speak listen audio",
  }),

  // ------------------------------------------------------------- behaviour
  choice("onError", "behaviour", "On a mistake", "What happens when you press a wrong key in tests and practice.", ON_ERROR, {
    keywords: "error wrong stop",
  }),
  choice("backspace", "behaviour", "Backspace", "How far back you can go to fix a mistake.", [
    { value: "free", label: "Anywhere", hint: "Go back as far as you like." },
    { value: "currentWord", label: "This word only", hint: "Fix the word you are on. Finished words stay as they are." },
    { value: "off", label: "Off", hint: "No going back. Keep moving forward." },
  ], { keywords: "delete correct fix" }),
  choice("difficulty", "behaviour", "Difficulty", "How strict a test is about mistakes.", [
    { value: "normal", label: "Normal", hint: "Mistakes never end a test." },
    { value: "expert", label: "Expert", hint: "The test ends if you finish a word with a mistake in it." },
    { value: "master", label: "Master", hint: "The test ends on the first wrong key." },
  ], { keywords: "hard strict fail" }),
  toggle("blind", "behaviour", "Blind mode", "Mistakes are not marked while you type. You see them at the end.", {
    keywords: "hide errors mistakes",
  }),
  choice("lessonOnError", "behaviour", "On a mistake in lessons", "The same choice, for the lessons of the course.", ON_ERROR, {
    keywords: "error wrong stop course",
  }),

  // --------------------------------------------------------------- display
  toggle("liveWpm", "display", "Live speed", "Show your speed while you type.", { keywords: "wpm words per minute" }),
  toggle("liveAccuracy", "display", "Live accuracy", "Show your accuracy while you type.", { keywords: "percent acc" }),
  toggle("focusMode", "display", "Focus mode", "The menu and everything else step back while you type.", {
    keywords: "hide fade distraction",
  }),
  choice("testKeyboard", "display", "Keyboard in tests", "Draw a keyboard under the test text.", [
    { value: "off", label: "Off" },
    { value: "on", label: "On" },
    { value: "next", label: "Next key", hint: "Lights up the key to press next." },
  ], { keywords: "on-screen onscreen screen keys" }),
  toggle("showHands", "display", "Show hands", "Draw two hands in lessons to show which finger to use.", {
    keywords: "fingers",
  }),

  // -------------------------------------------------------------- keyboard
  choice(
    "layout",
    "keyboard",
    "Layout",
    "The layout you want to learn and type in. On an Apple UK keyboard, choose QWERTY.",
    LAYOUT_IDS.map((id) => ({ value: id, label: LAYOUTS[id].name })),
    { keywords: "british english united kingdom gb", command: "Keyboard layout" },
  ),
  toggle(
    "emulateLayout",
    "keyboard",
    "My computer is set to QWERTY",
    "Turn on to type in the layout above without changing your computer. Typid swaps the letters.",
    { keywords: "emulate emulation layout", command: "Emulate the layout on a QWERTY computer" },
  ),
  choice("shape", "keyboard", "Shape", "ANSI has a wide Enter key. ISO has a tall Enter and one more key by left Shift.", [
    { value: "ansi", label: "ANSI" },
    { value: "iso", label: "ISO" },
  ], { keywords: "enter american european", command: "Keyboard shape" }),
  choice("legends", "keyboard", "Key labels", "The names on keys like Option and Command, or Alt and Windows.", [
    { value: "auto", label: "Auto", hint: "Matches the computer you are on." },
    { value: "mac", label: "Mac" },
    { value: "pc", label: "PC" },
  ], { keywords: "legends apple windows command option alt" }),
  choice("sixFinger", "keyboard", "Finger for 6", "Which index finger presses the 6 key.", [
    { value: "right", label: "Right index" },
    { value: "left", label: "Left index" },
  ], { keywords: "six number hand" }),

  // ----------------------------------------------------------------- goals
  range("targetWpm", "goals", "Target speed", "The speed you are working towards, in words per minute.", 10, 150, 1, {
    keywords: "wpm goal",
  }),
  range("dailyGoalMinutes", "goals", "Daily goal", "How many minutes you want to practise each day.", 5, 60, 5, {
    keywords: "minutes streak day",
  }),

  // -------------------------------------------------------------- practice
  // The rule is `showsEverything` in src/features/practice/hub.ts: four things until the alphabet checkpoint, then all.
  toggle(
    "showAllPractice",
    "practice",
    "Show every practice mode",
    "The practice page shows every mode once you pass the alphabet checkpoint. Turn on to see them all now.",
    { keywords: "unlock locked modes hub everything" },
  ),

  // ------------------------------------------------------------------ data
  custom("storage", "data", "Where your data is kept", "In this browser, on this device. Only syncing, if you turn it on, sends a copy.", {
    keywords: "privacy stored saved local",
  }),
  custom("sync", "data", "Sync your devices", "Keep the same progress on your laptop, tablet and phone. No account needed.", {
    keywords: "synchronise sync cloud phone tablet laptop devices code share account",
  }),
  custom("backup", "data", "Download a backup", "One file with your settings, progress and history.", {
    keywords: "export save file",
  }),
  custom("restore", "data", "Restore from a backup", "Bring back a backup file. It replaces what is saved here.", {
    keywords: "import load file backup",
  }),
  custom("csv", "data", "Export results as CSV", "Your results as a table you can open in a spreadsheet.", {
    keywords: "download history spreadsheet excel",
  }),
  custom("persist", "data", "Keep my data safe", "Ask the browser not to clear what Typid has saved.", {
    keywords: "persist storage protect",
  }),
  custom("erase", "data", "Erase everything", "Delete all settings, progress and history from this browser.", {
    keywords: "delete clear wipe remove",
  }),

  // ----------------------------------------------------------------- reset
  custom("reset", "reset", "Reset settings to defaults", "Put every setting back to how it started. Your progress stays.", {
    keywords: "default defaults restore",
  }),
];

const BY_ID = new Map<string, SettingRow>(ROWS.map((r) => [r.id, r]));

/** The row with this id. Throws for an id that is not in the list: that is a programming mistake. */
export function rowById(id: string): SettingRow {
  const row = BY_ID.get(id);
  if (!row) throw new Error(`Unknown settings row "${id}"`);
  return row;
}

/**
 * Whether a row says something about a learner with these settings. The UK
 * layout is typed by the computer itself and belongs to a keyboard of one
 * shape, so there are no letters to swap for it and no shape to choose.
 */
export function rowApplies(id: string, { layout }: Pick<Settings, "layout">): boolean {
  return layout !== "qwerty-uk" || (id !== "emulateLayout" && id !== "shape");
}

/** The rows of a section, in page order. */
export function rowsIn(section: SectionId): SettingRow[] {
  return ROWS.filter((r) => r.section === section);
}

function sectionTitle(id: SectionId): string {
  return SECTIONS.find((s) => s.id === id)?.title ?? "";
}

/** The ids of the rows a search should show. A row is found by its name, its section, its hint or its choices. */
export function visibleRows(query: string): Set<string> {
  const found = new Set<string>();
  for (const row of ROWS) {
    const choices = row.kind === "choice" ? row.options.map((o) => o.label).join(" ") : "";
    const rank = matchRank(query, {
      title: row.label,
      group: sectionTitle(row.section),
      keywords: `${row.hint} ${row.keywords ?? ""} ${choices}`,
    });
    if (rank !== null) found.add(row.id);
  }
  return found;
}
