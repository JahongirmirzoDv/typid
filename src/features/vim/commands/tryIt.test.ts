import { describe, expect, it } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { skillsUsed } from "@/content/vim/match";
import { parseKeys } from "@/engine/vim/keys";
import { createVim, run } from "@/engine/vim/index";
import { parseMarked } from "@/engine/vim/marked";
import { canTry, follow, keysFor, textFor } from "./tryIt";

const TRIED = VIM_SKILLS.filter(canTry);

describe("textFor", () => {
  it("has a text for every command the box can do", () => {
    expect(VIM_SKILLS.filter((s) => !canTry(s)).every((s) => s.cards)).toBe(true);
  });

  it.each(TRIED.map((s) => [s.id, s] as const))("%s: its keys do something on it, and nothing fails", (_id, skill) => {
    const { events, state } = run(createVim(textFor(skill)), keysFor(skill));
    const commands = events.filter((e) => e.type === "command");
    expect(commands.filter((e) => e.failed).map((e) => e.name)).toEqual([]);
    // What a recording proves on a second text is not in the events.
    if (skill.id !== "macro-recipe") expect([...skillsUsed(events)]).toContain(skill.id);
    expect(state.recording).toBeNull();
    expect(state.pending).toBe("");
  });

  it.each(TRIED.map((s) => [s.id, s] as const))("%s: the learner can see that it did something", (id, skill) => {
    const text = textFor(skill);
    const start = createVim(text);
    let state = start;
    let seen = false;
    for (const key of parseKeys(keysFor(skill))) {
      state = run(state, key === "<" ? "<lt>" : key).state;
      const moved = state.cursor.line !== start.cursor.line || state.cursor.col !== start.cursor.col || state.top !== start.top;
      seen ||= moved || state.lines.join("\n") !== start.lines.join("\n") || state.mode !== "normal" || state.output.length > 0 || state.message !== "" || state.pending !== "";
    }
    expect(seen, id).toBe(true);
  });

  it("fits the box on a phone", () => {
    for (const skill of TRIED) {
      const { lines } = parseMarked(textFor(skill));
      for (const line of lines) expect([...line].length, skill.id).toBeLessThanOrEqual(44);
    }
  });
});

describe("follow", () => {
  const keys = parseKeys("ciwx<Esc>");

  it("counts the keys of the command that were pressed one after another", () => {
    expect(["c", "i", "w", "x", "<Esc>"].reduce((at, key) => follow(keys, at, key), 0)).toBe(5);
  });

  it("begins again after another key, and that key may be its first", () => {
    expect(follow(keys, 2, "j")).toBe(0);
    expect(follow(keys, 2, "c")).toBe(1);
  });

  it("begins again after the last", () => {
    expect(follow(keys, 5, "c")).toBe(1);
    expect(follow(keys, 5, "j")).toBe(0);
  });

  it("takes any letters where the command lets you type", () => {
    // "ciwx": the x stands for whatever the learner types.
    expect(follow(keys, 3, "b", true)).toBe(3);
    expect(follow(keys, 3, "<Esc>", true)).toBe(5);
  });
});
