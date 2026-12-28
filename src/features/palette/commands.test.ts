import { describe, expect, it } from "vitest";
import { THEMES } from "@/content/themes";
import { NAV } from "@/features/shell/nav";
import { MODES, QUOTE_LENGTHS, TIME_OPTIONS, WORD_OPTIONS } from "@/features/test/config";
import { DEFAULT_SETTINGS, FONTS, type Settings } from "@/store/settings";
import { EXTRA_PAGES, buildCommands, initialIndex, type Command } from "./commands";
import { filterByQuery } from "./match";

const build = (patch: Partial<Settings> = {}) => buildCommands({ ...DEFAULT_SETTINGS, ...patch }, NAV);
const byId = (list: Command[], id: string): Command => {
  const found = list.find((c) => c.id === id);
  if (!found) throw new Error(`no command ${id}`);
  return found;
};
const stepOf = (c: Command): Command[] => {
  if (c.action.type !== "step") throw new Error(`${c.id} is not a step`);
  return c.action.items;
};

describe("buildCommands", () => {
  const all = build();

  it("gives every command its own id, at the top and inside every step", () => {
    const ids = all.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of all) {
      if (c.action.type !== "step") continue;
      const inner = c.action.items.map((i) => i.id);
      expect(new Set(inner).size).toBe(inner.length);
      expect(inner.length).toBeGreaterThan(1);
    }
  });

  it("goes to every page in the menu, and to the pages the menu does not list", () => {
    const hrefs = all.filter((c) => c.action.type === "go" && !c.quiet).map((c) => (c.action as { href: string }).href);
    const extra = ["/guide/", "/chart/", "/challenge/", "/teacher/", "/assignment/", "/credits/"];
    expect(hrefs).toEqual([...NAV.map((n) => n.href), ...extra]);
    expect(EXTRA_PAGES.map((p) => p.href)).toEqual(extra);
    expect(byId(all, "go:/stats/").title).toBe("Stats");
  });

  it("answers \"today\" with the daily session, and the words on that page find it too", () => {
    for (const query of ["today", "session", "daily", "review"]) {
      const best = filterByQuery(all, query)[0];
      expect(best?.action, query).toEqual({ type: "go", href: "/today/" });
    }
    expect(byId(all, "go:/today/").title).toBe("Today");
  });

  it("finds every page of the Vim course by its name, and lists none of them before something is typed", () => {
    const quiet = all.filter((c) => c.quiet);
    // Practice, commands and certificate, 14 modes and 89 units.
    expect(quiet).toHaveLength(3 + 14 + 89);
    expect(filterByQuery(all, "").some((c) => c.quiet)).toBe(false);
    const best = (query: string) => (filterByQuery(all, query)[0]?.action as { href?: string }).href;
    expect(best("vim")).toBe("/vim/");
    expect(best("vim commands")).toBe("/vim/commands/");
    expect(best("cheat sheet")).toBe("/vim/commands/");
    expect(best("vim practice")).toBe("/vim/practice/");
    expect(best("vim certificate")).toBe("/vim/certificate/");
    expect(best("your first win")).toBe("/vim/vim-first-win/");
    expect(best("vim unit 34")).toBe("/vim/vim-word-object/");
    expect(best("ciw")).toBe("/vim/vim-first-win/");
    expect(best("target hop")).toBe("/vim/practice/hop/");
    expect(best("fewest keys")).toBe("/vim/practice/golf/");
  });

  it("finds the page for teachers and the page for their pupils by the words each would use", () => {
    const best = (query: string) => filterByQuery(all, query)[0]?.id;
    for (const query of ["teacher", "for teachers", "class", "school", "pupils"]) expect(best(query), query).toBe("go:/teacher/");
    for (const query of ["assignment", "homework", "hand in"]) expect(best(query), query).toBe("go:/assignment/");
  });

  it("offers every theme, previews it, and marks the one in use", () => {
    for (const theme of THEMES) {
      const c = byId(all, `theme:${theme.id}`);
      expect(c.title).toBe(theme.name);
      expect(c.preview).toEqual({ theme: theme.id });
      expect(c.action).toEqual({ type: "set", key: "theme", value: theme.id });
      expect(c.current).toBe(theme.id === DEFAULT_SETTINGS.theme);
    }
  });

  it("offers the custom theme only once one has been made", () => {
    expect(all.some((c) => c.id === "theme:custom")).toBe(false);
    const withCustom = build({ theme: "custom", customTheme: THEMES[1].colors });
    expect(byId(withCustom, "theme:custom").current).toBe(true);
  });

  it("offers every font and previews it", () => {
    for (const font of FONTS) {
      const c = byId(all, `font:${font.id}`);
      expect(c.title).toBe(font.name);
      expect(c.preview).toEqual({ font: font.id });
      expect(c.action).toEqual({ type: "set", key: "font", value: font.id });
    }
  });

  it("has a toggle for every on/off setting, showing its state", () => {
    const booleans = (Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]).filter(
      (k) => typeof DEFAULT_SETTINGS[k] === "boolean",
    );
    expect(booleans.length).toBe(9);
    for (const key of booleans) {
      const c = byId(all, `toggle:${key}`);
      expect(c.action).toEqual({ type: "toggle", key });
      expect(c.badge).toBe(DEFAULT_SETTINGS[key] ? "on" : "off");
    }
    expect(byId(build({ blind: true }), "toggle:blind").badge).toBe("on");
  });

  it("has a second step for every setting with several choices", () => {
    const strings = (Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]).filter(
      (k) => typeof DEFAULT_SETTINGS[k] === "string" && k !== "theme" && k !== "font",
    );
    expect(strings.length).toBe(13);
    for (const key of strings) {
      const c = byId(all, `choice:${key}`);
      const items = stepOf(c);
      const current = items.filter((i) => i.current);
      expect(current).toHaveLength(1);
      expect(current[0].action).toEqual({ type: "set", key, value: DEFAULT_SETTINGS[key] });
      // The row shows the choice in force.
      expect(c.badge).toBe(current[0].title);
    }
  });

  it("lists the five layouts under the layout choice", () => {
    const items = stepOf(byId(all, "choice:layout"));
    expect(items.map((i) => (i.action as { value: string }).value)).toEqual(["qwerty", "dvorak", "colemak", "colemak-dh", "workman"]);
  });

  it("can be found by the name of a choice inside a step", () => {
    expect(filterByQuery(all, "dvorak")[0].id).toBe("choice:layout");
    expect(filterByQuery(all, "typewriter")[0].id).toBe("choice:sound");
  });

  it("sets the test mode and its length, using the test's own options", () => {
    const modes = stepOf(byId(all, "test:mode"));
    expect(modes.map((m) => m.action)).toEqual(MODES.map((mode) => ({ type: "test", patch: { mode } })));
    expect(modes.find((m) => m.current)?.action).toEqual({ type: "test", patch: { mode: "time" } });

    const seconds = stepOf(byId(all, "test:seconds"));
    expect(seconds.map((m) => m.action)).toEqual(TIME_OPTIONS.map((s) => ({ type: "test", patch: { mode: "time", seconds: s } })));
    expect(seconds.find((m) => m.current)?.title).toBe("30 seconds");

    const words = stepOf(byId(all, "test:words"));
    expect(words.map((m) => m.action)).toEqual(WORD_OPTIONS.map((w) => ({ type: "test", patch: { mode: "words", words: w } })));
    // The saved test is a timed one, so no word count is in force.
    expect(words.some((m) => m.current)).toBe(false);

    const quotes = stepOf(byId(all, "test:quote"));
    expect(quotes.map((m) => m.action)).toEqual(
      QUOTE_LENGTHS.map((q) => ({ type: "test", patch: { mode: "quote", quoteLength: q } })),
    );
  });

  it("marks the word count in force when the saved test counts words", () => {
    const list = build({ test: { ...DEFAULT_SETTINGS.test, mode: "words", words: 50 } });
    expect(stepOf(byId(list, "test:words")).find((m) => m.current)?.title).toBe("50 words");
    expect(stepOf(byId(list, "test:seconds")).some((m) => m.current)).toBe(false);
  });

  it("toggles punctuation and numbers in tests", () => {
    expect(byId(all, "test:punctuation").action).toEqual({ type: "test", patch: { punctuation: true } });
    expect(byId(all, "test:punctuation").badge).toBe("off");
    const on = build({ test: { ...DEFAULT_SETTINGS.test, numbers: true } });
    expect(byId(on, "test:numbers").action).toEqual({ type: "test", patch: { numbers: false } });
    expect(byId(on, "test:numbers").badge).toBe("on");
  });

  it("can download a backup and restart", () => {
    expect(byId(all, "backup").action).toEqual({ type: "backup" });
    expect(byId(all, "backup").title).toBe("Download a backup");
    expect(byId(all, "restart").action).toEqual({ type: "restart" });
    expect(byId(all, "restart").title).toBe("Restart");
  });

  it("finds pages before anything else by their plain name", () => {
    expect(filterByQuery(all, "test")[0].id).toBe("go:/");
    expect(filterByQuery(all, "settings")[0].id).toBe("go:/settings/");
    expect(filterByQuery(all, "ocean")[0].id).toBe("theme:ocean");
  });
});

describe("initialIndex", () => {
  const items = stepOf(byId(build({ layout: "colemak" }), "choice:layout"));

  it("starts on the choice in force", () => {
    expect(items[initialIndex(items, "")].title).toBe("Colemak");
  });

  it("starts on the choice the search was about", () => {
    expect(items[initialIndex(items, "dvorak")].title).toBe("Dvorak");
    expect(items[initialIndex(items, "work")].title).toBe("Workman");
  });

  it("falls back to the choice in force, then to the first", () => {
    expect(items[initialIndex(items, "layout")].title).toBe("Colemak");
    const none = items.map((i) => ({ ...i, current: false }));
    expect(initialIndex(none, "")).toBe(0);
    expect(initialIndex([], "x")).toBe(0);
  });
});
