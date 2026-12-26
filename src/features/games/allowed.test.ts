import { describe, expect, it } from "vitest";
import { EVERYTHING, allowedFrom, wordsFor } from "./allowed";

const ALPHABET = [..."abcdefghijklmnopqrstuvwxyz"];

describe("the keys a game may use", () => {
  it("is every key when nothing is known about the learner", () => {
    expect(allowedFrom(null)).toEqual(EVERYTHING);
    expect(allowedFrom(undefined)).toEqual(EVERYTHING);
    expect(EVERYTHING.letters).toEqual(ALPHABET);
    expect(EVERYTHING.capitals).toHaveLength(26);
    expect(EVERYTHING.digits.join("")).toBe("0123456789");
    // 94 printable characters - 52 letters - 10 digits
    expect(EVERYTHING.symbols).toHaveLength(32);
    expect(EVERYTHING.learning).toBe(false);
  });

  it("is every key for someone who has not started on the letters (Space alone is taught)", () => {
    expect(allowedFrom([" "])).toEqual(EVERYTHING);
    expect(allowedFrom([])).toEqual(EVERYTHING);
  });

  it("is only the taught keys while the learner is still on the letters", () => {
    const a = allowedFrom(["f", "j", "d", "k", " "]);
    expect(a.letters).toEqual(["d", "f", "j", "k"]);
    expect(a.capitals).toEqual([]);
    expect(a.digits).toEqual([]);
    expect(a.symbols).toEqual([]);
    expect(a.learning).toBe(true);
  });

  it("keeps the punctuation taught along the way, apart from the letters", () => {
    const a = allowedFrom(["f", "j", "a", ";", " "]);
    expect(a.letters).toEqual(["a", "f", "j"]);
    expect(a.symbols).toEqual([";"]);
  });

  it("opens up once all 26 letters are taught, but adds only the capitals, digits and symbols taught", () => {
    const a = allowedFrom([...ALPHABET, ";", ",", ".", "/", "J", "K", "4", "7", " "]);
    expect(a.learning).toBe(false);
    expect(a.letters).toEqual(ALPHABET);
    expect(a.capitals).toEqual(["J", "K"]);
    expect(a.digits).toEqual(["4", "7"]);
    expect(a.symbols).toEqual([";", ",", ".", "/"]);
  });

  it("drops repeats and anything a keyboard cannot type", () => {
    const a = allowedFrom(["f", "f", "j", "é", "", "fj"]);
    expect(a.letters).toEqual(["f", "j"]);
    expect(a.symbols).toEqual([]);
  });
});

describe("the words a game may use", () => {
  const pool = ["the", "sad", "dad", "all", "a", "fall", "flask", "you"];

  it("are the pool's words spelled with allowed letters only", () => {
    expect(wordsFor(pool, ["a", "s", "d", "f", "l", "k"])).toEqual(["sad", "dad", "all", "fall", "flask"]);
  });

  it("leaves out one- and two-letter words by default", () => {
    expect(wordsFor(["a", "as", "ask"], ["a", "s", "k"])).toEqual(["ask"]);
    expect(wordsFor(["a", "as", "ask"], ["a", "s", "k"], 1)).toEqual(["a", "as", "ask"]);
  });

  it("is the same list for the full alphabet", () => {
    expect(wordsFor(pool, ALPHABET)).toEqual(["the", "sad", "dad", "all", "fall", "flask", "you"]);
  });
});
