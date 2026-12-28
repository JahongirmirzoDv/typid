import { describe, expect, it } from "vitest";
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

  it("shows a way when it is asked for, from where the cursor is now, and that counts as help", () => {
    const trial = new HopTrial(round, met, 0);
    trial.press("w", 0);
    expect(trial.showWay()).toHaveLength(2);
    const hop = play(trial, "fn", 100)!;
    expect(hop.result.helped).toBe(true);
    expect(hop.result.hint).toBe("prompted");
  });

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
