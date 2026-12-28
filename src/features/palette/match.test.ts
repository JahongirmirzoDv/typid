import { describe, expect, it } from "vitest";
import { filterByQuery, matchRank, normalize } from "./match";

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

  it("keeps the quiet ones for when something is typed, and after all others", () => {
    const quiet = { ...item("Start again"), quiet: true };
    const all = [quiet, ...list];
    expect(filterByQuery(all, "")).toEqual(list);
    // "Start again" would come before "Test start" by rank.
    expect(titles(filterByQuery(all, "sta"))).toEqual(["Stats", "Start", "Test start", "Restart", "Start again"]);
    expect(titles(filterByQuery(all, "again"))).toEqual(["Start again"]);
  });
});
