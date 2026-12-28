import { describe, expect, it } from "vitest";
import { TypingSession } from "./session";
import { computeStats, replay } from "./stats";
import { session, tokens, type } from "./testing";
import type { Token, WordSource } from "./types";

describe("typing a word", () => {
  it("starts on the first character and records it", () => {
    const s = session("cat dog");
    expect(s.status).toBe("idle");
    s.input("c", 1000);
    expect(s.status).toBe("running");
    expect(s.startedAt).toBe(1000);
    expect(s.words[0].typed).toBe("c");
    expect(s.expected()).toBe("a");
  });

  it("moves to the next word on space", () => {
    const s = session("cat dog");
    type(s, "cat ");
    expect(s.wordIndex).toBe(1);
    expect(s.words[0].committed).toBe(true);
    expect(s.expected()).toBe("d");
  });

  it("expects the separator once the word is fully typed", () => {
    const s = session("cat\ndog");
    type(s, "cat");
    expect(s.expected()).toBe("\n");
  });

  it("ignores a space before any letter of the word is typed", () => {
    const s = session("cat dog");
    const u = s.input(" ", 0);
    expect(u.accepted).toBe(false);
    expect(s.status).toBe("idle");
    expect(s.log).toHaveLength(0);
  });

  it("keeps a wrong letter and marks the word dirty in continue mode", () => {
    const s = session("cat dog");
    s.input("c", 0);
    const u = s.input("x", 100);
    expect(u.dirty).toEqual([0]);
    expect(s.words[0].typed).toBe("cx");
    expect(s.log[1]).toMatchObject({ type: "char", expected: "a", typed: "x", correct: false });
  });

  it("submits an unfinished word on space and counts the missing letters", () => {
    const s = session("cat dog");
    type(s, "c ");
    expect(s.wordIndex).toBe(1);
    expect(s.log[1]).toMatchObject({ type: "sep", correct: false, missed: 2 });
  });

  it("accepts extra letters past the end of a word, up to maxExtra", () => {
    const s = session("cat dog", { maxExtra: 2 });
    type(s, "catxyz");
    expect(s.words[0].typed).toBe("catxy");
    expect(s.log.filter((e) => e.type === "char")).toHaveLength(5);
  });

  it("does not let Enter stand in for a space", () => {
    const s = session("cat dog");
    type(s, "cat");
    const u = s.input("\n", 400);
    expect(u.blocked).toBe(true);
    expect(s.wordIndex).toBe(0);
  });
});

describe("a character that is two units long, such as an emoji", () => {
  it("is one letter in the word, and one Backspace takes it out", () => {
    const s = session("cat dog");
    type(s, "c😀");
    expect(s.words[0].typed).toHaveLength(2);
    s.backspace(300);
    expect(s.words[0].typed).toBe("c");
    expect(s.expected()).toBe("a");
  });

  it("does not stop the counting when it is the last key of the run", () => {
    for (const keys of ["😀", "c😀", "cat d😀", "cat do😀😀"]) {
      const s = session("cat dog");
      type(s, keys);
      const stats = computeStats(s.record());
      // One slip for each emoji, whatever came before it.
      expect(stats.slips, keys).toBe(keys.endsWith("😀😀") ? 2 : 1);
    }
  });
});

describe("stop on letter", () => {
  it("rejects a wrong key without moving the caret", () => {
    const s = session("cat dog", { onError: "stopLetter" });
    s.input("c", 0);
    const u = s.input("x", 100);
    expect(u.blocked).toBe(true);
    expect(s.words[0].typed).toBe("c");
    expect(s.expected()).toBe("a");
    expect(s.log[1]).toMatchObject({ type: "blocked", typed: "x", expected: "a" });
  });

  it("rejects a letter typed where the space belongs", () => {
    const s = session("cat dog", { onError: "stopLetter" });
    type(s, "cat");
    const u = s.input("d", 400);
    expect(u.blocked).toBe(true);
    expect(s.log.at(-1)).toMatchObject({ type: "blocked", expected: " " });
  });

  it("rejects a space typed in the middle of a word", () => {
    const s = session("cat dog", { onError: "stopLetter" });
    type(s, "ca ");
    expect(s.wordIndex).toBe(0);
    expect(s.log.at(-1)).toMatchObject({ type: "blocked", typed: " ", expected: "t" });
  });

  it("marks only the first try at a position as a first attempt", () => {
    const s = session("cat", { onError: "stopLetter" });
    type(s, "xyc");
    expect(s.log.map((e) => ("first" in e ? e.first : null))).toEqual([true, false, false]);
  });
});

describe("stop on word", () => {
  it("keeps wrong letters but refuses to leave a wrong word", () => {
    const s = session("cat dog", { onError: "stopWord" });
    type(s, "cxt ");
    expect(s.words[0].typed).toBe("cxt");
    expect(s.wordIndex).toBe(0);
    type(s, "<<at ", 1000);
    expect(s.wordIndex).toBe(1);
  });

  describe("with backspace off", () => {
    it("still lets the current word be fixed, so the run can be finished", () => {
      const s = session("have a", { onError: "stopWord", backspace: "off" });
      type(s, "xave"); // x@0 for h, then a@100 v@200 e@300
      expect(s.input(" ", 400)).toMatchObject({ blocked: true });
      expect(s.wordIndex).toBe(0);
      // Deleting the whole word, then one letter at a time.
      expect(s.backspace(500, true).accepted).toBe(true);
      expect(s.words[0].typed).toBe("");
      type(s, "hx", 600); // h@600, x@700
      expect(s.backspace(800).accepted).toBe(true);
      expect(s.words[0].typed).toBe("h");
      type(s, "ave a", 900);
      expect(s.status).toBe("finished");
    });

    it("runs under the current-word rule, and says so in its options", () => {
      const s = session("cat dog", { onError: "stopWord", backspace: "off" });
      expect(s.options).toMatchObject({ onError: "stopWord", backspace: "currentWord" });
      type(s, "cat ");
      // Nothing to delete in "dog" yet, and "cat" is behind: backspace does nothing.
      expect(s.backspace(400).accepted).toBe(false);
      expect(s.wordIndex).toBe(1);
    });

    it("leaves backspace off under the other mistake rules, where no word can trap the typist", () => {
      for (const onError of ["continue", "stopLetter"] as const) {
        const s = session("cat dog", { onError, backspace: "off" });
        expect(s.options.backspace).toBe("off");
        type(s, "cx<at dog");
        // continue: "cxat" is sent wrong and typing goes on. stopLetter: the x was never added.
        expect(s.log.some((e) => e.type === "delete")).toBe(false);
        expect(s.wordIndex).toBe(1);
      }
    });
  });
});

describe("backspace", () => {
  it("removes the last character of the current word", () => {
    const s = session("cat dog");
    type(s, "cx<");
    expect(s.words[0].typed).toBe("c");
    expect(s.log.at(-1)).toMatchObject({ type: "delete", word: 0, pos: 1, count: 1 });
  });

  it("re-enters the previous word when it was wrong", () => {
    const s = session("cat dog");
    type(s, "cxt <");
    expect(s.wordIndex).toBe(0);
    expect(s.words[0].committed).toBe(false);
    expect(s.words[0].typed).toBe("cxt");
  });

  it("does not re-enter a previous word that was correct", () => {
    const s = session("cat dog");
    type(s, "cat <");
    expect(s.wordIndex).toBe(1);
  });

  it("stays inside the current word under the currentWord rule", () => {
    const s = session("cat dog", { backspace: "currentWord" });
    type(s, "cxt <");
    expect(s.wordIndex).toBe(1);
  });

  it("does nothing when backspace is off", () => {
    const s = session("cat dog", { backspace: "off" });
    type(s, "cx<");
    expect(s.words[0].typed).toBe("cx");
  });

  it("deletes the whole current word with a word-delete", () => {
    const s = session("cat dog");
    type(s, "cat do");
    s.backspace(700, true);
    expect(s.words[1].typed).toBe("");
    expect(s.log.at(-1)).toMatchObject({ type: "delete", word: 1, pos: 0, count: 2 });
  });

  it("marks a retyped position as not a first attempt", () => {
    const s = session("cat");
    type(s, "x<c");
    const chars = s.log.filter((e) => e.type === "char");
    expect(chars.map((e) => e.first)).toEqual([true, false]);
  });
});

describe("ending", () => {
  it("finishes a fixed text as soon as the last word is typed correctly", () => {
    const s = session("cat dog");
    const u = type(s, "cat do") && s.input("g", 700);
    expect(u).toMatchObject({ ended: "finished" });
    expect(s.status).toBe("finished");
    expect(s.endedAt).toBe(700);
  });

  it("waits for a separator when the last word is wrong", () => {
    const s = session("cat dog");
    type(s, "cat dox");
    expect(s.status).toBe("running");
    s.input(" ", 900);
    expect(s.status).toBe("finished");
  });

  it("finishes a timed session on the tick that reaches the limit, at the exact limit", () => {
    const s = session("cat dog cat dog", { end: { kind: "time", seconds: 15 } });
    s.input("c", 1000);
    expect(s.tick(15999).ended).toBeNull();
    expect(s.tick(16040).ended).toBe("finished");
    expect(s.endedAt).toBe(16000);
  });

  it("ignores input after the session has ended", () => {
    const s = session("cat");
    type(s, "cat");
    const u = s.input("x", 999);
    expect(u.accepted).toBe(false);
    expect(s.words[0].typed).toBe("cat");
  });

  it("can be finished by hand when it has no end rule", () => {
    const s = session("cat dog", { end: { kind: "never" } });
    type(s, "cat d");
    expect(s.status).toBe("running");
    s.finish(5000);
    expect(s.status).toBe("finished");
    expect(s.endedAt).toBe(5000);
  });
});

describe("word sources", () => {
  function endless(): WordSource {
    let n = 0;
    return { next: (count) => Array.from({ length: count }, (): Token => ({ text: `w${n++}`, sep: " " })) };
  }

  it("takes exactly the requested number of words and ends on the last", () => {
    const s = new TypingSession(endless(), { end: { kind: "words", count: 3 } });
    expect(s.words).toHaveLength(3);
    expect(s.words[2].sep).toBe("");
    type(s, "w0 w1 w2");
    expect(s.status).toBe("finished");
  });

  it("keeps appending words ahead of the typist in a timed session", () => {
    const s = new TypingSession(endless(), { end: { kind: "time", seconds: 60 } });
    const before = s.words.length;
    let appended = 0;
    let t = 0;
    for (let i = 0; i < before; i++) {
      for (const ch of `w${i} `) appended += s.input(ch, (t += 50)).appended;
    }
    expect(appended).toBeGreaterThan(0);
    expect(s.words.length).toBe(before + appended);
    expect(s.expected()).not.toBeNull();
  });

  /** Hands out `words` at most `perCall` at a time, then empty batches for ever. */
  function finite(words: string[], perCall: number): WordSource {
    let at = 0;
    return {
      next: (count) => {
        const batch = words.slice(at, at + Math.min(count, perCall));
        at += batch.length;
        return batch.map((text): Token => ({ text, sep: " " }));
      },
    };
  }

  it("ends on its only word when the source gives one word and then runs dry", () => {
    const s = new TypingSession(finite(["hello"], 1), { end: { kind: "text" } });
    type(s, "hello"); // 0..400: the session cannot know yet that nothing follows
    expect(s.status).toBe("running");
    const u = s.input(" ", 500);
    // Nothing came after "hello", so it was the last word and the run is over.
    expect(u).toMatchObject({ accepted: true, appended: 0, ended: "finished" });
    expect(s.status).toBe("finished");
    expect(s.endedAt).toBe(500);
    expect(s.wordIndex).toBe(0);
    expect(s.words).toHaveLength(1);
  });

  it("never points past the last word, whatever is pressed after a source runs dry", () => {
    const s = new TypingSession(finite(["hello"], 1), { end: { kind: "time", seconds: 60 } });
    type(s, "hello ");
    expect(s.words[s.wordIndex]).toBeDefined();
    expect(() => s.backspace(700)).not.toThrow();
    expect(() => s.backspace(800, true)).not.toThrow();
    expect(s.input("x", 900).accepted).toBe(false);
  });

  it("ends on the last word of a source that hands out one word at a time", () => {
    const s = new TypingSession(finite(["one", "two", "three"], 1), { end: { kind: "text" } });
    type(s, "one two three ");
    expect(s.status).toBe("finished");
    expect(s.wordIndex).toBe(2);
    expect(s.words.map((w) => w.typed)).toEqual(["one", "two", "three"]);
  });
});

describe("failing", () => {
  it("fails on the first wrong keystroke under anyError", () => {
    const s = session("cat dog", { fail: "anyError" });
    s.input("c", 0);
    const u = s.input("x", 100);
    expect(u.ended).toBe("failed");
    expect(s.status).toBe("failed");
  });

  it("fails when a wrong word is submitted under wordError", () => {
    const s = session("cat dog", { fail: "wordError" });
    type(s, "cxt");
    expect(s.status).toBe("running");
    s.input(" ", 400);
    expect(s.status).toBe("failed");
  });
});

describe("the word in the log", () => {
  it("comes with every letter, taken or refused, so that a slip can be read from the log alone", () => {
    const s = session("the cat", { onError: "stopLetter" });
    type(s, "te");
    expect(s.log).toMatchObject([
      { type: "char", typed: "t", target: "the" },
      { type: "blocked", typed: "e", target: "the" },
    ]);
  });
});

describe("the log is the source of truth", () => {
  it("rebuilds the exact word state by replaying the log", () => {
    const s = session("the quick brown fox jumps");
    type(s, "teh< <<he quikc <<ck bro wn<<<<<<own fox ju");
    const rebuilt = replay(tokens("the quick brown fox jumps"), s.log);
    expect(rebuilt.wordIndex).toBe(s.wordIndex);
    expect(rebuilt.words.map((w) => [w.typed, w.committed, w.sepTyped])).toEqual(
      s.words.map((w) => [w.typed, w.committed, w.sepTyped]),
    );
  });
});
