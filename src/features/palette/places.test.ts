import { describe, expect, it } from "vitest";
import { UNIT_LIST } from "@/content/curriculum";
import { THEMES } from "@/content/themes";
import { VIM_SKILLS } from "@/content/vim/skills";
import { sitemapEntries } from "@/features/guides/site";
import { rowLabelId } from "@/features/settings/rows";
import { NAV } from "@/features/shell/nav";
import { DEFAULT_SETTINGS, FONTS } from "@/store/settings";
import { buildCommands, type Command } from "./commands";
import { MOST_QUIET, filterByQuery } from "./match";
import { PLACE_WORDS } from "./placeWords";
import { buildPlaces } from "./places";

const places = buildPlaces();
const all: Command[] = [...buildCommands(DEFAULT_SETTINGS, NAV), ...places];
const hrefOf = (c: Command | undefined) => (c?.action.type === "go" ? c.action.href : c?.id);
const first = (query: string) => hrefOf(filterByQuery(all, query)[0]);

const vim = (id: string) => `/vim/commands/#command-${id}`;
const setting = (id: string) => `/settings/#setting-${id}-label`;

/** What people type, and what should come first. */
const WANTED: readonly (readonly [string, string])[] = [
  // The main pages, whole and half typed
  ["test", "/"],
  ["te", "/"],
  ["typing test", "/"],
  ["speed test", "/"],
  ["home", "/"],
  ["le", "/learn/"],
  ["lessons", "/learn/"],
  ["course", "/learn/"],
  ["touch typing", "/learn/"],
  ["today", "/today/"],
  ["daily", "/today/"],
  ["practice", "/practice/"],
  ["practise", "/practice/"],
  ["pra", "/practice/"],
  ["drills", "/practice/"],
  ["games", "/games/"],
  ["stats", "/stats/"],
  ["progress", "/stats/"],
  ["history", "/stats/"],
  ["my results", "/stats/"],
  ["set", "/settings/"],
  ["options", "/settings/"],
  ["vim", "/vim/"],
  ["vi", "/vim/"],
  ["guides", "/guide/"],
  ["help", "/guide/"],
  ["finger chart", "/chart/"],
  ["teacher", "/teacher/"],
  ["homework", "/assignment/"],
  ["race a friend", "/challenge/"],

  // Practice modes
  ["number pad", "/practice/numpad/"],
  ["numpad", "/practice/numpad/"],
  ["ten key", "/practice/numpad/"],
  ["capitals", "/practice/capitals/"],
  ["capital letters", "/practice/capitals/"],
  ["uppercase", "/practice/capitals/"],
  ["quotes", "/practice/quotes/"],
  ["code", "/practice/code/"],
  ["blind", "/practice/blind/"],
  ["punctuation", "/practice/punctuation/"],
  ["numbers", "/practice/numbers/"],
  ["number row", "/practice/numbers/"],
  ["symbols", "/practice/symbols/"],
  ["books", "/practice/books/"],
  ["story", "/practice/books/"],
  ["warm up", "/practice/"],
  ["training", "/practice/"],
  ["play", "/games/"],
  ["visual mode", "/vim/vim-visual/"],

  // The symbol lessons, by their names as they are shown
  ["( )", "/learn/symbols-round-brackets/"],
  ["()", "/learn/symbols-round-brackets/"],
  ["[ ] { }", "/learn/symbols-square-curly-brackets/"],
  ["{}", "/learn/symbols-square-curly-brackets/"],
  ["@ # $", "/learn/symbols-at-hash-dollar/"],
  ["% ^ & *", "/learn/symbols-percent-caret-ampersand-star/"],
  ["_ = +", "/learn/symbols-underscore-equals-plus/"],
  ["\\ | ` ~", "/learn/symbols-backslash-pipe-backtick-tilde/"],
  ["< >", "/learn/symbols-angle-brackets/"],

  // The backup, in two words
  ["back up", "backup"],
  ["back-up", "backup"],
  ["back up my progress", "backup"],
  ["dictation", "/practice/dictation/"],
  ["double letters", "/practice/doubles/"],
  ["one hand", "/practice/one-hand/"],
  ["missed words", "/practice/missed-words/"],
  ["accuracy", "/practice/zero-mistake/"],
  ["daily challenge", "/practice/daily/"],
  ["paste my own text", "/practice/own-text/"],
  ["own words", "/practice/your-words/"],
  ["free writing", "/practice/your-words/"],
  ["weak keys", "/trainer/"],
  ["trainer", "/trainer/"],

  // The course
  ["home row", "/learn/#stage-home"],
  ["homerow", "/learn/#stage-home"],
  ["top row", "/learn/#stage-top"],
  ["bottom row", "/learn/#stage-bottom"],
  ["python", "/learn/code-python/"],
  ["html", "/learn/code-html-css/"],
  ["javascript", "/learn/code-javascript/"],
  ["f and j", "/learn/home-fj/"],
  ["caps lock", "/learn/editing-caps-lock/"],
  ["capslock", "/learn/editing-caps-lock/"],
  ["arrow keys", "/learn/editing-arrows-home-end/"],
  ["copy and paste", "/learn/editing-select-copy-paste/"],
  ["tab", "/learn/editing-enter-tab/"],
  ["delete", "/learn/editing-backspace-delete/"],
  ["email", "/learn/symbols-emails-urls-maths/"],
  ["final exam", "/learn/mastery-final-exam/"],
  ["unit 14", "/learn/top-ru/"],
  ["stage 3", "/learn/#stage-bottom"],
  ["@", "/learn/symbols-at-hash-dollar/"],

  // Guides
  ["posture", "/guide/posture/"],
  ["how to sit", "/guide/posture/"],
  ["wpm", "/guide/scores/"],
  ["words per minute", "/guide/scores/"],
  ["looking at the keyboard", "/guide/eyes-on-screen/"],
  ["shift", "/guide/shift-keys/"],
  ["shift keys", "/guide/shift-keys/"],
  ["wrist pain", "/guide/breaks/"],
  ["breaks", "/guide/breaks/"],
  ["plateau", "/guide/plateaus/"],
  ["not getting faster", "/guide/plateaus/"],
  ["shortcuts", "/guide/shortcuts/"],
  ["relearning", "/guide/relearning/"],

  // Games, recall and the rest
  ["word rain", "/games/word-rain/"],
  ["alphabet", "/games/alphabet/"],
  ["baloons", "/games/balloons/"],
  ["which finger", "/recall/finger/"],
  ["blank keyboard", "/recall/fill/"],
  ["certificate", "/certificate/"],
  ["achievements", "/badges/"],
  ["badges", "/badges/"],
  ["privacy", "/privacy/"],
  ["start", "/start/"],

  // Settings, sync and the backup
  ["sync", setting("sync")],
  ["synchronise", setting("sync")],
  ["other computer", setting("sync")],
  ["log in", setting("sync")],
  ["account", setting("sync")],
  ["colour", setting("theme")],
  ["color", setting("theme")],
  ["font size", setting("fontSize")],
  ["bigger text", setting("fontSize")],
  ["volume", setting("volume")],
  ["daily goal", setting("dailyGoalMinutes")],
  ["delete my data", setting("erase")],
  ["reset", setting("reset")],
  ["restore", setting("restore")],
  ["backup", "backup"],
  ["save my progress", "backup"],
  ["layout", "choice:layout"],
  ["dvorak", "choice:layout"],
  ["sound", "choice:sound"],
  ["ocean", "theme:ocean"],
  ["zen", "test:mode"],
  ["theme", `theme:${THEMES[0].id}`],
  ["paper theme", "theme:paper"],
  ["dark mode", setting("theme")],
  ["font", `font:${FONTS[0].id}`],

  // Vim, by everyday words
  ["exit vim", "/vim/exit/"],
  ["how do i exit vim", "/vim/exit/"],
  ["quit vim", "/vim/exit/"],
  ["quit", "/vim/exit/"],
  ["exit", "/vim/exit/"],
  ["leave", "/vim/exit/"],
  ["close", "/vim/exit/"],
  ["stuck", "/vim/exit/"],
  ["stuck in vim", "/vim/exit/"],
  ["git", "/vim/exit/"],
  ["save", "/vim/exit/"],
  ["get out", "/vim/exit/"],
  [":wq", vim("save-quit")],
  ["undo", vim("undo")],
  ["undo in vim", vim("undo")],
  ["redo", vim("redo")],
  ["ctrl r", vim("redo")],
  ["delete line", vim("delete-line")],
  ["how do I delete a line", vim("delete-line")],
  ["dd", vim("delete-line")],
  ["ciw", vim("change-word")],
  ["macro", vim("record")],
  ["find and replace", vim("substitute")],
  ["replace all", vim("substitute-all")],
  ["uppercase a word", vim("case-operator")],
  ["go to line", vim("go-to-line")],
  ["cheat sheet", "/vim/commands/"],
  ["vim commands", "/vim/commands/"],
  ["vim practice", "/vim/practice/"],
  ["vim certificate", "/vim/certificate/"],
  ["vim exam", "/vim/vim-exam/"],
  ["your first win", "/vim/vim-first-win/"],
  ["vim unit 35", "/vim/vim-word-object/"],
  ["target hop", "/vim/practice/hop/"],
  ["fewest keys", "/vim/practice/golf/"],
];

describe("what people type, and what comes first", () => {
  it.each(WANTED)("%s: %s", (query, href) => {
    expect(first(query)).toBe(href);
  });

  it("is a list worth the name, with every word once", () => {
    expect(WANTED.length).toBeGreaterThanOrEqual(60);
    expect(new Set(WANTED.map(([query]) => query)).size).toBe(WANTED.length);
  });

  it("answers with a list to read at a glance", () => {
    for (const [query] of WANTED) {
      const found = filterByQuery(all, query);
      expect(found.filter((c) => c.quiet).length, query).toBeLessThanOrEqual(MOST_QUIET);
    }
  });
});

describe("buildPlaces", () => {
  it("reaches every page of the site, together with the commands", () => {
    const reached = new Set(all.map(hrefOf));
    const pages = sitemapEntries(UNIT_LIST.map((u) => u.id)).map((entry) => new URL(entry.url).pathname);
    expect(pages.length).toBeGreaterThan(200);
    expect(pages.filter((path) => !reached.has(path))).toEqual([]);
  });

  it("gives everything an id and an address of its own, and shows none of it before something is typed", () => {
    const ids = all.map((c) => c.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(places.every((c) => c.quiet && c.action.type === "go")).toBe(true);
    expect(filterByQuery(all, "").some((c) => c.quiet)).toBe(false);
  });

  it("leads to the row of a setting, and to the row of a Vim command", () => {
    expect(places.map(hrefOf)).toContain(`/settings/#${rowLabelId("sync")}`);
    // A setting that can be changed right here is not listed a second time.
    expect(places.map(hrefOf)).not.toContain(`/settings/#${rowLabelId("backup")}`);
    expect(places.map(hrefOf)).not.toContain(`/settings/#${rowLabelId("blind")}`);
    for (const skill of VIM_SKILLS) expect(places.map(hrefOf)).toContain(vim(skill.id));
  });

  it("has more words only for places that are there", () => {
    const hrefs = new Set(places.map(hrefOf));
    expect(Object.keys(PLACE_WORDS).filter((href) => !hrefs.has(href))).toEqual([]);
  });
});
