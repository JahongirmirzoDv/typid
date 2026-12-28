import { describe, expect, it } from "vitest";
import { VIM_HABITS, waysOf } from "@/content/vim/habits";
import { VIM_SKILLS, vimSkill } from "@/content/vim/skills";
import type { VimTask } from "@/content/vim/types";
import { advise, findHabits, SEEN_HABITS } from "./coach";
import { createVim } from "./index";
import { parseKeys } from "./keys";

const ALL = new Set(VIM_SKILLS.map((s) => s.id));
const seen = (start: string, keys: string, met: ReadonlySet<string> = ALL) => findHabits(createVim(start), parseKeys(keys), met).map((h) => h.id);

/** For each habit: keys that show it, and keys close to it that do not. */
const CASES: Record<string, { text: string; yes: string[]; no: string[] }> = {
  "steps-sideways": { text: "one two three four five", yes: ["lllll", "wwhhhh$hhhhh"], no: ["llll", "9l", "llllhhhh"] },
  "steps-down": { text: "a\nb\nc\nd\ne\nf\ng\nh", yes: ["jjjjj", "Gkkkkk"], no: ["jjjj", "5j"] },
  "arrow-keys": { text: "one two\nthree", yes: ["<Right><Right><Down>"], no: ["<Right>l<Right>"] },
  "arrows-typing": { text: "one two", yes: ["wa<Left><Left><Left>x<Esc>"], no: ["wax<Left>x<Left><Esc>"] },
  "many-words": { text: "a b c d e f g h", yes: ["wwww", "$bbbbb"], no: ["www", "4w", "wwbb"] },
  "delete-one-by-one": { text: "one two three", yes: ["xxxx"], no: ["xxx", "4x"] },
  "lines-one-by-one": { text: "a\nb\nc\nd\ne", yes: ["dddddd"], no: ["dddd", "3dd"] },
  "backspace-typing": { text: "one two three", yes: ["A<BS><BS><BS><BS><BS>x<Esc>"], no: ["Aab<BS><BS>x<Esc>"] },
  "end-then-append": { text: "one two", yes: ["$ax<Esc>"], no: ["$ix<Esc>", "Ax<Esc>"] },
  "start-then-insert": { text: "one ▮two", yes: ["^ix<Esc>", "0ix<Esc>"], no: ["0ax<Esc>", "Ix<Esc>"] },
  "end-then-enter": { text: "one\ntwo", yes: ["A<CR>x<Esc>"], no: ["Ax<CR>y<Esc>", "ox<Esc>"] },
  "up-then-open": { text: "one\n▮two", yes: ["kox<Esc>"], no: ["kOx<Esc>", "ox<Esc>"] },
  "delete-then-insert": { text: "one two three", yes: ["dwix <Esc>", "wdiwix<Esc>"], no: ["ddix<Esc>", "dwx", "cwx<Esc>"] },
  "delete-end-append": { text: "one ▮two three", yes: ["Dax<Esc>", "d$ax<Esc>"], no: ["Cx<Esc>", "dwax<Esc>"] },
  "back-then-word": { text: "one tw▮o three", yes: ["bcwx<Esc>", "bdw"], no: ["ciwx<Esc>", "bd$", "dw"] },
  "find-same-again": { text: "a, b, c, d", yes: ["f,f,"], no: ["f,;", "f,fb", "f,t,"] },
  "find-then-back": { text: "one, two", yes: ["f,hx"], no: ["t,x", "f,lx"] },
  "select-then-act": { text: "one two (three)", yes: ["viwd", "f(lvi(cx<Esc>"], no: ["diw", "ved", "viw<Esc>"] },
  "lines-then-delete": { text: "a\nb\nc\nd", yes: ["Vjjd", "Vjy"], no: ["Vd", "3dd", "Vjj<Esc>"] },
  "same-change-again": { text: "a red red red car", yes: ["wciwx<Esc>wciwx<Esc>"], no: ["wciwx<Esc>w.", "wciwx<Esc>wciwy<Esc>", "dwdw"] },
  "same-change-many": { text: "a a a a a a", yes: ["/a<CR>rbn.n.n.n."], no: ["/a<CR>rbn.n.", "rbw.w.w.w."] },
  "type-the-search": { text: "sum is sum", yes: ["/sum<CR>"], no: ["/is<CR>", "*"] },
  "lost-copy": { text: "one\ntwo\nthree", yes: ["yyjddpu"], no: ["yyjdd\"0p", "yyjpu", "ddpu"] },
};

describe("findHabits", () => {
  it.each(Object.entries(CASES))("sees %s, and not what only looks like it", (id, { text, yes, no }) => {
    for (const keys of yes) expect([keys, seen(text, keys).includes(id)]).toEqual([keys, true]);
    for (const keys of no) expect([keys, seen(text, keys).includes(id)]).toEqual([keys, false]);
  });

  it("knows every habit of the list but the one that keys do not show", () => {
    expect(VIM_HABITS.map((h) => h.id).filter((id) => !SEEN_HABITS.includes(id))).toEqual(["undo-too-far"]);
    expect(Object.keys(CASES).sort()).toEqual([...SEEN_HABITS].sort());
  });

  it("is silent about commands that were not met yet", () => {
    expect(seen("one two three", "xxxx", new Set(["delete-char"]))).toEqual([]);
    expect(seen("one two three", "xxxx", new Set(["delete-move"]))).toEqual(["delete-one-by-one"]);
  });

  it("does not blame a recording for the keys it plays", () => {
    expect(seen("one two three four", "qalq5@a")).toEqual([]);
  });
});

describe("what the coach says for each short way", () => {
  it("is about commands of the course, and its keys are theirs", () => {
    for (const habit of VIM_HABITS) {
      for (const [id, say] of waysOf(habit)) {
        const skill = vimSkill(id);
        expect(skill, `${habit.id}: ${id}`).toBeDefined();
        for (const [, key] of say.matchAll(/`([^`]+)`/g)) expect(`${skill!.keys} ${skill!.does}`, `${habit.id}: ${say}`).toContain(key);
      }
    }
  });

  it("has words for every command that replaces a habit", () => {
    for (const habit of VIM_HABITS) expect(waysOf(habit).map(([id]) => id), habit.id).toEqual(expect.arrayContaining([...habit.skills]));
  });
});

describe("advise", () => {
  const task: VimTask = { say: "", start: "▮one two three", goal: "three", best: "2dw", skills: ["count-operator"] };
  const ask = (t: VimTask, keys: string, met: ReadonlySet<string> = ALL) => advise(t, parseKeys(keys), met);

  it("says nothing after a good try", () => {
    expect(ask(task, "2dw")).toBeNull();
    // Four keys against three: near, and no habit in it.
    expect(ask(task, "dwdw")).toBeNull();
  });

  it("names the slow habit and gives the short way", () => {
    expect(ask(task, "xxxxxxxx")).toMatchObject({ kind: "habit", habit: "delete-one-by-one", keys: "2dw" });
  });

  it("gives the reason of the task when there is no habit in it", () => {
    // vwe<Esc>gg are 6 keys, and the : line has 14 with its <CR>.
    const long = "vwe<Esc>gg:s/one two //<CR>";
    expect(ask(task, long)).toEqual({ kind: "shorter", keys: "2dw", say: "You used 20 keys. There is a way with 3." });
    expect(ask({ ...task, why: "A number does it twice." }, long)?.say).toBe("A number does it twice.");
  });

  it("counts the keys it shows, not those of a longer good answer", () => {
    // 2dw has three keys. d2wi<Esc> is good enough too, with five.
    const long = "vwe<Esc>gg:s/one two //<CR>";
    expect(ask({ ...task, also: ["d2wi<Esc>"] }, long)?.say).toBe("You used 20 keys. There is a way with 3.");
  });

  it("names only a command that is in the keys it shows", () => {
    // Nine steps, and the short way is a search: no word about w, b or f.
    const far: VimTask = { say: "", start: "▮one two three", goal: "one two t▮hree", best: "/hree<CR>", skills: ["search"] };
    const said = ask(far, "lllllllll");
    expect(said).toMatchObject({ kind: "habit", habit: "steps-sideways", keys: "/hree<CR>" });
    expect(said!.say).toContain("`/`");
    expect(said!.say).not.toMatch(/\b[wbf]\b/);
    expect(ask({ ...far, best: "fh" }, "lllllllll")!.say).toContain("`f`");
  });

  it("does not name the command that had begun before the task", () => {
    // The box opens while A is typing. The short way has no A in it.
    const typing: VimTask = { say: "", start: "one▮", before: "A two", goal: "one six", best: "<C-w>six<Esc>", skills: ["insert-delete-word"] };
    const said = ask(typing, "<Esc>hhhhhllllxxxasix<Esc>", new Set(["hjkl", "word-forward", "append-line"]));
    expect(said).toMatchObject({ kind: "shorter" });
  });

  it("names no command that was not met, and then says only how short it can be", () => {
    // Known: w. The short way is f, which comes later.
    const task: VimTask = { say: "", start: "▮one two three", goal: "one two t▮hree", best: "fh", skills: ["find"] };
    expect(ask(task, "lllllllll", new Set(["hjkl", "word-forward"]))).toEqual({ kind: "shorter", keys: "fh", say: "You used 9 keys. There is a way with 2." });
  });

  it("speaks about the slow way that has a better one here, also when another one was longer", () => {
    // Six steps down and five x: the short way walks down as well, but deletes the word at once.
    const task: VimTask = { say: "", start: "a\n▮b\nc\nd\ne\nf\ngreen tea", goal: "a\nb\nc\nd\ne\nf\n tea", best: "Gdw", skills: ["delete-move"] };
    const near = new Set(["hjkl", "count-move", "delete-move"]);
    expect(ask(task, "kjjjjjjxxxxx", near)).toMatchObject({ kind: "habit", habit: "delete-one-by-one" });
  });

  it("does not blame a habit that the good answer has too", () => {
    const steps: VimTask = { ...task, start: "▮abcdefgh", goal: "abcde▮fgh", best: "lllll", skills: ["hjkl"] };
    expect(ask(steps, "lllllllhh")).toMatchObject({ kind: "shorter" });
  });
});
