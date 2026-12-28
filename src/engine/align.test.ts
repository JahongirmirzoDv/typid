import { describe, expect, it } from "vitest";
import { align, readLog, type Move, type Reading } from "./align";
import { createRng } from "./rng";
import type { TypingSession } from "./session";
import { computeStats } from "./stats";
import { session, tokens, type } from "./testing";
import type { LogEvent, SessionOptions } from "./types";

/** Moves in short: "right0 wrong1 left2 ..." with the place in the text each one is about. */
function say(moves: readonly Move[]): string {
  return moves.map((m) => `${m.kind}${m.at}`).join(" ");
}

const slipsIn = (moves: readonly Move[]) => moves.filter((m) => m.kind !== "right").length;

describe("align: what was typed against the text", () => {
  it("reads a word that is right letter by letter", () => {
    expect(say(align("the", "the", true))).toBe("right0 right1 right2");
  });

  it("finds each kind of slip once, and keeps the rest of the word right", () => {
    expect(say(align("wxrd", "word", true))).toBe("right0 wrong1 right2 right3");
    expect(say(align("wrd", "word", true))).toBe("right0 left1 right2 right3");
    expect(say(align("woxrd", "word", true))).toBe("right0 right1 extra2 right2 right3");
    expect(say(align("wrod", "word", true))).toBe("right0 swap1 right3");
    // The letter left out may be the last one, or the first.
    expect(say(align("wor", "word", true))).toBe("right0 right1 right2 left3");
    expect(say(align("ord", "word", true))).toBe("left0 right1 right2 right3");
  });

  it("lines a go that stops inside the word up with the best beginning of it", () => {
    expect(say(align("morn", "morning"))).toBe("right0 right1 right2 right3");
    // "mrnin": the o is missing, and the go stops before the g.
    expect(say(align("mrnin", "morning"))).toBe("right0 left1 right2 right3 right4 right5");
    expect(align("", "morning")).toEqual([]);
  });

  it("prefers a plain wrong letter on a tie, as a single wrong key has always been read", () => {
    // "wr" is one slip away from "wo" (a wrong key) and from "wor" (a missing o).
    expect(say(align("wr", "word"))).toBe("right0 wrong1");
    // "hvve": one wrong v, or a missing a and a second v (two slips).
    expect(say(align("hvve", "have", true))).toBe("right0 wrong1 right2 right3");
    expect(say(align("ab", "ba"))).toBe("swap0"); // one swap against two wrong letters
  });

  it("calls a word that was given up half way one slip, whatever is left of it", () => {
    // Space after "ha" of "having": one key pressed too early, not four letters forgotten.
    expect(say(align("ha", "having", true))).toBe("right0 right1 cut2");
    expect(say(align("", "having", true))).toBe("cut0");
  });

  it("counts what is typed past the end letter by letter", () => {
    expect(say(align("theab", "the", true))).toBe("right0 right1 right2 extra3 extra3");
  });

  it("puts a doubled press at the second press, and a missing double at the second letter", () => {
    const doubled = align("worrd", "word", true);
    expect(doubled.map((m) => m.kind)).toEqual(["right", "right", "right", "extra", "right"]);
    // An earlier slip in the word changes nothing about that.
    expect(say(align("xorrd", "word", true))).toBe("wrong0 right1 right2 extra3 right3");
    expect(say(align("xelo", "hello", true))).toBe("wrong0 right1 right2 left3 right4");
  });

  it("agrees with a slow count of every way to line two words up", () => {
    /** Every way, one after the other, with nothing remembered: [slips, how many of them move the letters after them]. */
    const slow = (typed: string, text: string, sent: boolean): [number, number] => {
      const ways: [number, number][] = [];
      const plus = ([a, b]: [number, number], slips: number, moved: number): [number, number] => [a + slips, b + moved];
      if (typed === "") ways.push([sent && text !== "" ? 1 : 0, 0]);
      if (typed !== "" && text !== "") ways.push(plus(slow(typed.slice(1), text.slice(1), sent), typed[0] === text[0] ? 0 : 1, 0));
      if (typed !== "") ways.push(plus(slow(typed.slice(1), text, sent), 1, 1));
      if (text !== "") ways.push(plus(slow(typed, text.slice(1), sent), 1, 1));
      if (typed.length > 1 && text.length > 1 && typed[0] === text[1] && typed[1] === text[0] && typed[0] !== typed[1]) {
        ways.push(plus(slow(typed.slice(2), text.slice(2), sent), 1, 1));
      }
      return ways.reduce((best, w) => (w[0] < best[0] || (w[0] === best[0] && w[1] < best[1]) ? w : best));
    };

    const rng = createRng("align");
    const word = (n: number) => Array.from({ length: n }, () => rng.pick(["a", "b", "c"])).join("");
    for (let i = 0; i < 1500; i++) {
      const typed = word(rng.int(6));
      const text = word(rng.int(6));
      const sent = rng.int(2) === 0;
      const moves = align(typed, text, sent);
      const label = `${typed} for ${text}${sent ? " (sent)" : ""}: ${say(moves)}`;

      const [slips] = slow(typed, text, sent);
      expect(slipsIn(moves), label).toBe(slips);

      // The moves really turn the one into the other: every key and every letter is used once, in order.
      let key = 0;
      let at = 0;
      for (const m of moves) {
        expect([m.key, m.at], label).toEqual([key, at]);
        if (m.kind === "right") expect(typed[key], label).toBe(text[at]);
        if (m.kind === "wrong") expect(typed[key], label).not.toBe(text[at]);
        if (m.kind === "swap") expect(typed[key] + typed[key + 1], label).toBe(text[at + 1] + text[at]);
        key += m.kind === "swap" ? 2 : m.kind === "left" || m.kind === "cut" ? 0 : 1;
        at += m.kind === "swap" ? 2 : m.kind === "extra" || m.kind === "cut" ? 0 : 1;
      }
      expect(key, label).toBe(typed.length);
      if (sent && moves.at(-1)?.kind !== "cut") expect(at, label).toBe(text.length);
    }
  });

  it("compares a very long run place by place, so it never takes long", () => {
    // 5,000 letters with the first left out: lining that up would take 25 million steps.
    const text = "abcdefghij".repeat(500);
    const from = performance.now();
    const moves = align(text.slice(1), text, true);
    expect(performance.now() - from).toBeLessThan(100);
    expect(moves[0]).toEqual({ kind: "wrong", key: 0, at: 0 });
  });
});

// ---------------------------------------------------------------- whole runs

const run = (text: string, keys: string, options: Partial<SessionOptions> = {}): TypingSession => {
  const s = session(text, options);
  type(s, keys);
  return s;
};
const stop = (text: string, keys: string) => run(text, keys, { onError: "stopLetter" });
const count = (s: TypingSession) => readLog(s.log, s.words).slips.length;
/** The keys that were missed: "o" when nothing was pressed instead, "o:x" when x was. */
const missed = (r: Reading) => r.tries.filter((t) => !t.correct).map((t) => (t.typed === undefined ? t.key : `${t.key}:${t.typed}`));
const missedIn = (s: TypingSession) => missed(readLog(s.log, s.words));

describe("readLog: typing that goes on after a wrong key", () => {
  it("counts the two letters left out in the reported text as two mistakes", () => {
    const s = run("welcome to the garden. the morning was quiet and warm.", "elcome to the garden. the mrning was quiet and warm.");
    expect(count(s)).toBe(2);
    expect(missedIn(s)).toEqual(["w", "o"]);
  });

  it("puts one slip at every place of a word, and finds one mistake and the right key", () => {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const rng = createRng("one slip");
    for (let n = 0; n < 60; n++) {
      // Different letters, so that there is only one way to read each slip.
      const word = rng.shuffle([...letters]).slice(0, 3 + rng.int(7)).join("");
      const other = rng.pick([...letters].filter((c) => !word.includes(c)));
      const check = (typed: string, keys: string[], how: string) => {
        const s = run(`${word} zebra`, `${typed} zebra`);
        const label = `${how}: ${typed} for ${word}`;
        expect(count(s), label).toBe(1);
        expect(missedIn(s), label).toEqual(keys);
        // Every other letter of the word is right, and so is Space.
        const right = readLog(s.log, s.words).tries.filter((t) => t.word === 0 && t.correct).map((t) => t.key);
        expect(right.sort().join(""), label).toBe([...word, " "].filter((c) => !keys.some((k) => k[0] === c)).sort().join(""));
      };
      for (let i = 0; i < word.length; i++) {
        const [before, letter, after] = [word.slice(0, i), word[i], word.slice(i + 1)];
        check(before + after, [letter], "left out");
        check(before + other + after, [`${letter}:${other}`], "wrong");
        check(before + other + letter + after, [`${letter}:${other}`], "extra");
        check(before + letter + letter + after, [], "pressed twice");
        if (after) check(before + after[0] + letter + after.slice(1), [letter], "swapped");
      }
    }
  });

  it("starts a new go after a deletion, at the place the letters that stand have reached", () => {
    // "wrd", noticed: two deletions, then "ord". One slip, and the second tries say nothing new.
    const fixed = run("word go", "wrd<<ord go");
    expect(count(fixed)).toBe(1);
    expect(missedIn(fixed)).toEqual(["o"]);
    // "wrd", but only the d is deleted and typed again: the missing o is not counted a second time.
    expect(count(run("word go", "wrd<d go"))).toBe(1);
    // A slip made again in the second go is a second mistake.
    expect(count(run("word go", "wxrd<<<xrd go"))).toBe(2);
  });

  it("does not count Space against a word that still has a mistake in it", () => {
    expect(count(run("have fun", "hxve fun"))).toBe(1);
    // Back into the word and out again with the mistake still there: no new slip.
    const s = session("have fun");
    type(s, "hxve ");
    s.backspace(500); // back into "hxve"
    s.backspace(600); // which loses its last letter
    type(s, "e fun", 700);
    expect(count(s)).toBe(1);
    // The same for a word that is short of a letter and is left like that twice.
    const short = session("have fun");
    type(short, "hav ");
    short.backspace(500);
    type(short, " fun", 600);
    expect(count(short)).toBe(1);
  });

  it("reads a Space that was left out as one slip when the next word follows", () => {
    // t h e c a t, then Space: three letters past the end of "the" that spell the next word.
    const s = run("the cat sat on", "thecat");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual([" "]);
    // One key instead of Space, and on into the next word.
    expect(missedIn(run("the cat sat on", "thexcat"))).toEqual([" :x"]);
    // Letters that spell nothing are extra letters, one slip each.
    expect(count(run("the cat sat on", "theabq sat on"))).toBeGreaterThanOrEqual(3);
  });

  it("goes on reading a typist who is one word behind after that", () => {
    expect(count(run("the cat sat on it", "thecat sat on"))).toBe(1);
  });

  it("stop on the word: a refused Space is not a slip, and neither is the word typed after it", () => {
    const s = run("word next day", "wrd next", { onError: "stopWord" });
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["o"]);
  });

  it("stop on the word: a letter left out just before the last one is one slip too", () => {
    // "ct " for "cat ": the Space is refused, one Backspace takes the t out, and "at" is typed.
    const s = run("cat next", "ct <at next", { onError: "stopWord" });
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["a"]);
    // The same when the word is left as it is and typing goes on.
    const on = run("cat next", "ct next", { onError: "stopWord" });
    expect(count(on)).toBe(1);
    expect(missedIn(on)).toEqual(["a"]);
  });

  it("a letter pressed twice and taken out at once blames no key, and is still a slip", () => {
    // "bell<iefs" for "beliefs": the second l is a finger that bounced. The i was typed right at its first try.
    const s = run("beliefs next", "bell<iefs next");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual([]);
    // Another wrong key there is a miss of the i, as before.
    expect(missedIn(run("beliefs next", "belo<iefs next"))).toEqual(["i:o"]);
  });

  it("Space where Enter was wanted: one slip, with the next line typed on after it", () => {
    const s = run("one\ntwo six", "one two");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["\n: "]);
  });

  it("does not call a hand that is one key off a letter left out", () => {
    // "jkl;" with the right hand one key to the right is "kl;'". Lined up blindly that is a missing j and an extra '.
    const s = run("jkl; go", "kl;' go");
    expect(count(s)).toBe(4);
    expect(missedIn(s)).toEqual(["j:k", "k:l", "l:;", ";:'"]);
    // Three keys and Space: here the j really is missing.
    expect(missedIn(run("jkl; go", "kl; go"))).toEqual(["j"]);
  });
});

describe("readLog: stop on the letter", () => {
  it("takes the keys typed on after a letter left out as one slip", () => {
    // The h is missing: "e cat" is refused, key by key, over the space and into the next word.
    const s = stop("the cat sat", "te cathe cat sat");
    expect(s.status).toBe("finished");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["h"]);
  });

  it("takes a wrong key and the keys typed on after it as one slip", () => {
    const s = stop("the cat sat", "tge cahe cat sat");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["h:g"]);
  });

  it("takes two letters in the wrong order as one slip", () => {
    // e refused, h taken, then " ca" is refused where the e belongs.
    const s = stop("the cat sat", "teh cae cat sat");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["h"]);
  });

  it("follows the typist when one of the keys typed on happens to be right", () => {
    // "banana" without its first a: n refused, "ana" taken, then " bre" refused where "na" belongs.
    const s = stop("banana bread", "bnana brena bread");
    expect(s.status).toBe("finished");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["a"]);
  });

  it("counts a single refused key as the wrong key it is", () => {
    const s = stop("the cat", "tehe cat");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual(["h:e"]);
  });

  it("blames nobody else for a key pressed twice", () => {
    const s = stop("the cat", "tthe cat");
    expect(count(s)).toBe(1);
    expect(missedIn(s)).toEqual([]);
    // Pressed twice and then something else: the h was missed after all.
    expect(missedIn(stop("the cat", "ttrhe cat"))).toEqual(["h:t"]);
  });

  it("counts keys that do not match one by one", () => {
    expect(count(stop("the cat", "tqxzhe cat"))).toBe(3);
    // A match, then hunting for the key: the slip, and one for each wrong guess.
    expect(count(stop("the cat sat", "te cagyhe cat sat"))).toBe(3);
  });

  it("does not take one key pressed again and again for typing on", () => {
    // j is wanted and f f f comes next in the text, but this is somebody pressing f three times.
    expect(count(stop("jfff jfff", "fffjfff jfff"))).toBe(3);
    expect(count(stop("j f f f j", "fffj f f f j"))).toBe(3);
    expect(count(stop("all in", "llall in"))).toBe(2);
    // With the i of the next word it can only be "all in one" without its a.
    expect(count(stop("all in one", "ll iall in one"))).toBe(1);
  });

  it("does not take a hand that is one key off for a letter left out", () => {
    // The keys of "jkl;" one key to the right. k, l and ; are also the letters that come next.
    expect(count(stop("jkl; jkl;", "kl;'jkl; jkl;"))).toBe(4);
    expect(count(stop("jkl; jkl;", "kl;jkl; jkl;"))).toBe(3);
    expect(count(stop("a s d f", "sdfa s d f"))).toBe(3);
    // Space among them says that the hand is where it belongs, and that a letter is missing.
    expect(count(stop("hjkl; go", "hkl; gojkl; go"))).toBe(1);
  });

  it("knows a hand that is one key off by the keys themselves on another layout", () => {
    // On Dvorak the home row reads a o e u: KeyA KeyS KeyD KeyF.
    const s = session("aoeu aoeu", { onError: "stopLetter" });
    const code: Record<string, string> = { a: "KeyA", o: "KeyS", e: "KeyD", u: "KeyF", " ": "Space" };
    [..."oeuaoeu aoeu"].forEach((k, i) => s.input(k, i * 100, { code: code[k] }));
    expect(count(s)).toBe(3);
  });

  it("asks for more keys that match where the text has few different ones", () => {
    // Two keys and Space: "jf" matches by chance one time in nine, so three refused keys stay three slips.
    expect(count(stop("fjf jfj", "jfjfjf jfj"))).toBe(3);
    // In a sentence two are enough: "mrn" for "morn", noticed at once.
    expect(count(stop("the quick brown fox jumps in the morning", "the quick brown fox jumps in the mrnorning"))).toBe(1);
  });

  it("counts mistakes that are far apart one by one, however alike the text is", () => {
    // f and j take turns, so the wrong key is always the next letter as well.
    const text = "f j f j f j f j f j f j f j f j f j f j k";
    const s = session(text, { onError: "stopLetter" });
    let t = 0;
    let wrong = 0;
    for (const [i, ch] of [...text].entries()) {
      if (i % 12 === 0 && i < 38) {
        s.input(ch === "f" ? "j" : "f", (t += 100));
        wrong++;
      }
      s.input(ch, (t += 100));
    }
    expect(count(s)).toBe(wrong);
  });

  it("is hardly ever cheaper for somebody who presses keys at random", () => {
    const texts = [
      "jff ffjjf ffj ffjff fjfjj jjffj jjff jjfjj ffjjf ffjff",
      "fjf jfj fjf jfj fjf jfj fjf jfj fjf jfj fjf jfj",
      "j f j j f f j j f f j j f j f f j f j f j j f f j f",
      "kdjk dfjj kkdd dffkd jjd kkf fjdk dkdd jdf fjkdj kfj dkd",
      "asdf jkl; asdf jkl; fdsa ;lkj asdf jkl;",
      "ask salsa alfalfa flasks dad fads fall lass",
      "judge sugar read rule used user lark raise guide hair fair figure",
      "the quick brown fox jumps over the lazy dog and runs all the way home",
    ];
    const rng = createRng("random keys");
    for (const text of texts) {
      const keys = [...new Set(text)];
      let refused = 0;
      let slips = 0;
      for (let round = 0; round < 40; round++) {
        const s = new Session(text);
        while (s.status === "running" || s.status === "idle") s.press(rng.pick(keys));
        refused += s.refused();
        slips += s.slips();
      }
      expect(slips / refused, text).toBeGreaterThan(0.985);
      expect(slips, text).toBeLessThanOrEqual(refused);
    }
  });
});

/** A lesson typed key by key, for typists who look at nothing. */
class Session {
  private readonly s: TypingSession;
  private t = 0;
  constructor(text: string) {
    this.s = session(text, { onError: "stopLetter" });
  }
  get status() {
    return this.s.status;
  }
  press(key: string) {
    this.s.input(key, (this.t += 100));
  }
  refused() {
    return this.s.log.filter((e) => e.type === "blocked").length;
  }
  slips() {
    return readLog(this.s.log, this.s.words).slips.length;
  }
}

describe("readLog: the rest", () => {
  it("counts the right presses beside the slips", () => {
    // "wrd ": three letters and Space are right, and one letter is missing.
    const left = run("word go", "wrd go");
    expect(readLog(left.log, left.words).right).toBe(6);
    // "wxrd go": six of the seven presses.
    const wrong = run("word go", "wxrd go");
    expect(readLog(wrong.log, wrong.words).right).toBe(6);
    // Stop on the letter: only the keys that were taken, however many were refused.
    const s = stop("the cat sat", "te cathe cat sat");
    expect(readLog(s.log, s.words).right).toBe("the cat sat".length);
    // Two in the wrong order: one came at its time, one did not.
    const swapped = run("word go", "wrod go");
    expect(readLog(swapped.log, swapped.words).right).toBe(6);
  });

  it("says when each slip was made", () => {
    // w@0 r@100: the r is where the missing o shows. x@600 is wrong.
    const s = run("word gox", "wrd goy");
    expect(readLog(s.log, s.words).slips).toEqual([100, 600]);
  });

  it("keeps the parts of a joined run apart", () => {
    // Bursts and dictated sentences are typed in parts and saved as one log: the words go on, with no Space between.
    const parts = ["one tw", "three"].map((typed, i) => run(["one two", "three"][i], typed));
    const log = parts.flatMap((s, i) => s.log.map((e) => ({ ...e, word: e.word + 2 * i })));
    const r = readLog(log, [...parts[0].words, ...parts[1].words]);
    expect(r.slips).toEqual([]);
    expect(r.right).toBe(6 + 5);
  });

  it("works from the log alone, which carries the words", () => {
    const s = run("welcome to the morning", "elcome to teh mrning");
    expect(missed(readLog(s.log))).toEqual(["w", "h", "o"]);
    const lesson = stop("the cat sat", "te cathe cat sat");
    expect(readLog(lesson.log).slips).toHaveLength(1);
  });

  it("copes with a log of last week's version, which does not carry them", () => {
    const old = (s: TypingSession): LogEvent[] =>
      s.log.map((e) => {
        const copy: Record<string, unknown> = { ...e };
        delete copy.target;
        return copy as unknown as LogEvent;
      });
    // What was typed in this go names the letters it covers; the last one is known from the count of missed letters.
    const s = run("word go", "wxrd go");
    expect(missed(readLog(old(s)))).toEqual(["o:x"]);
    expect(readLog(old(run("the cat sat", "the cat sat"))).slips).toEqual([]);
    expect(readLog(old(stop("the cat sat", "te cathe cat sat"))).slips.length).toBeLessThanOrEqual(5);
  });

  it("never finds more slips than wrong key presses, and none where there are none", () => {
    const rng = createRng("any typing");
    const text = "the quick brown fox was all in on banana bread";
    const keys = [..."abcdefghijklmnopqrstuvwxyz", " ", " ", " ", "<", "<"];
    for (const onError of ["continue", "stopLetter", "stopWord"] as const) {
      for (let n = 0; n < 150; n++) {
        const s = session(text, { onError });
        for (let i = 0; i < 80; i++) {
          const next = s.expected();
          // Mostly the right key, sometimes any key at all.
          type(s, next !== null && rng.next() < 0.85 ? next : rng.pick(keys), i * 100);
        }
        const st = computeStats(s.record());
        const r = readLog(s.log, s.words);
        expect(r.slips.length === 0, s.words.map((w) => w.typed).join(" ")).toBe(st.keystrokes.incorrect === 0);
        expect(r.slips.length, s.words.map((w) => w.typed).join(" ")).toBeLessThanOrEqual(st.keystrokes.incorrect);
        expect(r.right).toBeGreaterThanOrEqual(st.keystrokes.correct);
        expect(r.right + r.slips.length).toBeGreaterThan(0);
        // The first tries are one for each place at the most.
        const places = r.tries.map((t) => `${t.word}:${t.at}`);
        expect(new Set(places).size).toBe(places.length);
      }
    }
  });

  it("works 10,000 key presses out in a few milliseconds", () => {
    const words = "the morning was quiet and warm so we went for a long walk".split(" ");
    const text = Array.from({ length: 2400 }, (_, i) => words[i % words.length]).join(" ");
    // Every third word has a letter left out, a wrong one or two in the wrong order.
    const typed = text.split(" ").map((w, i) => (i % 3 || w.length < 3 ? w : i % 2 ? w.slice(0, 1) + w.slice(2) : `${w[0]}${w[2]}${w[1]}${w.slice(3)}`));
    for (const onError of ["continue", "stopLetter"] as const) {
      const s = session(text, { onError });
      let t = 0;
      if (onError === "continue") for (const ch of typed.join(" ")) s.input(ch, (t += 100));
      else {
        // The third key is always typed five times before the right one.
        for (const [i, ch] of [...text].entries()) {
          if (i % 40 === 2) for (const next of text.slice(i + 1, i + 6)) s.input(next, (t += 100));
          s.input(ch, (t += 100));
        }
      }
      expect(s.log.length).toBeGreaterThan(10_000);
      readLog(s.log, s.words); // the first time is slower for any function
      const from = performance.now();
      readLog(s.log, s.words);
      // It takes a few milliseconds. The limit is wide, because a busy computer must not stop a deploy.
      expect(performance.now() - from).toBeLessThan(400);
    }
    expect(tokens(text)).toHaveLength(2400);
  });
});
