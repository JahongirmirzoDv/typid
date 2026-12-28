/**
 * The command palette's list of commands, built from the things it reaches:
 * the menu, the themes, the fonts, the settings rows and the test's options.
 * Pure: it describes what a command does and leaves the doing to the palette.
 */
import { THEMES } from "@/content/themes";
import { ROWS, SECTIONS } from "@/features/settings/schema";
import type { ToggleKey } from "@/features/settings/schema";
import { MODES, QUOTE_LENGTHS, TIME_OPTIONS, WORD_OPTIONS } from "@/features/test/config";
import { FONTS, type QuoteLength, type Settings, type TestConfig, type TestMode } from "@/store/settings";
import { filterByQuery, type Matchable } from "./match";
import { vimCommands } from "./vimCommands";

/** The window event "Restart" sends. Test and practice pages may listen for it. */
export const RESTART_EVENT = "typid:restart";

export type CommandAction =
  | { type: "go"; href: string }
  | { type: "set"; key: keyof Settings; value: string }
  | { type: "toggle"; key: ToggleKey }
  | { type: "test"; patch: Partial<TestConfig> }
  | { type: "backup" }
  | { type: "restart" }
  /** Opens a second list to pick from. */
  | { type: "step"; items: Command[] };

export type CommandKind = "page" | "theme" | "font" | "setting" | "test" | "data" | "restart";

export interface Command extends Matchable {
  id: string;
  title: string;
  /** Shown beside the title: what kind of command this is. */
  group: string;
  kind: CommandKind;
  /** One quiet line after the title. */
  hint?: string;
  /** The state right now: "on", "off", or the choice in force. */
  badge?: string;
  /** True for the theme, font or choice in use. */
  current?: boolean;
  /** Shown, but not kept, while this command is selected. */
  preview?: Partial<Pick<Settings, "theme" | "font">>;
  action: CommandAction;
}

export interface PageLink {
  href: string;
  label: string;
  about: string;
  /** Other words that should find the page. */
  keywords?: string;
}

/** Pages the menu does not list but the palette should reach. */
export const EXTRA_PAGES: readonly PageLink[] = [
  { href: "/guide/", label: "Guides", about: "Short guides on how to practise" },
  { href: "/chart/", label: "Finger chart", about: "Which finger presses each key" },
  {
    href: "/challenge/",
    label: "Typing challenge",
    about: "Race a friend on the same text",
    keywords: "friend race link versus compete",
  },
  {
    href: "/teacher/",
    label: "For teachers",
    about: "Send your class lessons and collect the results",
    keywords: "class school pupils students results",
  },
  {
    href: "/assignment/",
    label: "Your assignment",
    about: "The lessons your teacher picked for you",
    keywords: "homework hand in teacher lessons",
  },
  { href: "/credits/", label: "Credits", about: "Where the words and texts come from" },
];

const MODE_NAMES: Record<TestMode, { label: string; hint: string }> = {
  time: { label: "Time", hint: "Type for a set time" },
  words: { label: "Words", hint: "Type a set number of words" },
  quote: { label: "Quote", hint: "Type a passage from a book" },
  zen: { label: "Zen", hint: "Type anything, with nothing to copy" },
  custom: { label: "Custom", hint: "Type your own text" },
};

const QUOTE_NAMES: Record<QuoteLength, string> = {
  all: "Any length",
  short: "Short",
  medium: "Medium",
  long: "Long",
  epic: "Very long",
};

function sectionTitle(id: string): string {
  return SECTIONS.find((s) => s.id === id)?.title ?? "";
}

function pages(nav: readonly PageLink[]): Command[] {
  return [...nav, ...EXTRA_PAGES].map((p) => ({
    id: `go:${p.href}`,
    title: p.label,
    group: "Go to",
    kind: "page" as const,
    hint: p.about,
    keywords: p.keywords ? `page open ${p.keywords}` : "page open",
    action: { type: "go" as const, href: p.href },
  }));
}

function testCommands(test: TestConfig): Command[] {
  const step = (id: string, title: string, hint: string, badge: string | undefined, items: Command[]): Command => ({
    id,
    title,
    group: "Test",
    kind: "test",
    hint,
    badge,
    keywords: items.map((i) => i.title).join(" "),
    action: { type: "step", items },
  });
  const pick = (id: string, title: string, group: string, current: boolean, patch: Partial<TestConfig>, hint?: string): Command => ({
    id,
    title,
    group,
    kind: "test",
    hint,
    current,
    action: { type: "test", patch },
  });
  const flip = (key: "punctuation" | "numbers", title: string, hint: string): Command => ({
    id: `test:${key}`,
    title,
    group: "Test",
    kind: "test",
    hint,
    badge: test[key] ? "on" : "off",
    keywords: "toggle turn",
    action: { type: "test", patch: { [key]: !test[key] } },
  });

  const modes = MODES.map((m) => pick(`test:mode:${m}`, MODE_NAMES[m].label, "Test mode", test.mode === m, { mode: m }, MODE_NAMES[m].hint));
  const seconds = TIME_OPTIONS.map((s) =>
    pick(`test:seconds:${s}`, `${s} seconds`, "Timed test", test.mode === "time" && test.seconds === s, { mode: "time", seconds: s }),
  );
  const words = WORD_OPTIONS.map((w) =>
    pick(`test:words:${w}`, `${w} words`, "Word test", test.mode === "words" && test.words === w, { mode: "words", words: w }),
  );
  const quotes = QUOTE_LENGTHS.map((q) =>
    pick(`test:quote:${q}`, QUOTE_NAMES[q], "Quote test", test.mode === "quote" && test.quoteLength === q, {
      mode: "quote",
      quoteLength: q,
    }),
  );

  return [
    step("test:mode", "Test mode", "Choose what kind of test to take", MODE_NAMES[test.mode].label, modes),
    step("test:seconds", "Test length in seconds", "Take a timed test", test.mode === "time" ? `${test.seconds} seconds` : undefined, seconds),
    step("test:words", "Test length in words", "Take a test of a set number of words", test.mode === "words" ? `${test.words} words` : undefined, words),
    step("test:quote", "Quote length", "Take a test on a passage from a book", test.mode === "quote" ? QUOTE_NAMES[test.quoteLength] : undefined, quotes),
    flip("punctuation", "Punctuation in tests", "Add commas, full stops and capital letters"),
    flip("numbers", "Numbers in tests", "Mix numbers in with the words"),
  ];
}

function themeCommands(settings: Settings): Command[] {
  const list = THEMES.map((t) => ({ id: t.id, name: t.name, scheme: t.scheme as string }));
  if (settings.customTheme) list.push({ id: "custom", name: "Custom", scheme: "your own" });
  return list.map((t) => ({
    id: `theme:${t.id}`,
    title: t.name,
    group: "Theme",
    kind: "theme" as const,
    keywords: `colour color ${t.scheme}`,
    current: settings.theme === t.id,
    badge: settings.theme === t.id ? "in use" : undefined,
    preview: { theme: t.id },
    action: { type: "set" as const, key: "theme" as const, value: t.id },
  }));
}

function fontCommands(settings: Settings): Command[] {
  return FONTS.map((f) => ({
    id: `font:${f.id}`,
    title: f.name,
    group: "Font",
    kind: "font" as const,
    keywords: "typing typeface",
    current: settings.font === f.id,
    badge: settings.font === f.id ? "in use" : undefined,
    preview: { font: f.id },
    action: { type: "set" as const, key: "font" as const, value: f.id },
  }));
}

function settingCommands(settings: Settings): Command[] {
  const out: Command[] = [];
  for (const row of ROWS) {
    const title = row.command ?? row.label;
    const section = sectionTitle(row.section);
    if (row.kind === "toggle") {
      out.push({
        id: `toggle:${row.id}`,
        title,
        group: "Setting",
        kind: "setting",
        hint: row.hint,
        badge: settings[row.id] ? "on" : "off",
        keywords: `${section} ${row.keywords ?? ""} toggle turn on off`,
        action: { type: "toggle", key: row.id },
      });
    } else if (row.kind === "choice") {
      const value = settings[row.id];
      const items: Command[] = row.options.map((o) => ({
        id: `choice:${row.id}:${o.value}`,
        title: o.label,
        group: title,
        kind: "setting",
        hint: o.hint,
        current: o.value === value,
        action: { type: "set", key: row.id, value: o.value },
      }));
      out.push({
        id: `choice:${row.id}`,
        title,
        group: "Setting",
        kind: "setting",
        hint: row.hint,
        badge: row.options.find((o) => o.value === value)?.label,
        keywords: `${section} ${row.keywords ?? ""} ${row.options.map((o) => o.label).join(" ")}`,
        action: { type: "step", items },
      });
    }
  }
  return out;
}

/**
 * Every command at the top of the palette, in the order shown before anything
 * is typed: places first, then the test, the look, the settings and the data.
 */
export function buildCommands(settings: Settings, nav: readonly PageLink[]): Command[] {
  return [
    ...pages(nav),
    {
      id: "restart",
      title: "Restart",
      group: "Action",
      kind: "restart",
      hint: "Start this test or drill again",
      keywords: "again retry new",
      action: { type: "restart" },
    },
    ...testCommands(settings.test),
    ...themeCommands(settings),
    ...fontCommands(settings),
    ...settingCommands(settings),
    {
      id: "backup",
      title: "Download a backup",
      group: "Your data",
      kind: "data",
      hint: "One file with your settings, progress and history",
      keywords: "export save file",
      action: { type: "backup" },
    },
    ...vimCommands(),
  ];
}

/**
 * Where the selection starts in a second step: on the choice the search was
 * about ("dvorak" opened the layouts), else on the choice in force, else on
 * the first.
 */
export function initialIndex(items: readonly Command[], query: string): number {
  if (query.trim() !== "") {
    const best = filterByQuery(
      items.map((i) => ({ title: i.title, id: i.id })),
      query,
    )[0];
    if (best) return items.findIndex((i) => i.id === best.id);
  }
  return Math.max(0, items.findIndex((i) => i.current));
}
