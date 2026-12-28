import { describe, expect, it } from "vitest";
import { VIM_SKILLS } from "@/content/vim/skills";
import { VIM_UNITS } from "@/content/vim/units";
import { createRng } from "@/engine/rng";
import { makeHop } from "@/engine/vim/generate";
import { parseKeys } from "@/engine/vim/keys";
import type { HopRound } from "@/engine/vim/generate.types";
import { HopTrial, stopsOf } from "./hopTrial";

const lines = ["The bus leaves at nine.", "", "Please bring water,", "a hat and good shoes."];
const round: HopRound = {
  start: ["▮The bus leaves at nine.", ...lines.slice(1)].join("\n"),
  // n of nine, a of and, T of The.
  targets: [{ line: 0, col: 18 }, { line: 3, col: 6 }, { line: 0, col: 0 }],
};
const met = new Set(["hjkl", "word-forward", "word-back", "word-end", "line-start", "line-end", "file-ends", "find", "count-move"]);

/** Keys 100 ms apart, the first at `at`. */
function play(trial: HopTrial, keys: string, at: number) {
  let last = null as ReturnType<HopTrial["press"]>;
  for (const [i, key] of parseKeys(keys).entries()) last = trial.press(key, at + 100 * i);
  return last;
}

describe("HopTrial", () => {
  it("ends a hop when the cursor is on the letter, with the way that was taken beside the best one", () => {
    const trial = new HopTrial(round, met, 0);
    const hop = play(trial, "wwww", 5000)!;
    expect(hop.keys.join("")).toBe("wwww");
    expect(hop.at).toBe(0);
    // $ is the full stop at the end, and b goes back to the n of nine. fn is as short.
    expect(["$b", "fn"]).toContain(hop.best!.join(""));
    expect(hop.rating).toBe("near");
    // The clock starts at the first key: three pauses of 100 ms.
    expect(hop.ms).toBe(300);
    expect(hop.waitMs).toBe(5000);
    expect(trial.target).toEqual(round.targets[1]);
  });

  it("starts the next clock when the letter before was reached", () => {
    const trial = new HopTrial(round, met, 0);
    play(trial, "fn", 1000);
    const hop = play(trial, "G0ww", 9000)!;
    expect(hop.waitMs).toBe(9000 - 1100);
    expect(hop.ms).toBe(300);
    expect(hop.keys).toHaveLength(4);
  });

  it("does not end while a command is half typed, or in another mode", () => {
    const at: HopRound = { start: "one ▮two", targets: [{ line: 0, col: 0 }] };
    const trial = new HopTrial(at, met, 0);
    expect(play(trial, "v0", 0)).toBeNull();
    expect(trial.press("<Esc>", 500)).not.toBeNull();
    const second = new HopTrial({ start: "▮one two", targets: [{ line: 0, col: 4 }] }, met, 0);
    expect(play(second, "2", 0)).toBeNull();
  });

  it("keeps the text as it is: a change is taken back at once, and it says so", () => {
    const trial = new HopTrial(round, met, 0);
    expect(trial.press("x", 0)).toBeNull();
    expect(trial.state.lines).toEqual(lines);
    expect(trial.tookBack).toBe(true);
    trial.press("w", 100);
    expect(trial.tookBack).toBe(false);
    trial.press("i", 200);
    expect(trial.state.mode).toBe("normal");
    expect(trial.tookBack).toBe(true);
  });

  it("notes as a task what was done, and never as a miss", () => {
    const trial = new HopTrial(round, met, 0);
    const hop = play(trial, "wwww", 0)!;
    expect(hop.result).toMatchObject({ reached: true, proved: true, helped: false, restarts: 0, hint: "unaided" });
    expect(hop.result.task.skills).toEqual(["word-forward"]);
    // Down three lines from column 18, then twelve steps left to column 6.
    const slow = play(trial, "jjj" + "h".repeat(12), 5000)!;
    expect(slow.rating).toBe("long");
    expect(slow.result.hint).toBe("prompted");
  });

  it("names the commands of the short way that were left out, never the steps", () => {
    const walked = new HopTrial(round, met, 0);
    // The n of nine is 18 steps away. $b and fn both take two keys.
    const [first] = play(walked, "l".repeat(18), 0)!.train;
    expect(["line-end", "find"]).toContain(first);
    // Six words on: w was used, so it is not the news.
    const words = new HopTrial({ start: "▮ab ab ab ab ab ab xb", targets: [{ line: 0, col: 18 }] }, new Set(["hjkl", "word-forward", "line-end"]), 0);
    const hop = play(words, "wwwwww", 0)!;
    // $ is the b at the end, and one step back is the x.
    expect(hop.best!.join("")).toBe("$h");
    expect(hop.train).toEqual(["line-end"]);
  });

  it("names what was shown when a way was asked for", () => {
    const trial = new HopTrial({ start: "▮one two", targets: [{ line: 0, col: 4 }] }, met, 0);
    expect(trial.showWay()).toEqual(["w"]);
    expect(trial.press("w", 0)!.train).toEqual(["word-forward"]);
  });

  it("shows a way when it is asked for, from where the cursor is now, and that counts as help", () => {
    const trial = new HopTrial(round, met, 0);
    trial.press("w", 0);
    expect(trial.showWay()).toHaveLength(2);
    const hop = play(trial, "fn", 100)!;
    expect(hop.result.helped).toBe(true);
    expect(hop.result.hint).toBe("prompted");
  });

  it("begins each hop without the column that j and k would keep from the one before", () => {
    const text = ["The old boat is blue.", "Ask Mei about it.", "It is hers, and she is kind."];
    // The last letter of lines 1 and 2, and the one below it in line 3.
    const targets = [{ line: 0, col: 20 }, { line: 1, col: 16 }, { line: 2, col: 16 }];
    const trial = new HopTrial({ start: `▮${text.join("\n")}`, targets }, new Set(["hjkl", "line-end"]), 0);
    trial.press("$", 0);
    trial.press("j", 1000);
    expect(trial.at).toBe(2);
    // After a $ Vim would go to the end of line 3.
    expect(trial.showWay()).toEqual(["j"]);
    expect(trial.press("j", 2000)).not.toBeNull();
  });

  it("shows only ways that arrive, in many rounds and after any wandering", () => {
    const taught = (...stages: string[]) => new Set(VIM_UNITS.filter((u) => stages.includes(u.stage)).flatMap((u) => u.teaches));
    const learners = [new Set(["hjkl", "word-forward", "word-back", "line-end"]), taught("start", "move"), taught("start", "move", "type", "grammar", "aim"), new Set(VIM_SKILLS.map((s) => s.id))];
    // Many of them leave something behind: a column to keep, a half page of another size, a window that has moved, an option.
    const wander = ["$", "j", "k", "$j", "$k", "jj", "w", "b", "e", "0", "G", "gg", "}", "fe", ";", "/e<CR>", "n", "*", "3<C-d>", "2<C-u>", "<C-e>", "zt", "L", "v$<Esc>", "Vj<Esc>", ":set ic<CR>", "mam", "x", "9|", "2", "d"];
    let shown = 0;
    for (let seed = 0; seed < 120; seed++) {
      const rng = createRng(`ways ${seed}`);
      const met = learners[seed % learners.length];
      const trial = new HopTrial(makeHop(rng, met, 12)!, met, 0);
      while (!trial.over) {
        const hop = trial.at;
        const wandered = parseKeys(Array.from({ length: rng.int(4) }, () => rng.pick(wander)).join(""));
        for (const key of wandered) if (trial.at === hop) trial.press(key, 0);
        // It can come to the ring by itself.
        if (trial.at !== hop) continue;
        const { lines, cursor } = trial.state;
        // The way that is shown after a hop begins where the hop began.
        const keys = wandered.length === 0 && rng.next() < 0.5 ? trial.prepare()! : trial.showWay()!;
        const where = `round ${seed}, hop ${hop}: ${wandered.join("")}, then ${keys.join("")} from ${cursor.line},${cursor.col} in\n${lines.join("\n")}`;
        const ends = keys.map((key) => trial.press(key, 0)?.at ?? null);
        expect(ends, where).toEqual([...keys.slice(1).map(() => null), hop]);
        shown++;
      }
    }
    expect(shown).toBeGreaterThan(1000);
  }, 120_000);

  it("is over after the last letter", () => {
    const trial = new HopTrial({ start: "▮one two", targets: [{ line: 0, col: 4 }] }, met, 0);
    trial.press("w", 0);
    expect(trial.over).toBe(true);
    expect(trial.press("w", 1)).toBeNull();
  });
});

describe("stopsOf", () => {
  it("gives the places the cursor comes to, with the keys that lead there", () => {
    expect(stopsOf(lines, { line: 0, col: 0 }, parseKeys("G2wfs"))).toEqual([
      { keys: "G", at: { line: 3, col: 0 } },
      { keys: "2w", at: { line: 3, col: 6 } },
      { keys: "fs", at: { line: 3, col: 15 } },
    ]);
  });
});
