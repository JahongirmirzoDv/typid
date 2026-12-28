import { describe, expect, it } from "vitest";
import { MOST_QUIET, filterByQuery, matchRank, normalize, type Matchable } from "./match";

const item = (title: string, group?: string, keywords?: string) => ({ title, group, keywords });
const titles = (list: { title: string }[]) => list.map((i) => i.title);

describe("normalize", () => {
  it("lower-cases, trims, and turns punctuation into single spaces", () => {
    expect(normalize("  Colemak-DH ")).toBe("colemak dh");
    expect(normalize("Theme:  Ember…")).toBe("theme ember");
    expect(normalize("")).toBe("");
  });
});

describe("matchRank", () => {
  it("matches everything when the query is empty", () => {
    expect(matchRank("", item("Stats"))).toBe(0);
    expect(matchRank("   ", item("Stats"))).toBe(0);
  });

  it("ranks an exact title first, then an exact start, a word start, and a plain substring", () => {
    expect(matchRank("test", item("Test"))).toBe(0);
    expect(matchRank("test", item("Test mode"))).toBe(1);
    expect(matchRank("mode", item("Test mode"))).toBe(2);
    expect(matchRank("est", item("Test mode"))).toBe(3);
  });

  it("ranks a match in the group or keywords below any match in the title", () => {
    expect(matchRank("theme", item("Ocean", "Theme"))).toBe(4);
    expect(matchRank("blue", item("Ocean", "Theme", "dark blue"))).toBe(4);
    expect(matchRank("hem", item("Ocean", "Theme"))).toBe(5);
  });

  it("accepts several words when each one is found somewhere", () => {
    expect(matchRank("theme oc", item("Ocean", "Theme"))).toBe(6);
    expect(matchRank("go stats", item("Stats", "Go to"))).toBe(6);
    expect(matchRank("theme zz", item("Ocean", "Theme"))).toBeNull();
  });

  it("ignores case and punctuation", () => {
    expect(matchRank("COLEMAK-dh", item("Colemak-DH"))).toBe(0);
    expect(matchRank("go to", item("Go to: Stats"))).toBe(1);
  });

  it("returns null when nothing matches", () => {
    expect(matchRank("zzz", item("Stats", "Go to", "progress"))).toBeNull();
  });

  it("matches at the start of a later word, not only the first", () => {
    // "sta" starts the second word of "Test start" but sits inside "Restart".
    expect(matchRank("sta", item("Test start"))).toBe(2);
    expect(matchRank("sta", item("Restart"))).toBe(3);
  });
});

describe("matchRank, on spelling", () => {
  it("reads British and American spelling as the same word, also half typed", () => {
    for (const query of ["practise", "practice", "practis", "practi"]) expect(matchRank(query, item("Practice")), query).toBeLessThanOrEqual(1);
    for (const query of ["colour", "color", "colours", "colou"]) expect(matchRank(query, item("Ocean", "Theme", "colour")), query).toBe(4);
    expect(matchRank("behavior", item("Odd behaviour"))).toBe(2);
    expect(matchRank("synchronize", item("Sync", undefined, "synchronise"))).toBe(4);
  });

  it("reads one and many as the same word", () => {
    expect(matchRank("quote", item("Quotes"))).toBe(0);
    expect(matchRank("capitals", item("Capital"))).toBe(0);
    // "class" is not the many of "clas".
    expect(matchRank("class", item("Class"))).toBe(0);
    expect(matchRank("clas", item("Class"))).toBe(1);
  });

  it("does not mind whether a name is written as one word or two", () => {
    expect(matchRank("homerow", item("Home row"))).toBeLessThan(1);
    expect(matchRank("caps lock", item("Capslock"))).toBeLessThan(1);
    expect(matchRank("word rai", item("Wordrain"))).toBeLessThan(2);
    // Four letters could be the start of anything.
    expect(matchRank("inth", item("In the flow"))).toBeNull();
  });
});

describe("matchRank, on other names", () => {
  const pad: Matchable = { title: "Number pad", names: ["numpad", "ten key"], phrases: ["data entry"], about: "Key in sums and amounts.", keywords: "enter" };

  it("counts a name as much as the title, and a phrase almost as much", () => {
    expect(matchRank("numpad", pad)).toBe(0);
    expect(matchRank("ten", pad)).toBe(1);
    expect(matchRank("data entry", pad)).toBe(1.5);
    // Behind a title that starts with the word, before one that has it somewhere.
    expect(matchRank("data", item("Data entry"))).toBe(1);
    expect(matchRank("entry", pad)).toBe(4);
  });

  it("looks into the line about it last", () => {
    expect(matchRank("amounts", pad)).toBe(7);
    expect(matchRank("mounts", pad)).toBeNull();
    expect(matchRank("pad sums", pad)).toBe(7);
  });

  it("finds words of the title in any order before words found here and there", () => {
    expect(matchRank("pad number", pad)).toBe(2.5);
    expect(matchRank("pad enter", pad)).toBe(6);
  });

  it("leaves out the small words of a question", () => {
    const leave: Matchable = { title: "Delete the line" };
    expect(matchRank("delete the line", leave)).toBe(0);
    expect(matchRank("delete line", leave)).toBe(0.1);
    expect(matchRank("how do I delete a line", leave)).toBe(0.1);
    // Nothing but small words: then they count.
    expect(matchRank("how to", item("How to practise"))).toBe(1);
  });

  it("compares keys as they are written", () => {
    const vim: Matchable = { title: "Change a word", keys: ["ciw"] };
    expect(matchRank("ciw", vim)).toBe(0);
    expect(matchRank("CIW", vim)).toBeNull();
    expect(matchRank("ci", vim)).toBeNull();
    expect(matchRank("@", { title: "@ # $", keys: ["@", "#", "$"] })).toBe(0);
    expect(matchRank("@", item("Stats"))).toBeNull();
    for (const query of ["ctrl r", "Ctrl-r", "ctrl+R", "<C-r>", "^r"]) expect(matchRank(query, { title: "Redo", keys: ["Ctrl-r"] }), query).toBe(0);
  });

  it("lets the topic be said with the words, or left out", () => {
    const undo: Matchable = { title: "Undo", topic: "vim" };
    expect(matchRank("undo", undo)).toBe(0);
    expect(matchRank("vim undo", undo)).toBeLessThan(1);
    expect(matchRank("how to undo in vim", undo)).toBeLessThan(1);
    expect(matchRank("vim", undo)).toBe(4);
    expect(matchRank("vim undo", item("Undo"))).toBeNull();
  });
});

describe("filterByQuery", () => {
  const list = [item("Restart"), item("Test start"), item("Stats"), item("Ocean", "Theme"), item("Start")];

  it("returns everything, in the given order, for an empty query", () => {
    expect(filterByQuery(list, "")).toEqual(list);
  });

  it("puts the exact start first and drops what does not match", () => {
    // "sta": Start and Stats begin with it (rank 1, kept in list order),
    // Test start has a word that begins with it (2), Restart only contains it (3).
    expect(titles(filterByQuery(list, "sta"))).toEqual(["Stats", "Start", "Test start", "Restart"]);
  });

  it("puts an exact title above a title that merely starts with the query", () => {
    expect(titles(filterByQuery(list, "start"))).toEqual(["Start", "Test start", "Restart"]);
  });

  it("keeps the given order among equal matches", () => {
    const themes = [item("Ember", "Theme"), item("Paper", "Theme"), item("Theme editor"), item("Ocean", "Theme")];
    expect(titles(filterByQuery(themes, "theme"))).toEqual(["Theme editor", "Ember", "Paper", "Ocean"]);
  });

  const quiet = (title: string, more: Partial<Matchable> = {}): Matchable => ({ title, quiet: true, ...more });

  it("shows the quiet ones only when something is typed, in their turn, and after the others when both fit as well", () => {
    const all: Matchable[] = [quiet("Start again"), quiet("Stats"), ...list];
    expect(filterByQuery(all, "")).toEqual(list);
    expect(filterByQuery(all, "start").map((i) => i.title)).toEqual(["Start", "Start again", "Test start", "Restart"]);
    const [first, second] = filterByQuery(all, "stats");
    expect([first.quiet, second.quiet]).toEqual([undefined, true]);
  });

  it("shows no more than a handful of the quiet ones", () => {
    const many = Array.from({ length: 30 }, (_, i) => quiet(`Lesson ${i + 1}`));
    const loud: Matchable[] = Array.from({ length: 12 }, (_, i) => item(`Lesson theme ${i + 1}`));
    expect(filterByQuery(many, "lesson")).toHaveLength(MOST_QUIET);
    // The others were always all there, and still are.
    expect(filterByQuery([...many, ...loud], "lesson").filter((i) => !i.quiet)).toHaveLength(12);
  });

  it("keeps the main pages on top while only a few letters are typed", () => {
    const all: Matchable[] = [quiet("Vi"), quiet("Set of keys"), { title: "Settings", menu: true }, { title: "Vim", menu: true }];
    expect(filterByQuery(all, "vi").map((i) => i.title)).toEqual(["Vim", "Vi"]);
    expect(filterByQuery(all, "set").map((i) => i.title)).toEqual(["Settings", "Set of keys"]);
    // A whole word is a choice of its own.
    expect(filterByQuery([quiet("Sett"), ...all], "sett")[0].title).toBe("Sett");
  });

  it("answers one or two letters with the quiet ones only when they are its name or its keys", () => {
    const all: Matchable[] = [quiet("Dot drill"), quiet("Delete the line", { keys: ["dd"] }), quiet("D and K", { keys: ["d", "k"] }), item("Midnight")];
    expect(filterByQuery(all, "d").map((i) => i.title)).toEqual(["D and K"]);
    expect(filterByQuery(all, "dd").map((i) => i.title)).toEqual(["Delete the line"]);
  });

  it("forgives one slip in a word, only when nothing else is found", () => {
    const all = [item("Punctuation"), item("Certificate"), item("Quit"), item("Quite")];
    // A letter left out, two swapped, one wrong, one too many.
    for (const [query, title] of [["puncuation", "Punctuation"], ["certifciate", "Certificate"], ["cartificate", "Certificate"], ["ccertificate", "Certificate"]]) {
      expect(filterByQuery(all, query).map((i) => i.title), query).toEqual([title]);
    }
    expect(filterByQuery(all, "quite").map((i) => i.title)).toEqual(["Quite"]);
    expect(filterByQuery(all, "zzzz")).toEqual([]);
    // Short words are too easy to mistake for one another.
    expect(filterByQuery([item("Test")], "tet")).toEqual([]);
  });
});
