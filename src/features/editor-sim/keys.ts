/**
 * Turns the keycap labels of an `EditorTask` into the keys the learner's own
 * keyboard has. Pure functions; the device is passed in as `isMac`.
 *
 * A task lists its keys flat, e.g. ["Mod", "A", "Mod", "C", "→", "Mod", "V"].
 * Keys that are held (Mod, Ctrl, Cmd, Shift, Alt, Fn) belong to the next key
 * that is pressed, which gives the shortcuts: Mod+A, Mod+C, →, Mod+V.
 *
 * "Mod" is Ctrl on Windows and Linux. On a Mac it is Cmd for shortcuts such as
 * copy and paste, but Option for moving and deleting by word. A Mac also has
 * no Backspace, Home or End key under those names, and its redo is
 * Cmd+Shift+Z, so those are swapped for what a Mac learner really presses.
 */

const HELD = new Set(["Mod", "Ctrl", "Cmd", "Shift", "Alt", "Fn"]);
const ARROWS = new Set(["←", "→", "↑", "↓"]);

/** Other ways a task might spell a key, in lower case. */
const ALIASES: Readonly<Record<string, string>> = {
  mod: "Mod",
  ctrl: "Ctrl",
  control: "Ctrl",
  "⌃": "Ctrl",
  cmd: "Cmd",
  command: "Cmd",
  "⌘": "Cmd",
  shift: "Shift",
  "⇧": "Shift",
  alt: "Alt",
  option: "Alt",
  opt: "Alt",
  "⌥": "Alt",
  fn: "Fn",
  backspace: "Backspace",
  "⌫": "Backspace",
  delete: "Delete",
  del: "Delete",
  "⌦": "Delete",
  enter: "Enter",
  return: "Enter",
  "↵": "Enter",
  esc: "Esc",
  escape: "Esc",
  tab: "Tab",
  "⇥": "Tab",
  home: "Home",
  end: "End",
  space: "Space",
  spacebar: "Space",
  left: "←",
  arrowleft: "←",
  "left arrow": "←",
  right: "→",
  arrowright: "→",
  "right arrow": "→",
  up: "↑",
  arrowup: "↑",
  "up arrow": "↑",
  down: "↓",
  arrowdown: "↓",
  "down arrow": "↓",
};

const MAC_CMD = "⌘ Cmd";
const MAC_OPTION = "⌥ Option";

function canon(raw: string): string {
  const key = raw.trim();
  const known = ALIASES[key.toLowerCase()];
  if (known) return known;
  return key.length === 1 ? key.toUpperCase() : key;
}

interface Chord {
  /** Keys to hold, in the order given. */
  held: string[];
  /** The key to press, or null when the task lists a held key on its own. */
  key: string | null;
}

function split(keys: readonly string[]): Chord[] {
  const chords: Chord[] = [];
  let held: string[] = [];
  for (const raw of keys) {
    const key = canon(raw);
    if (key === "") continue;
    if (HELD.has(key)) held.push(key);
    else {
      chords.push({ held, key });
      held = [];
    }
  }
  if (held.length > 0) chords.push({ held, key: null });
  return chords;
}

function forPc({ held, key }: Chord): Chord {
  return { held: held.map((h) => (h === "Mod" ? "Ctrl" : h)), key };
}

function forMac({ held, key }: Chord): Chord {
  const mod = held.includes("Mod");
  /** What "Mod" becomes in this shortcut. */
  let modLabel = MAC_CMD;
  let pressed = key;
  /** Extra keys to hold, added after the ones the task gave. */
  const extra: string[] = [];

  if (key !== null && ARROWS.has(key)) {
    modLabel = MAC_OPTION;
  } else if (key === "Backspace") {
    modLabel = MAC_OPTION;
    pressed = "Delete";
  } else if (key === "Delete") {
    modLabel = MAC_OPTION;
    extra.push("Fn");
  } else if (key === "Home" || key === "End") {
    // Start and end of a line are Cmd + left and right; of the whole text, Cmd + up and down.
    if (key === "Home") pressed = mod ? "↑" : "←";
    else pressed = mod ? "↓" : "→";
    if (!mod) extra.push(MAC_CMD);
  } else if (key === "Y" && mod && !held.includes("Shift")) {
    pressed = "Z";
    extra.push("Shift");
  } else if (key === "Enter") {
    pressed = "Return";
  }

  const label = (h: string) => {
    if (h === "Mod") return modLabel;
    if (h === "Cmd") return MAC_CMD;
    if (h === "Alt") return MAC_OPTION;
    return h;
  };
  return { held: [...held.map(label), ...extra], key: pressed };
}

function chordsFor(keys: readonly string[], isMac: boolean): Chord[] {
  return split(keys).map(isMac ? forMac : forPc);
}

/**
 * The task's keys as shortcuts, labelled for the device: one inner array per
 * shortcut, held keys first. `[["Ctrl", "A"], ["Ctrl", "C"], ["→"]]`.
 */
export function formatChords(keys: readonly string[], isMac: boolean): string[][] {
  return chordsFor(keys, isMac).map((c) => (c.key === null ? c.held : [...c.held, c.key]));
}

/** The task's keys as a flat row of keycap labels for the device. */
export function formatKeys(keys: readonly string[], isMac: boolean): string[] {
  return formatChords(keys, isMac).flat();
}

const ARROW_WORDS: Readonly<Record<string, string>> = {
  "←": "the left arrow",
  "→": "the right arrow",
  "↑": "the up arrow",
  "↓": "the down arrow",
};

/** A keycap label cut into its symbol (Mac modifier keys have one) and its word. */
export function splitLabel(label: string): { symbol: string | null; word: string } {
  const m = label.match(/^([⌘⌥⇧⌃])\s+(.+)$/);
  return m ? { symbol: m[1], word: m[2] } : { symbol: null, word: label };
}

function listOf(words: string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** The task's keys in words, one sentence per step: "Hold Ctrl and press C." */
export function describeKeys(keys: readonly string[], isMac: boolean): string[] {
  return chordsFor(keys, isMac).map(({ held, key }) => {
    const hold = listOf(held.map((h) => splitLabel(h).word));
    if (key === null) return `Hold ${hold}.`;
    const press = ARROW_WORDS[key] ?? key;
    if (held.length === 0) return `Press ${press}.`;
    if (held.length === 1) return `Hold ${hold} and press ${press}.`;
    return `Hold ${hold}, then press ${press}.`;
  });
}

/**
 * What a shortcut does to the text or the clipboard. The browser reports each of
 * these by name when it happens, whichever keys, menu or voice command asked for it.
 * Moving the cursor and selecting are not here: the browser reports only where the
 * cursor ended up, which is what a task's goal already checks.
 */
export type EditorAction = "undo" | "redo" | "copy" | "cut" | "paste" | "deleteWordBack" | "deleteWordForward";

/** Keys that, held, turn a letter into a command. */
const COMMAND_KEYS = new Set(["Mod", "Ctrl", "Cmd"]);

function actionOf({ held, key }: Chord): EditorAction | null {
  if (key === null || !held.some((h) => COMMAND_KEYS.has(h))) return null;
  const shift = held.includes("Shift");
  switch (key) {
    case "Z":
      return shift ? "redo" : "undo";
    case "Y":
      return "redo";
    case "C":
      return "copy";
    case "X":
      return "cut";
    case "V":
      return "paste";
    case "Backspace":
      return "deleteWordBack";
    case "Delete":
      return "deleteWordForward";
    default:
      return null;
  }
}

/**
 * The actions a task's shortcuts perform, each once, in the order the task lists
 * them. A task that teaches one of these is solved only when it was really done:
 * the result alone cannot show an undo, and can be typed by hand for the others.
 */
export function taughtActions(keys: readonly string[]): EditorAction[] {
  const actions: EditorAction[] = [];
  for (const chord of split(keys)) {
    const action = actionOf(chord);
    if (action && !actions.includes(action)) actions.push(action);
  }
  return actions;
}

/** The browser's name for a kind of change (`InputEvent.inputType`) and the action it is. */
const INPUT_ACTIONS: Readonly<Record<string, EditorAction>> = {
  historyUndo: "undo",
  historyRedo: "redo",
  deleteByCut: "cut",
  insertFromPaste: "paste",
  deleteWordBackward: "deleteWordBack",
  deleteWordForward: "deleteWordForward",
};

/** The action a change to the text was, or null for typing and plain deleting. */
export function actionOfInput(inputType: string): EditorAction | null {
  return INPUT_ACTIONS[inputType] ?? null;
}

const ACTION_WORDS: Readonly<Record<EditorAction, string>> = {
  undo: "undo",
  redo: "redo",
  copy: "copy",
  cut: "cut",
  paste: "paste",
  deleteWordBack: "the keys that delete a whole word",
  deleteWordForward: "the keys that delete a whole word",
};

/** Actions in words, for a hint: "undo and redo", "copy and paste". */
export function describeActions(actions: readonly EditorAction[]): string {
  return listOf([...new Set(actions.map((a) => ACTION_WORDS[a]))]);
}

/** True when the task teaches Tab, so Tab should type a tab inside the box. */
export function tabIsTaught(keys: readonly string[]): boolean {
  return keys.some((k) => canon(k) === "Tab");
}

/** True for a platform string (`navigator.platform` and the like) of an Apple device. */
export function isMacPlatform(platform: string): boolean {
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** Whether to show Mac keys: the learner's "key labels" setting, or the device when that is "auto". */
export function resolveIsMac(legends: "auto" | "mac" | "pc", platform: string): boolean {
  if (legends === "auto") return isMacPlatform(platform);
  return legends === "mac";
}
