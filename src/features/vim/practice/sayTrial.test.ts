import { describe, expect, it } from "vitest";
import type { SayItem } from "@/engine/vim/generate.types";
import { parseKeys } from "@/engine/vim/keys";
import { SayTrial } from "./sayTrial";

const quotes: SayItem = { say: "Change the text inside the quotes.", start: 'say "hel▮lo" now', best: 'ci"', skills: ["inner-quotes"] };
const say = (item: SayItem, keys: string) => {
  const trial = new SayTrial(item);
  let verdict = null as ReturnType<SayTrial["press"]>;
  for (const key of parseKeys(keys)) verdict = trial.press(key);
  return { trial, verdict };
};

describe("SayTrial", () => {
  it("waits while the command is not finished, and says nothing about the text", () => {
    const { trial, verdict } = say(quotes, "ci");
    expect(verdict).toBeNull();
    expect(trial.keys).toEqual(["c", "i"]);
    expect(trial.start.lines).toEqual(['say "hello" now']);
  });

  it("is right when it leaves what the answer leaves, whatever the keys", () => {
    expect(say(quotes, 'ci"').verdict).toBe("right");
    expect(say(quotes, 'vi"c').verdict).toBe("right");
  });

  it("is wrong as soon as another command has ended, and shows what that did", () => {
    const { trial, verdict } = say(quotes, 'di"');
    expect(verdict).toBe("wrong");
    expect(trial.state.lines).toEqual(['say "" now']);
    expect(trial.didNothing).toBe(false);
    expect(say(quotes, "u").trial.didNothing).toBe(true);
    expect(say(quotes, "cw").verdict).toBe("wrong");
    expect(say(quotes, "w").verdict).toBe("wrong");
  });

  it("is dropped with Esc, and the text is as before", () => {
    const { trial, verdict } = say(quotes, "ca<Esc>");
    expect(verdict).toBe("dropped");
    expect(trial.keys).toEqual([]);
    expect(trial.press("c")).toBeNull();
    expect(trial.press("i")).toBeNull();
    expect(trial.press('"')).toBe("right");
  });

  it("begins where the item begins, and takes Esc where Esc is the answer", () => {
    const leave: SayItem = { say: "Stop typing.", start: "one ▮two", before: "i", best: "<Esc>", skills: ["esc"] };
    expect(new SayTrial(leave).start.mode).toBe("insert");
    expect(say(leave, "<Esc>").verdict).toBe("right");
    expect(say(leave, "x").verdict).toBe("wrong");
    const copy: SayItem = { say: "Copy what is selected.", start: "one ▮two", before: "viw", best: "y", skills: ["visual"] };
    expect(say(copy, "l").verdict).toBeNull();
    expect(say(copy, "y").verdict).toBe("right");
  });

  it("waits for a : line and for a search until Enter", () => {
    const swap: SayItem = { say: "Change a to o on this line.", start: "▮banana", best: ":s/a/o/<CR>", skills: ["substitute"] };
    expect(say(swap, ":s/a/o/").verdict).toBeNull();
    expect(say(swap, ":s/a/o/<CR>").verdict).toBe("right");
  });

  it("knows the answer to show", () => {
    expect(new SayTrial(quotes).answer().lines).toEqual(['say "" now']);
  });
});
